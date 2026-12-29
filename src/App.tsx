import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  AIScriptResult,
  AspectRatio,
  CategoryTab,
  EffectId,
  FilterId,
  MediaAsset,
  MusicMood,
  ProjectSettings,
  ProjectState,
  SceneThemeId,
  StickerId,
  TimelineClip,
  TitleStyleId,
  Track,
  TransitionId,
  generateFakeWaveform,
  generateId,
  ratioToResolution,
} from "./types/editor";
import { TRANSITION_PRESETS, VideoTemplate, createInitialProject } from "./data/presets";
import {
  MediaCache,
  interpolateClipTransform,
  sampleSpeedAtProgress,
} from "./lib/renderer";
import { synthesizeMoodWavBuffer, synthesizeSfxBuffer } from "./lib/audioSynth";
import {
  ParsedSrtCue,
  extractRealWaveform,
  getVoiceoverDuckWindows,
} from "./lib/audioAnalysis";
import { buildMasteringChain } from "./lib/audioMastering";
import {
  MasterBusNodes,
  TrackBusNodes,
  getEffectiveMutedTrackIds,
} from "./lib/audioMixer";
import {
  SavedProjectRecord,
  buildPortableProjectBlob,
  deleteMediaBlob,
  loadProjectRecord,
  parsePortableProjectFile,
  rehydrateAssetUrls,
  saveMediaBlob,
  saveProjectRecord,
} from "./lib/projectStore";
import { triggerDownload } from "./lib/videoExporter";
import { TopBar } from "./components/TopBar";
import { CategoryStrip } from "./components/CategoryStrip";
import { MediaBrowser } from "./components/MediaBrowser";
import { PreviewMonitor } from "./components/PreviewMonitor";
import { InspectorPanel, InspectorTab } from "./components/InspectorPanel";
import { TimelineDropPayload, TimelinePanel } from "./components/TimelinePanel";
import { AIStudioModal } from "./components/AIStudioModal";
import { VoiceoverModal } from "./components/VoiceoverModal";
import { RecorderModal } from "./components/RecorderModal";
import { ExportModal } from "./components/ExportModal";
import { AudioMixerPanel } from "./components/AudioMixerPanel";
import { CaptionsModal } from "./components/CaptionsModal";
import { ProjectManagerModal } from "./components/ProjectManagerModal";

const STORAGE_KEY = "cutflow_studio_project_v1";
const ACTIVE_PROJECT_ID_KEY = "cutflow_active_project_id_v1";

function loadSavedProject(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProject();
    const parsed = JSON.parse(raw) as ProjectState;
    if (!parsed?.settings || !Array.isArray(parsed.tracks) || !Array.isArray(parsed.clips)) {
      return createInitialProject();
    }
    return parsed;
  } catch {
    return createInitialProject();
  }
}

export default function App() {
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () => localStorage.getItem(ACTIVE_PROJECT_ID_KEY) || "proj_default"
  );
  const [project, setProject] = useState<ProjectState>(loadSavedProject);
  const [past, setPast] = useState<ProjectState[]>([]);
  const [future, setFuture] = useState<ProjectState[]>([]);

  const [activeTab, setActiveTab] = useState<CategoryTab>("media");
  const [monitorMode, setMonitorMode] = useState<"timeline" | "source">("timeline");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("project");
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(false);

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [sourceScene, setSourceScene] = useState<{
    theme: SceneThemeId;
    name: string;
    duration: number;
  } | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [masterMuted, setMasterMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(1);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [zoomPxPerSec, setZoomPxPerSec] = useState(26);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [lastSavedText, setLastSavedText] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [aiModalTab, setAiModalTab] = useState<"script" | "builder" | "text2video" | null>(null);
  const [scriptResult, setScriptResult] = useState<AIScriptResult | null>(null);
  const [voiceoverOpen, setVoiceoverOpen] = useState(false);
  const [recorderMode, setRecorderMode] = useState<"screen" | "webcam" | "mic" | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [captionsOpen, setCaptionsOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dragSnapshotRef = useRef<ProjectState | null>(null);
  const projectRef = useRef<ProjectState>(project);
  projectRef.current = project;
  const mediaCacheRef = useRef<MediaCache>({ videos: new Map(), images: new Map() });
  const playbackAudioCtxRef = useRef<AudioContext | null>(null);
  const playbackNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const playbackHtmlAudioRef = useRef<HTMLAudioElement[]>([]);
  const trackBusNodesRef = useRef<Map<string, TrackBusNodes>>(new Map());
  const masterBusRef = useRef<MasterBusNodes | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const commitProject = useCallback((updater: (prev: ProjectState) => ProjectState) => {
    setProject((prev) => {
      const next = updater(prev);
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const totalDuration = useMemo(() => {
    if (project.clips.length === 0) return 0;
    return project.clips.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);
  }, [project.clips]);

  const tracksHidden = useMemo(
    () => new Set(project.tracks.filter((t) => t.hidden).map((t) => t.id)),
    [project.tracks]
  );

  const tracksMuted = useMemo(
    () => getEffectiveMutedTrackIds(project.tracks),
    [project.tracks]
  );

  const selectedAsset = useMemo(
    () => project.assets.find((a) => a.id === selectedAssetId) || null,
    [project.assets, selectedAssetId]
  );

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) || null,
    [project.clips, selectedClipId]
  );

  // Cache HTMLVideoElement / HTMLImageElement for imported/recorded/AI media
  useEffect(() => {
    const cache = mediaCacheRef.current;
    project.assets.forEach((asset) => {
      if (!asset.url) return;
      if (asset.type === "video" && !cache.videos.has(asset.id)) {
        const v = document.createElement("video");
        v.src = asset.url;
        v.preload = "auto";
        v.playsInline = true;
        v.crossOrigin = "anonymous";
        cache.videos.set(asset.id, v);
      } else if (asset.type === "image" && !cache.images.has(asset.id)) {
        const img = new Image();
        img.src = asset.url;
        img.crossOrigin = "anonymous";
        cache.images.set(asset.id, img);
      }
    });
  }, [project.assets]);

  // Rehydrate active project and its binary media blobs from IndexedDB on initial boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadProjectRecord(activeProjectId);
      if (cancelled || !saved) return;
      const hydratedAssets = await rehydrateAssetUrls(saved.data.assets);
      if (cancelled) return;
      setProject({ ...saved.data, assets: hydratedAssets });
    })();
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveProject = useCallback(
    (showToast = true) => {
      try {
        const serializable: ProjectState = {
          ...project,
          assets: project.assets.map((a) =>
            a.url?.startsWith("blob:") ? { ...a, url: undefined } : a
          ),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
        localStorage.setItem(ACTIVE_PROJECT_ID_KEY, activeProjectId);
        saveProjectRecord(activeProjectId, project).catch(() => {});
        setLastSavedText(`Saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
        if (showToast) notify("Project saved locally with media");
      } catch {
        if (showToast) notify("Could not save project to browser storage");
      }
    },
    [project, activeProjectId, notify]
  );

  // Quiet auto-save debounce
  useEffect(() => {
    const t = window.setTimeout(() => {
      saveProject(false);
    }, 1400);
    return () => window.clearTimeout(t);
  }, [project, saveProject]);

  // Stop live Web Audio nodes cleanly
  const stopPlaybackAudio = useCallback(() => {
    playbackNodesRef.current.forEach((n) => {
      try {
        n.stop();
      } catch {
        // ignore
      }
    });
    playbackNodesRef.current = [];
    playbackHtmlAudioRef.current.forEach((el) => {
      try {
        if (el.dataset.tid) {
          window.clearTimeout(Number(el.dataset.tid));
          delete el.dataset.tid;
        }
        el.pause();
      } catch {
        // ignore
      }
    });
    playbackHtmlAudioRef.current = [];
    trackBusNodesRef.current.clear();
    masterBusRef.current = null;
    if (playbackAudioCtxRef.current) {
      playbackAudioCtxRef.current.close().catch(() => {});
      playbackAudioCtxRef.current = null;
    }
  }, []);

  // Schedule timeline audio clips when playing starts, routed through per-track mixer buses
  const startPlaybackAudio = useCallback(
    (fromTime: number) => {
      stopPlaybackAudio();

      const audioClips = project.clips.filter(
        (c) =>
          c.kind === "audio" &&
          !c.muted &&
          c.start + c.duration > fromTime
      );
      if (audioClips.length === 0) return;

      const ctx = new AudioContext();
      playbackAudioCtxRef.current = ctx;

      // Build stereo Master bus with L/R channel splitters & live analysers
      const masterGain = ctx.createGain();
      masterGain.gain.value = masterMuted ? 0 : Math.max(0, Math.min(1.5, masterVolume));
      const splitter = ctx.createChannelSplitter(2);
      const analyserL = ctx.createAnalyser();
      const analyserR = ctx.createAnalyser();
      analyserL.fftSize = 256;
      analyserR.fftSize = 256;
      analyserL.smoothingTimeConstant = 0.45;
      analyserR.smoothingTimeConstant = 0.45;
      masterGain.connect(splitter);
      splitter.connect(analyserL, 0);
      splitter.connect(analyserR, 1);
      masterGain.connect(ctx.destination);
      masterBusRef.current = { gain: masterGain, splitter, analyserL, analyserR };

      const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
      const getOrCreateTrackBus = (trackId: string): TrackBusNodes => {
        const existing = trackBusNodesRef.current.get(trackId);
        if (existing) return existing;
        const tr = trackMap.get(trackId);
        const tGain = ctx.createGain();
        const effMuted = tracksMuted.has(trackId);
        tGain.gain.value = effMuted ? 0 : Math.max(0, Math.min(1.5, tr?.volume ?? 1));
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, tr?.pan ?? 0));
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.45;
        tGain.connect(panner);
        panner.connect(analyser);
        analyser.connect(masterGain);
        const bus: TrackBusNodes = { gain: tGain, panner, analyser };
        trackBusNodesRef.current.set(trackId, bus);
        return bus;
      };

      const assetMap = new Map(project.assets.map((a) => [a.id, a]));
      const duckWindows = getVoiceoverDuckWindows(project.clips, tracksMuted);

      for (const aClip of audioClips) {
        const trackBus = getOrCreateTrackBus(aClip.trackId);
        const delay = Math.max(0, aClip.start - fromTime);
        const offset = Math.max(0, fromTime - aClip.start);
        const playDur = Math.max(0.1, aClip.duration - offset);
        const baseVol = Math.max(0, Math.min(1, aClip.volume ?? 0.7));
        const startAt = ctx.currentTime + delay;
        const endAt = startAt + playDur;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(aClip.fadeIn > 0 && offset === 0 ? 0.001 : baseVol, startAt);
        if (aClip.fadeIn > 0 && offset === 0) {
          gain.gain.linearRampToValueAtTime(baseVol, startAt + Math.min(aClip.fadeIn, playDur * 0.45));
        }
        if (aClip.fadeOut > 0) {
          gain.gain.setValueAtTime(baseVol, Math.max(startAt, endAt - Math.min(aClip.fadeOut, playDur * 0.45)));
          gain.gain.linearRampToValueAtTime(0.001, endAt);
        }
        if (aClip.audioMood && aClip.autoDuck !== false && duckWindows.length > 0) {
          for (const dw of duckWindows) {
            if (dw.end < fromTime + delay || dw.start > fromTime + delay + playDur) continue;
            const dStart = ctx.currentTime + Math.max(delay, dw.start - fromTime);
            const dEnd = ctx.currentTime + Math.min(delay + playDur, dw.end - fromTime);
            gain.gain.linearRampToValueAtTime(baseVol * 0.25, Math.max(startAt, dStart));
            gain.gain.setValueAtTime(baseVol * 0.25, Math.max(startAt, dEnd));
            gain.gain.linearRampToValueAtTime(baseVol, Math.min(endAt, dEnd + 0.28));
          }
        }
        gain.connect(trackBus.gain);
        const masterChain = buildMasteringChain(ctx, aClip);
        const destInput: AudioNode = masterChain ? masterChain.input : gain;
        if (masterChain) {
          masterChain.output.connect(gain);
        }

        if (aClip.audioMood) {
          const buf = synthesizeMoodWavBuffer(ctx, aClip.audioMood, Math.min(playDur, 40));
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(destInput);
          src.start(ctx.currentTime + delay, 0, playDur);
          playbackNodesRef.current.push(src);
        } else if (aClip.isSfx && aClip.sfxKind) {
          const buf = synthesizeSfxBuffer(ctx, aClip.sfxKind);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(destInput);
          src.start(ctx.currentTime + delay, 0, Math.min(buf.duration, playDur));
          playbackNodesRef.current.push(src);
        } else if (aClip.assetId) {
          const asset = assetMap.get(aClip.assetId);
          if (asset?.url) {
            const el = new Audio(asset.url);
            el.crossOrigin = "anonymous";
            el.volume = 1;
            try {
              const mediaSrc = ctx.createMediaElementSource(el);
              mediaSrc.connect(destInput);
            } catch {
              const tr = trackMap.get(aClip.trackId);
              const fallbackMuted = masterMuted || tracksMuted.has(aClip.trackId);
              el.volume = fallbackMuted
                ? 0
                : Math.max(0, Math.min(1, (aClip.volume ?? 0.9) * (tr?.volume ?? 1) * masterVolume));
            }
            el.currentTime = offset + (aClip.trimStart || 0);
            if (delay > 0) {
              const tid = window.setTimeout(() => el.play().catch(() => {}), delay * 1000);
              el.dataset.tid = String(tid);
            } else {
              el.play().catch(() => {});
            }
            playbackHtmlAudioRef.current.push(el);
          }
        }
      }
    },
    [masterMuted, masterVolume, project.assets, project.clips, project.tracks, stopPlaybackAudio, tracksMuted]
  );

  // Real-time update of track faders, panning, mute/solo, and master gain while playing
  useEffect(() => {
    const ctx = playbackAudioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (masterBusRef.current) {
      masterBusRef.current.gain.gain.setTargetAtTime(
        masterMuted ? 0 : Math.max(0, Math.min(1.5, masterVolume)),
        now,
        0.015
      );
    }
    for (const tr of project.tracks) {
      const bus = trackBusNodesRef.current.get(tr.id);
      if (!bus) continue;
      const effMuted = tracksMuted.has(tr.id);
      bus.gain.gain.setTargetAtTime(
        effMuted ? 0 : Math.max(0, Math.min(1.5, tr.volume ?? 1)),
        now,
        0.015
      );
      bus.panner.pan.setTargetAtTime(
        Math.max(-1, Math.min(1, tr.pan ?? 0)),
        now,
        0.015
      );
    }
  }, [masterMuted, masterVolume, project.tracks, tracksMuted]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      stopPlaybackAudio();
      return;
    }
    const maxDur = Math.max(1, totalDuration);
    startPlaybackAudio(currentTime);
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= maxDur) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      stopPlaybackAudio();
    };
  }, [isPlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTogglePlay = useCallback(() => {
    setMonitorMode("timeline");
    setIsPlaying((p) => {
      if (!p && currentTime >= totalDuration && totalDuration > 0) {
        setCurrentTime(0);
      }
      return !p;
    });
  }, [currentTime, totalDuration]);

  const handleStop = useCallback(() => {
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [project, ...f.slice(0, 24)]);
    setProject(prev);
    notify("Undid last change");
  }, [past, project, notify]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-24), project]);
    setProject(next);
    notify("Redid change");
  }, [future, project, notify]);

  const handleDeleteClip = useCallback(
    (id?: string) => {
      const targetId = id || selectedClipId;
      if (!targetId) return;
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.filter((c) => c.id !== targetId),
      }));
      if (selectedClipId === targetId) {
        setSelectedClipId(null);
        setInspectorTab("project");
      }
      notify("Clip deleted");
    },
    [selectedClipId, commitProject, notify]
  );

  const handleSplit = useCallback(() => {
    const candidate =
      project.clips.find(
        (c) =>
          (selectedClipId ? c.id === selectedClipId : true) &&
          currentTime > c.start + 0.25 &&
          currentTime < c.start + c.duration - 0.25
      ) ||
      project.clips.find(
        (c) => currentTime > c.start + 0.25 && currentTime < c.start + c.duration - 0.25
      );
    if (!candidate) {
      notify("Move playhead inside a clip to split");
      return;
    }
    const leftDur = currentTime - candidate.start;
    const rightDur = candidate.duration - leftDur;
    const splitProgress = candidate.duration > 0 ? leftDur / candidate.duration : 0.5;

    // Preserve & slice motion keyframes cleanly across both halves
    let leftKeyframes = candidate.keyframes;
    let rightKeyframes = candidate.keyframes;
    if (candidate.keyframes && candidate.keyframes.length > 0) {
      const boundary = interpolateClipTransform(candidate, leftDur);
      leftKeyframes = [
        ...candidate.keyframes.filter((k) => k.time < leftDur - 0.02),
        { id: generateId("kf"), time: Number(leftDur.toFixed(2)), ...boundary, easing: "linear" as const },
      ].sort((a, b) => a.time - b.time);
      rightKeyframes = [
        { id: generateId("kf"), time: 0, ...boundary, easing: "linear" as const },
        ...candidate.keyframes
          .filter((k) => k.time > leftDur + 0.02)
          .map((k) => ({ ...k, id: generateId("kf"), time: Number((k.time - leftDur).toFixed(2)) })),
      ].sort((a, b) => a.time - b.time);
    }

    // Preserve & re-normalize speed ramp curves across both halves
    let leftSpeedRamp = candidate.speedRamp;
    let rightSpeedRamp = candidate.speedRamp;
    if (candidate.speedRamp && candidate.speedRamp.length > 0) {
      const splitSpeed = sampleSpeedAtProgress(candidate, splitProgress);
      leftSpeedRamp = [
        ...candidate.speedRamp
          .filter((p) => p.progress < splitProgress - 0.01)
          .map((p) => ({
            ...p,
            id: generateId("sp"),
            progress: Math.max(0, Math.min(1, p.progress / Math.max(0.01, splitProgress))),
          })),
        { id: generateId("sp"), progress: 1, speed: splitSpeed },
      ].sort((a, b) => a.progress - b.progress);
      rightSpeedRamp = [
        { id: generateId("sp"), progress: 0, speed: splitSpeed },
        ...candidate.speedRamp
          .filter((p) => p.progress > splitProgress + 0.01)
          .map((p) => ({
            ...p,
            id: generateId("sp"),
            progress: Math.max(0, Math.min(1, (p.progress - splitProgress) / Math.max(0.01, 1 - splitProgress))),
          })),
      ].sort((a, b) => a.progress - b.progress);
    }

    const rightClip: TimelineClip = {
      ...candidate,
      id: generateId(candidate.kind[0]),
      start: currentTime,
      duration: rightDur,
      trimStart: (candidate.trimStart || 0) + leftDur,
      keyframes: rightKeyframes,
      speedRamp: rightSpeedRamp,
    };
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.flatMap((c) =>
        c.id === candidate.id
          ? [{ ...c, duration: leftDur, keyframes: leftKeyframes, speedRamp: leftSpeedRamp }, rightClip]
          : [c]
      ),
    }));
    setSelectedClipId(rightClip.id);
    notify("Smart split complete (keyframes & speed preserved)");
  }, [project.clips, selectedClipId, currentTime, commitProject, notify]);

  const handleCloseGaps = useCallback(() => {
    commitProject((prev) => {
      const nextClips: TimelineClip[] = [];
      for (const track of prev.tracks) {
        const lane = prev.clips
          .filter((c) => c.trackId === track.id)
          .sort((a, b) => a.start - b.start);
        let cursor = 0;
        for (const clip of lane) {
          nextClips.push({ ...clip, start: Number(cursor.toFixed(2)) });
          cursor += clip.duration;
        }
      }
      return { ...prev, clips: nextClips };
    });
    notify("Closed all gaps on timeline");
  }, [commitProject, notify]);

  const handleReframeVertical = useCallback(() => {
    commitProject((prev) => ({
      ...prev,
      settings: { ...prev.settings, aspectRatio: "9:16", resolution: "1080x1920" },
      clips: prev.clips.map((c) => {
        if (c.kind === "title" && !c.stickerId) {
          return {
            ...c,
            posX: 50,
            posY: c.titleStyle === "subtitle" ? 78 : Math.min(82, Math.max(20, c.posY ?? 50)),
            textAlign: "center",
            fontSize: Math.min(44, Math.max(24, Math.round((c.fontSize || 42) * 0.84))),
          };
        }
        return c;
      }),
    }));
    notify("Reframed timeline to 9:16 vertical Reels / Shorts");
  }, [commitProject, notify]);

  const handleDuplicate = useCallback(() => {
    if (!selectedClip) return;
    const copy: TimelineClip = {
      ...selectedClip,
      id: generateId(selectedClip.kind[0]),
      start: selectedClip.start + selectedClip.duration + 0.2,
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, copy] }));
    setSelectedClipId(copy.id);
    notify("Clip duplicated");
  }, [selectedClip, commitProject, notify]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      if (typing) return;

      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveProject(true);
      } else if (e.key.toLowerCase() === "s" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSplit();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedClipId) {
        e.preventDefault();
        handleDeleteClip(selectedClipId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleTogglePlay, handleUndo, handleRedo, saveProject, handleSplit, handleDeleteClip, selectedClipId]);

  const handleImportFiles = useCallback(
    async (files: FileList) => {
      const newAssets: MediaAsset[] = [];
      for (const file of Array.from(files)) {
        const url = URL.createObjectURL(file);
        let type: MediaAsset["type"] = "image";
        let duration = 5;

        if (file.type.startsWith("video/")) {
          type = "video";
          duration = await new Promise<number>((res) => {
            const v = document.createElement("video");
            v.src = url;
            v.onloadedmetadata = () => res(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 8);
            v.onerror = () => res(8);
          });
        } else if (file.type.startsWith("audio/")) {
          type = "audio";
          duration = await new Promise<number>((res) => {
            const a = new Audio(url);
            a.onloadedmetadata = () => res(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 10);
            a.onerror = () => res(10);
          });
        }

        const assetId = generateId("imp");
        saveMediaBlob(assetId, file).catch(() => {});

        let waveform: number[] | undefined;
        if (type === "audio") {
          waveform = (await extractRealWaveform(file, 56)) || generateFakeWaveform(file.size % 997, 48);
        }

        newAssets.push({
          id: assetId,
          name: file.name,
          type,
          folder: "project",
          duration: Math.round(duration * 10) / 10,
          url,
          mimeType: file.type,
          sizeBytes: file.size,
          waveform,
          createdAt: Date.now(),
        });
      }

      if (newAssets.length > 0) {
        commitProject((prev) => ({
          ...prev,
          assets: [...newAssets, ...prev.assets],
        }));
        setSelectedAssetId(newAssets[0].id);
        setMonitorMode("source");
        setSourceScene(null);
        setInspectorTab("media");
        notify(`Imported ${newAssets.length} file${newAssets.length === 1 ? "" : "s"}`);
      }
    },
    [commitProject, notify]
  );

  const findInsertTime = (trackId: string, preferredStart?: number): number => {
    if (typeof preferredStart === "number") return preferredStart;
    const laneClips = project.clips.filter((c) => c.trackId === trackId);
    if (laneClips.length === 0) return 0;
    return laneClips.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);
  };

  const addAssetToTimeline = useCallback(
    (asset: MediaAsset) => {
      const kind = asset.type === "audio" ? "audio" : "video";
      const track = project.tracks.find((t) => t.kind === kind);
      if (!track) return;
      const clip: TimelineClip = {
        id: generateId(kind[0]),
        trackId: track.id,
        kind,
        name: asset.name,
        start: findInsertTime(track.id),
        duration: Math.max(1, asset.duration || 5),
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.2,
        fadeOut: 0.2,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        assetId: asset.id,
        mediaType: asset.type,
        sceneTheme: asset.sceneTheme,
        cameraMotion: asset.type === "image" || asset.type === "scene" ? "zoom-in" : undefined,
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "none",
        transitionIn: "fade",
        transitionDuration: 0.5,
        audioMood: asset.audioMood,
        waveform: asset.waveform,
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(clip.id);
      setMonitorMode("timeline");
      setInspectorTab("clip");
      notify(`Added "${asset.name}" to timeline`);
    },
    [project.clips, project.tracks, commitProject, notify] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const addSceneToTimeline = useCallback(
    (theme: SceneThemeId, name: string, duration: number) => {
      const track = project.tracks.find((t) => t.kind === "video");
      if (!track) return;
      const clip: TimelineClip = {
        id: generateId("v"),
        trackId: track.id,
        kind: "video",
        name,
        start: findInsertTime(track.id),
        duration,
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.3,
        fadeOut: 0.3,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        mediaType: "scene",
        sceneTheme: theme,
        cameraMotion: "zoom-in",
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "vignette",
        transitionIn: "fade",
        transitionDuration: 0.6,
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(clip.id);
      setMonitorMode("timeline");
      setInspectorTab("clip");
      notify(`Added scene "${name}"`);
    },
    [project.clips, project.tracks, commitProject, notify] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handlePreviewAudio = (mood?: MusicMood, sfxKind?: "whoosh" | "pop" | "impact" | "chime") => {
    try {
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      gain.gain.value = 0.55;
      gain.connect(ctx.destination);
      const src = ctx.createBufferSource();
      src.buffer = mood
        ? synthesizeMoodWavBuffer(ctx, mood, 4)
        : synthesizeSfxBuffer(ctx, sfxKind || "chime");
      src.connect(gain);
      src.start(0);
      src.onended = () => ctx.close().catch(() => {});
    } catch {
      notify("Click once to enable browser audio playback");
    }
  };

  const addAudioToTimeline = (item: {
    name: string;
    duration: number;
    mood?: MusicMood;
    isSfx?: boolean;
    sfxKind?: "whoosh" | "pop" | "impact" | "chime";
  }) => {
    const track = project.tracks.find((t) => t.kind === "audio");
    if (!track) return;
    const clip: TimelineClip = {
      id: generateId("a"),
      trackId: track.id,
      kind: "audio",
      name: item.name,
      start: item.isSfx ? currentTime : findInsertTime(track.id),
      duration: item.duration,
      trimStart: 0,
      speed: 1,
      volume: 0.7,
      muted: false,
      fadeIn: item.isSfx ? 0 : 0.4,
      fadeOut: item.isSfx ? 0 : 0.8,
      opacity: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      filter: "none",
      brightness: 100,
      contrast: 100,
      saturation: 100,
      effect: "none",
      transitionIn: "none",
      transitionDuration: 0,
      audioMood: item.mood,
      isSfx: item.isSfx,
      sfxKind: item.sfxKind,
      waveform: generateFakeWaveform(item.name.length * 17, 48),
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
    setSelectedClipId(clip.id);
    setInspectorTab("clip");
    notify(`Added "${item.name}" to Audio track`);
  };

  const addTitleToTimeline = (preset: {
    style: TitleStyleId;
    name: string;
    title: string;
    subtitle: string;
    posY: number;
    fontSize: number;
    color: string;
    bg: string;
    animation: "fade" | "slide-up" | "typewriter" | "pop";
  }) => {
    const track = project.tracks.find((t) => t.kind === "title");
    if (!track) return;
    const clip: TimelineClip = {
      id: generateId("t"),
      trackId: track.id,
      kind: "title",
      name: preset.name,
      start: currentTime,
      duration: 4.5,
      trimStart: 0,
      speed: 1,
      volume: 1,
      muted: false,
      fadeIn: 0.3,
      fadeOut: 0.3,
      opacity: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      filter: "none",
      brightness: 100,
      contrast: 100,
      saturation: 100,
      effect: "none",
      transitionIn: "fade",
      transitionDuration: 0.3,
      titleText: preset.title,
      subtitleText: preset.subtitle,
      titleStyle: preset.style,
      titleColor: preset.color,
      titleBg: preset.bg,
      fontSize: preset.fontSize,
      textAlign: preset.style === "lower-third" ? "left" : "center",
      posY: preset.posY,
      titleAnimation: preset.animation,
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
    setSelectedClipId(clip.id);
    setMonitorMode("timeline");
    setInspectorTab("clip");
    notify(`Added "${preset.name}" title`);
  };

  const addStickerToTimeline = (sticker: { id: StickerId; name: string }) => {
    const track = project.tracks.find((t) => t.kind === "title");
    if (!track) return;
    const clip: TimelineClip = {
      id: generateId("s"),
      trackId: track.id,
      kind: "title",
      name: sticker.name,
      start: currentTime,
      duration: 4,
      trimStart: 0,
      speed: 1,
      volume: 1,
      muted: false,
      fadeIn: 0.2,
      fadeOut: 0.2,
      opacity: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      filter: "none",
      brightness: 100,
      contrast: 100,
      saturation: 100,
      effect: "none",
      transitionIn: "fade",
      transitionDuration: 0.2,
      stickerId: sticker.id,
      posY: 18,
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
    setSelectedClipId(clip.id);
    setMonitorMode("timeline");
    notify(`Added sticker "${sticker.name}"`);
  };

  const applyClipProp = (patch: Partial<TimelineClip>, msg: string) => {
    const target = selectedClip || project.clips.find((c) => c.kind === "video");
    if (!target) {
      notify("Select a video clip on the timeline first");
      return;
    }
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === target.id ? { ...c, ...patch } : c)),
    }));
    setSelectedClipId(target.id);
    setMonitorMode("timeline");
    notify(msg);
  };

  const handleApplyScriptToTimeline = (script: AIScriptResult) => {
    let cursor = 0;
    const newVideoClips: TimelineClip[] = [];
    const newTitleClips: TimelineClip[] = [];
    const newAudioClips: TimelineClip[] = [];
    const newAssets: MediaAsset[] = [];

    script.scenes.forEach((sc, i) => {
      const dur = Math.max(2.5, sc.duration || 5);
      newVideoClips.push({
        id: generateId(`sv${i}`),
        trackId: "trk_video_1",
        kind: "video",
        name: sc.title || `Scene ${i + 1}`,
        start: cursor,
        duration: dur,
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.3,
        fadeOut: 0.2,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        mediaType: "scene",
        sceneTheme: sc.visualTheme,
        cameraMotion: sc.cameraMotion,
        filter: sc.filter,
        brightness: 100,
        contrast: 106,
        saturation: 110,
        effect: i === 0 ? "vignette" : "none",
        transitionIn: sc.transition,
        transitionDuration: 0.55,
      });

      if (sc.onScreenText || sc.narration) {
        newTitleClips.push({
          id: generateId(`st${i}`),
          trackId: "trk_title_1",
          kind: "title",
          name: `Title ${i + 1}`,
          start: cursor + 0.2,
          duration: Math.max(2, dur - 0.4),
          trimStart: 0,
          speed: 1,
          volume: 1,
          muted: false,
          fadeIn: 0.3,
          fadeOut: 0.3,
          opacity: 1,
          scale: 1,
          offsetX: 0,
          offsetY: 0,
          rotation: 0,
          filter: "none",
          brightness: 100,
          contrast: 100,
          saturation: 100,
          effect: "none",
          transitionIn: "fade",
          transitionDuration: 0.3,
          titleText: sc.onScreenText || sc.title,
          subtitleText: sc.narration.slice(0, 72),
          titleStyle: i === 0 ? "bold-opener" : "lower-third",
          titleColor: "#f8fafc",
          titleBg: i === 0 ? "rgba(0,0,0,0.28)" : "rgba(15,23,42,0.76)",
          fontSize: i === 0 ? 58 : 34,
          textAlign: "center",
          posY: i === 0 ? 48 : 82,
          titleAnimation: i === 0 ? "pop" : "slide-up",
        });
      }

      if (sc.voiceAudioUrl) {
        const assetId = generateId(`vo${i}`);
        newAssets.push({
          id: assetId,
          name: `voice_scene_${i + 1}.wav`,
          type: "audio",
          folder: "ai-generated",
          duration: dur,
          url: sc.voiceAudioUrl,
          mimeType: "audio/wav",
          waveform: generateFakeWaveform(i * 19 + 7, 40),
          createdAt: Date.now(),
        });
        newAudioClips.push({
          id: generateId(`sa${i}`),
          trackId: "trk_audio_1",
          kind: "audio",
          name: `Voiceover ${i + 1}`,
          start: cursor,
          duration: dur,
          trimStart: 0,
          speed: 1,
          volume: 1,
          muted: false,
          fadeIn: 0.1,
          fadeOut: 0.2,
          opacity: 1,
          scale: 1,
          offsetX: 0,
          offsetY: 0,
          rotation: 0,
          assetId,
          filter: "none",
          brightness: 100,
          contrast: 100,
          saturation: 100,
          effect: "none",
          transitionIn: "none",
          transitionDuration: 0,
          waveform: generateFakeWaveform(i * 19 + 7, 40),
        });
      }

      cursor += dur;
    });

    // Background score on dedicated music track if voiceovers exist, otherwise Audio 1
    const hasVoices = newAudioClips.length > 0;
    const tracks = hasVoices
      ? [
          { id: "trk_title_1", name: "Titles 1", kind: "title" as const, muted: false, locked: false, hidden: false },
          { id: "trk_video_1", name: "Video 1", kind: "video" as const, muted: false, locked: false, hidden: false },
          { id: "trk_audio_1", name: "Voiceover", kind: "audio" as const, muted: false, locked: false, hidden: false },
          { id: "trk_audio_2", name: "Music", kind: "audio" as const, muted: false, locked: false, hidden: false },
        ]
      : [
          { id: "trk_title_1", name: "Titles 1", kind: "title" as const, muted: false, locked: false, hidden: false },
          { id: "trk_video_1", name: "Video 1", kind: "video" as const, muted: false, locked: false, hidden: false },
          { id: "trk_audio_1", name: "Audio 1", kind: "audio" as const, muted: false, locked: false, hidden: false },
        ];

    newAudioClips.push({
      id: generateId("bgm"),
      trackId: hasVoices ? "trk_audio_2" : "trk_audio_1",
      kind: "audio",
      name: `${script.musicMood} Score`,
      start: 0,
      duration: Math.max(5, cursor),
      trimStart: 0,
      speed: 1,
      volume: hasVoices ? 0.3 : 0.65,
      muted: false,
      fadeIn: 0.5,
      fadeOut: 1.5,
      opacity: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      filter: "none",
      brightness: 100,
      contrast: 100,
      saturation: 100,
      effect: "none",
      transitionIn: "none",
      transitionDuration: 0,
      audioMood: script.musicMood,
      waveform: generateFakeWaveform(55, 64),
    });

    commitProject((prev) => ({
      ...prev,
      settings: { ...prev.settings, name: script.title || prev.settings.name },
      tracks,
      clips: [...newVideoClips, ...newTitleClips, ...newAudioClips],
      assets: [...newAssets, ...prev.assets],
    }));
    setCurrentTime(0);
    setMonitorMode("timeline");
    notify(`Built ${script.scenes.length}-scene video on timeline!`);
  };

  const handleApplyTemplate = (tpl: VideoTemplate) => {
    const built = tpl.build();
    commitProject((prev) => ({
      ...prev,
      settings: built.settings,
      tracks: built.tracks,
      clips: built.clips,
    }));
    setCurrentTime(0);
    setSelectedClipId(null);
    setMonitorMode("timeline");
    notify(`Loaded template "${tpl.name}"`);
  };

  const handleAddCaptionLines = (lines: string[], style: "subtitle" | "karaoke" = "karaoke") => {
    const track = project.tracks.find((t) => t.kind === "title");
    if (!track) return;
    let cursor = currentTime;
    const added: TimelineClip[] = lines.map((line, i) => {
      const dur = Math.max(2.2, Math.min(5, line.split(/\s+/).length * 0.45 + 1.2));
      const clip: TimelineClip = {
        id: generateId(`cap${i}`),
        trackId: track.id,
        kind: "title",
        name: `Caption ${i + 1}`,
        start: cursor,
        duration: dur,
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.15,
        fadeOut: 0.15,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "none",
        transitionIn: "fade",
        transitionDuration: 0.15,
        titleText: line,
        titleStyle: "subtitle",
        titleColor: "#ffffff",
        titleBg: style === "karaoke" ? "rgba(10,14,18,0.52)" : "rgba(0,0,0,0.7)",
        fontSize: style === "karaoke" ? 38 : 30,
        textAlign: "center",
        posX: 50,
        posY: 84,
        titleAnimation: style === "karaoke" ? "karaoke" : "fade",
      };
      cursor += dur;
      return clip;
    });
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, ...added] }));
    setMonitorMode("timeline");
  };

  const handleAddSrtCues = (cues: ParsedSrtCue[], style: "subtitle" | "karaoke" = "karaoke") => {
    const track = project.tracks.find((t) => t.kind === "title");
    if (!track) return;
    const added: TimelineClip[] = cues.map((cue, i) => ({
      id: generateId(`srt${i}`),
      trackId: track.id,
      kind: "title",
      name: `Subtitle ${i + 1}`,
      start: cue.start,
      duration: cue.duration,
      trimStart: 0,
      speed: 1,
      volume: 1,
      muted: false,
      fadeIn: 0.1,
      fadeOut: 0.1,
      opacity: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      filter: "none",
      brightness: 100,
      contrast: 100,
      saturation: 100,
      effect: "none",
      transitionIn: "fade",
      transitionDuration: 0.1,
      titleText: cue.text,
      titleStyle: "subtitle",
      titleColor: "#ffffff",
      titleBg: style === "karaoke" ? "rgba(10,14,18,0.52)" : "rgba(0,0,0,0.7)",
      fontSize: style === "karaoke" ? 38 : 30,
      textAlign: "center",
      posX: 50,
      posY: 84,
      titleAnimation: style === "karaoke" ? "karaoke" : "fade",
    }));
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, ...added] }));
    setMonitorMode("timeline");
  };

  const handleDropItemToTrack = (payload: TimelineDropPayload, trackId: string, time: number) => {
    const track = project.tracks.find((t) => t.id === trackId);
    if (!track || track.locked) return;

    if (payload.type === "asset") {
      const asset = project.assets.find((a) => a.id === payload.assetId);
      if (!asset) return;
      const kind = asset.type === "audio" ? "audio" : "video";
      const targetTrack = track.kind === kind ? track : project.tracks.find((t) => t.kind === kind) || track;
      const clip: TimelineClip = {
        id: generateId(kind[0]),
        trackId: targetTrack.id,
        kind,
        name: asset.name,
        start: Number(time.toFixed(2)),
        duration: Math.max(1, asset.duration || 5),
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.2,
        fadeOut: 0.2,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        assetId: asset.id,
        mediaType: asset.type,
        sceneTheme: asset.sceneTheme,
        cameraMotion: asset.type === "image" || asset.type === "scene" ? "zoom-in" : undefined,
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "none",
        transitionIn: "fade",
        transitionDuration: 0.5,
        audioMood: asset.audioMood,
        waveform: asset.waveform,
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(clip.id);
      setInspectorTab("clip");
      setMonitorMode("timeline");
      notify(`Dropped "${asset.name}" onto ${targetTrack.name}`);
    } else if (payload.type === "scene") {
      const targetTrack = track.kind === "video" ? track : project.tracks.find((t) => t.kind === "video") || track;
      const clip: TimelineClip = {
        id: generateId("v"),
        trackId: targetTrack.id,
        kind: "video",
        name: payload.name,
        start: Number(time.toFixed(2)),
        duration: payload.duration,
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.3,
        fadeOut: 0.3,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        mediaType: "scene",
        sceneTheme: payload.theme as SceneThemeId,
        cameraMotion: "zoom-in",
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "vignette",
        transitionIn: "fade",
        transitionDuration: 0.6,
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(clip.id);
      setInspectorTab("clip");
      setMonitorMode("timeline");
    } else if (payload.type === "audio") {
      const targetTrack = track.kind === "audio" ? track : project.tracks.find((t) => t.kind === "audio") || track;
      const item = payload.item as {
        name: string;
        duration: number;
        mood?: MusicMood;
        isSfx?: boolean;
        sfxKind?: "whoosh" | "pop" | "impact" | "chime";
      };
      const clip: TimelineClip = {
        id: generateId("a"),
        trackId: targetTrack.id,
        kind: "audio",
        name: item.name,
        start: Number(time.toFixed(2)),
        duration: item.duration,
        trimStart: 0,
        speed: 1,
        volume: 0.7,
        muted: false,
        fadeIn: item.isSfx ? 0 : 0.4,
        fadeOut: item.isSfx ? 0 : 0.8,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "none",
        transitionIn: "none",
        transitionDuration: 0,
        audioMood: item.mood,
        autoDuck: Boolean(item.mood),
        isSfx: item.isSfx,
        sfxKind: item.sfxKind,
        waveform: generateFakeWaveform(item.name.length * 17, 48),
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(clip.id);
      setInspectorTab("clip");
    } else if (payload.type === "title") {
      const targetTrack = track.kind === "title" ? track : project.tracks.find((t) => t.kind === "title") || track;
      const preset = payload.preset as {
        style: TitleStyleId;
        name: string;
        title: string;
        subtitle: string;
        posY: number;
        fontSize: number;
        color: string;
        bg: string;
        animation: "fade" | "slide-up" | "typewriter" | "pop";
      };
      const clip: TimelineClip = {
        id: generateId("t"),
        trackId: targetTrack.id,
        kind: "title",
        name: preset.name,
        start: Number(time.toFixed(2)),
        duration: 4.5,
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.3,
        fadeOut: 0.3,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "none",
        transitionIn: "fade",
        transitionDuration: 0.3,
        titleText: preset.title,
        subtitleText: preset.subtitle,
        titleStyle: preset.style,
        titleColor: preset.color,
        titleBg: preset.bg,
        fontSize: preset.fontSize,
        textAlign: preset.style === "lower-third" ? "left" : "center",
        posX: preset.style === "lower-third" ? 8 : 50,
        posY: preset.posY,
        titleAnimation: preset.animation,
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(clip.id);
      setInspectorTab("clip");
      setMonitorMode("timeline");
    } else if (payload.type === "sticker") {
      const targetTrack = track.kind === "title" ? track : project.tracks.find((t) => t.kind === "title") || track;
      const clip: TimelineClip = {
        id: generateId("s"),
        trackId: targetTrack.id,
        kind: "title",
        name: payload.sticker.name,
        start: Number(time.toFixed(2)),
        duration: 4,
        trimStart: 0,
        speed: 1,
        volume: 1,
        muted: false,
        fadeIn: 0.2,
        fadeOut: 0.2,
        opacity: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        filter: "none",
        brightness: 100,
        contrast: 100,
        saturation: 100,
        effect: "none",
        transitionIn: "fade",
        transitionDuration: 0.2,
        stickerId: payload.sticker.id as StickerId,
        posX: 82,
        posY: 18,
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(clip.id);
      setMonitorMode("timeline");
    } else if (payload.type === "transition") {
      const trId = payload.transition as TransitionId;
      const trDur = typeof payload.duration === "number" ? payload.duration : 0.55;
      const targetClip =
        project.clips.find(
          (c) =>
            c.kind === "video" &&
            c.trackId === track.id &&
            time >= c.start - 0.35 &&
            time <= c.start + c.duration + 0.35
        ) ||
        project.clips.find((c) => c.kind === "video" && c.trackId === track.id);
      if (!targetClip) return;
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === targetClip.id
            ? { ...c, transitionIn: trId, transitionDuration: trId === "none" ? 0 : trDur }
            : c
        ),
      }));
      setSelectedClipId(targetClip.id);
      setInspectorTab("clip");
      setMonitorMode("timeline");
      setCurrentTime(Math.max(0, targetClip.start + 0.05));
      notify(`Applied "${trId}" transition to "${targetClip.name}"`);
    }
  };

  const handleOpenSavedProject = async (id: string) => {
    const rec = await loadProjectRecord(id);
    if (!rec) return;
    const hydrated = await rehydrateAssetUrls(rec.data.assets);
    setActiveProjectId(id);
    localStorage.setItem(ACTIVE_PROJECT_ID_KEY, id);
    setProject({ ...rec.data, assets: hydrated });
    setPast([]);
    setFuture([]);
    setCurrentTime(0);
    setSelectedClipId(null);
    setIsPlaying(false);
    notify(`Opened "${rec.name}"`);
  };

  const handleCreateNewProject = () => {
    const nextId = generateId("proj");
    setActiveProjectId(nextId);
    localStorage.setItem(ACTIVE_PROJECT_ID_KEY, nextId);
    setIsPlaying(false);
    setCurrentTime(0);
    setSelectedClipId(null);
    setPast([]);
    setFuture([]);
    setProject({
      settings: {
        name: "Untitled",
        resolution: "1920x1080",
        aspectRatio: "16:9",
        fps: 25,
        colorSpace: "SDR - Rec.709",
        sampleRate: 44100,
      },
      tracks: [
        { id: "trk_title_1", name: "Titles 1", kind: "title", muted: false, locked: false, hidden: false },
        { id: "trk_video_1", name: "Video 1", kind: "video", muted: false, locked: false, hidden: false },
        { id: "trk_audio_1", name: "Audio 1", kind: "audio", muted: false, locked: false, hidden: false },
      ],
      clips: [],
      assets: [],
    });
    notify("Started a new project");
  };

  const handleImportProjectFile = async (file: File) => {
    try {
      const imported = await parsePortableProjectFile(file);
      const nextId = generateId("proj");
      setActiveProjectId(nextId);
      localStorage.setItem(ACTIVE_PROJECT_ID_KEY, nextId);
      setProject(imported);
      await saveProjectRecord(nextId, imported);
      setPast([]);
      setFuture([]);
      setCurrentTime(0);
      setSelectedClipId(null);
      notify(`Imported "${imported.settings.name}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not import project file");
    }
  };

  const persistBlobAsset = (asset: MediaAsset) => {
    if (!asset.url) return;
    fetch(asset.url)
      .then((r) => r.blob())
      .then((blob) => saveMediaBlob(asset.id, blob))
      .catch(() => {});
  };

  const handleUpdateClip = (id: string, patch: Partial<TimelineClip>, commit = true) => {
    if (commit) {
      if (Object.keys(patch).length === 0) {
        if (dragSnapshotRef.current) {
          setPast((p) => [...p.slice(-24), dragSnapshotRef.current!]);
          setFuture([]);
          dragSnapshotRef.current = null;
        }
        return;
      }
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      return;
    }
    if (!dragSnapshotRef.current) {
      dragSnapshotRef.current = projectRef.current;
    }
    setProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleUpdateSettings = (patch: Partial<ProjectSettings>) => {
    commitProject((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleChangeAspectRatio = (ratio: AspectRatio) => {
    handleUpdateSettings({ aspectRatio: ratio, resolution: ratioToResolution(ratio) });
    notify(`Canvas set to ${ratio}`);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#111316] text-[#e6eaee] overflow-hidden">
      {/* Hidden input for File > Import Media */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,image/*,audio/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleImportFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      <TopBar
        projectName={project.settings.name}
        onRenameProject={(name) => handleUpdateSettings({ name })}
        onNewProject={handleCreateNewProject}
        onOpenProjects={() => setProjectsOpen(true)}
        onSaveProject={() => saveProject(true)}
        onLoadSample={() => {
          commitProject(() => createInitialProject());
          setCurrentTime(0);
          setSelectedClipId(null);
          notify("Loaded cinema sample project");
        }}
        onImportClick={() => fileInputRef.current?.click()}
        onExportClick={() => {
          setIsPlaying(false);
          setExportOpen(true);
        }}
        onOpenAIStudio={(t) => {
          setIsPlaying(false);
          setAiModalTab(t);
        }}
        onOpenRecorder={(m) => {
          setIsPlaying(false);
          setRecorderMode(m);
        }}
        onOpenCaptions={() => setCaptionsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onSplit={handleSplit}
        onDelete={() => handleDeleteClip()}
        onCloseGaps={handleCloseGaps}
        onReframeVertical={handleReframeVertical}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        snapEnabled={snapEnabled}
        onFitTimeline={() => {
          const span = Math.max(15, totalDuration + 4);
          setZoomPxPerSec(Math.max(8, Math.min(80, Math.round(920 / span))));
        }}
        lastSavedText={lastSavedText}
      />

      <CategoryStrip activeTab={activeTab} onChange={setActiveTab} />

      {/* Main 3-Pane Upper Studio Workspace */}
      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[360px_1fr] lg:grid-cols-[minmax(360px,38%)_1fr_268px] overflow-hidden">
        <MediaBrowser
          activeTab={activeTab}
          assets={project.assets}
          selectedAssetId={selectedAssetId}
          onSelectAsset={(asset) => {
            setSelectedAssetId(asset.id);
            setSourceScene(null);
            setMonitorMode("source");
            setInspectorTab("media");
          }}
          onImportFiles={handleImportFiles}
          onDeleteAsset={(id) => {
            deleteMediaBlob(id).catch(() => {});
            commitProject((prev) => ({
              ...prev,
              assets: prev.assets.filter((a) => a.id !== id),
            }));
            if (selectedAssetId === id) setSelectedAssetId(null);
            notify("Removed asset from bin");
          }}
          onAddAssetToTimeline={addAssetToTimeline}
          onAddSceneToTimeline={addSceneToTimeline}
          onPreviewScene={(theme, name, duration) => {
            setSourceScene({ theme, name, duration });
            setMonitorMode("source");
          }}
          onAddAudioToTimeline={addAudioToTimeline}
          onPreviewAudio={handlePreviewAudio}
          onAddTitleToTimeline={addTitleToTimeline}
          onAddStickerToTimeline={addStickerToTimeline}
          onApplyTransition={(tr: TransitionId) => {
            const preset = TRANSITION_PRESETS.find((t) => t.id === tr);
            const dur = tr === "none" ? 0 : preset?.defaultDuration || 0.55;
            applyClipProp({ transitionIn: tr, transitionDuration: dur }, `Applied "${preset?.name || tr}" transition`);
          }}
          onApplyTransitionToAll={(tr: TransitionId) => {
            const preset = TRANSITION_PRESETS.find((t) => t.id === tr);
            const dur = tr === "none" ? 0 : preset?.defaultDuration || 0.55;
            const byTrack = new Map<string, TimelineClip[]>();
            project.clips
              .filter((c) => c.kind === "video")
              .forEach((c) => {
                const list = byTrack.get(c.trackId) || [];
                list.push(c);
                byTrack.set(c.trackId, list);
              });
            const cutClipIds = new Set<string>();
            byTrack.forEach((list) => {
              const sorted = [...list].sort((a, b) => a.start - b.start);
              sorted.slice(1).forEach((c, idx) => {
                if (Math.abs(sorted[idx].start + sorted[idx].duration - c.start) <= 0.3) {
                  cutClipIds.add(c.id);
                }
              });
            });
            if (cutClipIds.size === 0) {
              notify("No adjacent video cuts found — place two clips side by side");
              return;
            }
            commitProject((prev) => ({
              ...prev,
              clips: prev.clips.map((c) =>
                cutClipIds.has(c.id) ? { ...c, transitionIn: tr, transitionDuration: dur } : c
              ),
            }));
            notify(`Applied "${preset?.name || tr}" to ${cutClipIds.size} cut${cutClipIds.size === 1 ? "" : "s"}`);
          }}
          onApplyEffect={(ef: EffectId) => applyClipProp({ effect: ef }, `Applied "${ef}" effect`)}
          onApplyFilter={(fl: FilterId) => applyClipProp({ filter: fl }, `Applied "${fl}" filter`)}
          onApplyTemplate={handleApplyTemplate}
          onOpenAIStudio={(t) => setAiModalTab(t)}
          onOpenRecorder={(m) => setRecorderMode(m)}
          onOpenVoiceoverModal={() => setVoiceoverOpen(true)}
        />

        <PreviewMonitor
          mode={monitorMode}
          onModeChange={setMonitorMode}
          settings={project.settings}
          clips={project.clips}
          tracksHidden={tracksHidden}
          assets={project.assets}
          mediaCache={mediaCacheRef.current}
          currentTime={currentTime}
          totalDuration={totalDuration}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          onStop={handleStop}
          onSeek={(t) => {
            setMonitorMode("timeline");
            setCurrentTime(Math.max(0, t));
          }}
          onChangeAspectRatio={handleChangeAspectRatio}
          masterMuted={masterMuted}
          onToggleMute={() => setMasterMuted((m) => !m)}
          sourceAsset={selectedAsset}
          sourceScene={sourceScene}
          selectedClip={selectedClip}
          onUpdateClip={handleUpdateClip}
          onReframeVertical={handleReframeVertical}
          onOpenInspectorDrawer={() => setInspectorDrawerOpen(true)}
          onNotify={notify}
        />

        <div className="hidden lg:block h-full overflow-hidden">
          <InspectorPanel
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            settings={project.settings}
            onUpdateSettings={handleUpdateSettings}
            totalDuration={totalDuration}
            selectedAsset={selectedAsset}
            onAddAssetToTimeline={addAssetToTimeline}
            selectedClip={selectedClip}
            currentTime={currentTime}
            onSeek={(t) => {
              setMonitorMode("timeline");
              setCurrentTime(Math.max(0, t));
            }}
            onUpdateClip={(id, patch) => handleUpdateClip(id, patch, true)}
            onApplyLutToAll={(lut, lutIntensity) => {
              commitProject((prev) => ({
                ...prev,
                clips: prev.clips.map((c) =>
                  c.kind === "video" ? { ...c, lut, lutIntensity } : c
                ),
              }));
              notify("Applied color LUT to all video clips");
            }}
            onApplyTransitionToAll={(tr, duration) => {
              commitProject((prev) => ({
                ...prev,
                clips: prev.clips.map((c) =>
                  c.kind === "video" && c.start > 0.05
                    ? { ...c, transitionIn: tr, transitionDuration: duration }
                    : c
                ),
              }));
              notify(`Applied "${tr}" transition (${duration.toFixed(2)}s) across cuts`);
            }}
            onReframeVertical={handleReframeVertical}
            onDeleteClip={handleDeleteClip}
          />
        </div>
      </main>

      {/* Responsive Inspector Slide-Over Drawer for narrower screens */}
      {inspectorDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="w-80 max-w-[90vw] h-full bg-[#191c20] border-l border-[#2c333e] shadow-2xl overflow-hidden">
            <InspectorPanel
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
              settings={project.settings}
              onUpdateSettings={handleUpdateSettings}
              totalDuration={totalDuration}
              selectedAsset={selectedAsset}
              onAddAssetToTimeline={addAssetToTimeline}
              selectedClip={selectedClip}
              currentTime={currentTime}
              onSeek={(t) => {
                setMonitorMode("timeline");
                setCurrentTime(Math.max(0, t));
              }}
              onUpdateClip={(id, patch) => handleUpdateClip(id, patch, true)}
              onApplyLutToAll={(lut, lutIntensity) => {
                commitProject((prev) => ({
                  ...prev,
                  clips: prev.clips.map((c) =>
                    c.kind === "video" ? { ...c, lut, lutIntensity } : c
                  ),
                }));
                notify("Applied color LUT to all video clips");
              }}
              onApplyTransitionToAll={(tr, duration) => {
                commitProject((prev) => ({
                  ...prev,
                  clips: prev.clips.map((c) =>
                    c.kind === "video" && c.start > 0.05
                      ? { ...c, transitionIn: tr, transitionDuration: duration }
                      : c
                  ),
                }));
                notify(`Applied "${tr}" transition (${duration.toFixed(2)}s) across cuts`);
              }}
              onReframeVertical={handleReframeVertical}
              onCloseDrawer={() => setInspectorDrawerOpen(false)}
              onDeleteClip={handleDeleteClip}
            />
          </div>
        </div>
      )}

      {/* Dedicated Multi-Track Audio Mixer Panel */}
      {mixerOpen && (
        <AudioMixerPanel
          tracks={project.tracks}
          clips={project.clips}
          isPlaying={isPlaying}
          masterVolume={masterVolume}
          masterMuted={masterMuted}
          trackBusNodesRef={trackBusNodesRef}
          masterBusRef={masterBusRef}
          onUpdateTrack={(trackId: string, patch: Partial<Track>) => {
            setProject((prev) => ({
              ...prev,
              tracks: prev.tracks.map((t) =>
                t.id === trackId ? { ...t, ...patch } : t
              ),
            }));
          }}
          onMasterVolumeChange={setMasterVolume}
          onToggleMasterMute={() => setMasterMuted((m) => !m)}
          onResetAll={() => {
            setMasterVolume(1);
            setMasterMuted(false);
            commitProject((prev) => ({
              ...prev,
              tracks: prev.tracks.map((t) =>
                t.kind === "audio"
                  ? { ...t, volume: 1, pan: 0, muted: false, solo: false }
                  : t
              ),
            }));
            notify("Audio mixer reset to 0.0 dB / Center");
          }}
          onAddAudioTrack={() => {
            const count = project.tracks.filter((t) => t.kind === "audio").length + 1;
            commitProject((prev) => ({
              ...prev,
              tracks: [
                ...prev.tracks,
                {
                  id: generateId("trk"),
                  name: `Audio ${count}`,
                  kind: "audio",
                  muted: false,
                  locked: false,
                  hidden: false,
                  volume: 1,
                  pan: 0,
                  solo: false,
                },
              ],
            }));
            notify(`Added audio track ${count}`);
          }}
          onClose={() => setMixerOpen(false)}
        />
      )}

      {/* Bottom Multi-Track Timeline */}
      <TimelinePanel
        tracks={project.tracks}
        clips={project.clips}
        assets={project.assets}
        selectedClipId={selectedClipId}
        currentTime={currentTime}
        totalDuration={totalDuration}
        zoomPxPerSec={zoomPxPerSec}
        snapEnabled={snapEnabled}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onZoomChange={setZoomPxPerSec}
        onFitTimeline={() => {
          const span = Math.max(15, totalDuration + 4);
          setZoomPxPerSec(Math.max(8, Math.min(80, Math.round(920 / span))));
        }}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        onSeek={(t) => {
          setMonitorMode("timeline");
          setCurrentTime(Math.max(0, t));
        }}
        onSelectClip={(id) => {
          setSelectedClipId(id);
          if (id) {
            setInspectorTab("clip");
            setMonitorMode("timeline");
          }
        }}
        onMoveOrResizeClip={(id, nextStart, nextDuration) => {
          if (!dragSnapshotRef.current) {
            dragSnapshotRef.current = projectRef.current;
          }
          setProject((prev) => ({
            ...prev,
            clips: prev.clips.map((c) =>
              c.id === id ? { ...c, start: nextStart, duration: nextDuration } : c
            ),
          }));
        }}
        onCommitClipDrag={() => {
          if (dragSnapshotRef.current) {
            setPast((p) => [...p.slice(-24), dragSnapshotRef.current!]);
            setFuture([]);
            dragSnapshotRef.current = null;
          }
        }}
        onUpdateClipFade={(id, patch) => {
          if (!dragSnapshotRef.current) {
            dragSnapshotRef.current = projectRef.current;
          }
          setProject((prev) => ({
            ...prev,
            clips: prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          }));
        }}
        onDropItemToTrack={handleDropItemToTrack}
        onCloseGaps={handleCloseGaps}
        onSplit={handleSplit}
        onDelete={() => handleDeleteClip()}
        onDuplicate={handleDuplicate}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onQuickAddTitle={() =>
          addTitleToTimeline({
            style: "bold-opener",
            name: "Quick Title",
            title: "YOUR HEADLINE",
            subtitle: "Double click Inspector to edit text",
            posY: 50,
            fontSize: 52,
            color: "#ffffff",
            bg: "rgba(0,0,0,0.35)",
            animation: "fade",
          })
        }
        onOpenAIStudio={(t) => setAiModalTab(t)}
        onOpenVoiceover={() => setVoiceoverOpen(true)}
        onOpenRecorder={(m) => setRecorderMode(m)}
        onOpenCaptions={() => setCaptionsOpen(true)}
        mixerOpen={mixerOpen}
        onToggleMixer={() => setMixerOpen((o) => !o)}
        onToggleTrackProp={(trackId, prop) => {
          commitProject((prev) => ({
            ...prev,
            tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, [prop]: !t[prop] } : t)),
          }));
        }}
        onAddTrack={(kind) => {
          const count = project.tracks.filter((t) => t.kind === kind).length + 1;
          commitProject((prev) => ({
            ...prev,
            tracks: [
              ...prev.tracks,
              {
                id: generateId("trk"),
                name: `${kind === "video" ? "Video" : "Audio"} ${count}`,
                kind,
                muted: false,
                locked: false,
                hidden: false,
              },
            ],
          }));
          notify(`Added ${kind} track ${count}`);
        }}
      />

      {/* Modals */}
      {aiModalTab && (
        <AIStudioModal
          initialTab={aiModalTab}
          scriptResult={scriptResult}
          onScriptChange={setScriptResult}
          onClose={() => setAiModalTab(null)}
          onApplyScriptToTimeline={handleApplyScriptToTimeline}
          onAddGeneratedVideoAsset={(asset, addToTimeline) => {
            persistBlobAsset(asset);
            commitProject((prev) => ({
              ...prev,
              assets: [asset, ...prev.assets],
            }));
            setSelectedAssetId(asset.id);
            if (addToTimeline) {
              setTimeout(() => addAssetToTimeline(asset), 0);
            }
          }}
          onNotify={notify}
        />
      )}

      {voiceoverOpen && (
        <VoiceoverModal
          onClose={() => setVoiceoverOpen(false)}
          onAddAudioAsset={(asset, addToTimeline) => {
            persistBlobAsset(asset);
            commitProject((prev) => ({ ...prev, assets: [asset, ...prev.assets] }));
            if (addToTimeline) {
              setTimeout(() => addAssetToTimeline(asset), 0);
            }
          }}
          onNotify={notify}
        />
      )}

      {recorderMode && (
        <RecorderModal
          initialMode={recorderMode}
          onClose={() => setRecorderMode(null)}
          onSaveRecording={(asset) => {
            persistBlobAsset(asset);
            commitProject((prev) => ({ ...prev, assets: [asset, ...prev.assets] }));
            setTimeout(() => addAssetToTimeline(asset), 0);
          }}
          onNotify={notify}
        />
      )}

      {exportOpen && (
        <ExportModal
          project={project}
          settings={project.settings}
          clips={project.clips}
          tracksHidden={tracksHidden}
          tracksMuted={tracksMuted}
          masterVolume={masterMuted ? 0 : masterVolume}
          assets={project.assets}
          mediaCache={mediaCacheRef.current}
          totalDuration={totalDuration}
          onClose={() => setExportOpen(false)}
          onNotify={notify}
        />
      )}

      {captionsOpen && (
        <CaptionsModal
          clips={project.clips}
          onClose={() => setCaptionsOpen(false)}
          onAddCaptionLines={handleAddCaptionLines}
          onAddSrtCues={handleAddSrtCues}
          onNotify={notify}
        />
      )}

      {projectsOpen && (
        <ProjectManagerModal
          activeProjectId={activeProjectId}
          onClose={() => setProjectsOpen(false)}
          onOpenProject={handleOpenSavedProject}
          onNewProject={handleCreateNewProject}
          onDuplicateProject={(rec: SavedProjectRecord) => {
            const copyId = generateId("proj");
            saveProjectRecord(copyId, {
              ...rec.data,
              settings: { ...rec.data.settings, name: `${rec.name} Copy` },
            }).then(() => notify(`Duplicated "${rec.name}"`));
          }}
          onExportCurrentProject={() => {
            const blob = buildPortableProjectBlob(project);
            triggerDownload(blob, `${project.settings.name.replace(/[^a-zA-Z0-9_-]+/g, "_") || "cutflow"}.cutflow.json`);
            notify("Exported project file");
          }}
          onImportProjectFile={handleImportProjectFile}
          onNotify={notify}
        />
      )}

      {shortcutsOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#181b20] border border-[#2f3640] rounded-lg shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#262b33] flex items-center justify-between">
              <h2 className="font-display font-semibold text-[14px] text-white">Keyboard Shortcuts</h2>
              <button onClick={() => setShortcutsOpen(false)} className="p-1 text-[#8b949e] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-[12px]">
              {[
                ["Play / Pause", "Space"],
                ["Split Clip at Playhead", "S"],
                ["Delete Selected Clip", "Delete"],
                ["Undo", "Ctrl / Cmd + Z"],
                ["Redo", "Ctrl / Cmd + Y"],
                ["Save Project", "Ctrl / Cmd + S"],
              ].map(([label, key]) => (
                <div key={label} className="flex items-center justify-between py-1 border-b border-[#22272f]">
                  <span className="text-[#c4ccd4]">{label}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#232830] font-mono text-[11px] text-[#2dd4bf]">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Feedback */}
      {toast && (
        <div className="fixed bottom-[276px] left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-md bg-[#1f242c] border border-[#14b8a6]/50 text-[12px] text-[#f1f5f9] shadow-xl pointer-events-none whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
