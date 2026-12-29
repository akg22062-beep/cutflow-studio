import dotenv from "dotenv";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

dotenv.config({ path: [".env.local", ".env"] });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "35mb" }));

const apiKey = process.env.GEMINI_API_KEY || "";

const ai = new GoogleGenAI({
  apiKey,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

function formatApiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const rawMessage = anyErr?.message || String(err || "Unknown AI service error");
  const status = typeof anyErr?.status === "number" ? anyErr.status : 500;
  const serializedError = (() => {
    try {
      return JSON.stringify(err);
    } catch {
      return rawMessage;
    }
  })();
  const combinedError = `${rawMessage} ${serializedError}`;

  if (!apiKey) {
    return {
      status: 500,
      message: "GEMINI_API_KEY is not configured in Settings > Secrets.",
    };
  }
  if (
    combinedError.includes("API_KEY_INVALID") ||
    combinedError.includes("INVALID_ARGUMENT") ||
    combinedError.includes("API key not valid") ||
    combinedError.includes("PERMISSION_DENIED") ||
    status === 403
  ) {
    return {
      status: 403,
      message: "Please check your GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (rawMessage.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      message: "Rate limit or quota reached for this AI model. Please retry shortly or use the built-in browser voiceover/editor.",
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: rawMessage };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, hasKey: Boolean(apiKey) });
});

app.post("/api/ai/script", async (req, res) => {
  try {
    const {
      topic = "",
      durationSeconds = 30,
      aspectRatio = "16:9",
      tone = "Cinematic",
      language = "English",
      sceneCount = 5,
    } = req.body || {};

    if (!topic || typeof topic !== "string" || !topic.trim()) {
      res.status(400).json({ error: "Please enter a video topic or prompt." });
      return;
    }

    const clampedScenes = Math.max(2, Math.min(10, Number(sceneCount) || 5));
    const targetDuration = Math.max(10, Math.min(180, Number(durationSeconds) || 30));

    const prompt = `Create a complete, high-retention ${targetDuration}-second video script and scene storyboard about: "${topic.trim()}".
Target format: ${aspectRatio}.
Tone & style: ${tone}.
Language for narration, titles, and hook: ${language}.
Produce exactly ${clampedScenes} scenes whose durations sum approximately to ${targetDuration} seconds.
For each scene, pick the best visualTheme strictly from this list:
- "castle-trails" (night medieval bridge with golden and cyan light trails)
- "ocean-horizon" (golden sunset waves and calm sea atmosphere)
- "cosmos-nebula" (deep space stars, violet/teal nebula drift)
- "cyber-rain" (midnight city bokeh, neon rain streaks)
- "aurora-peaks" (northern lights over dark mountain silhouettes)
- "editorial-studio" (minimalist dark charcoal studio lighting with subtle geometric grid)
- "desert-sunset" (warm amber dunes and atmospheric horizon)
- "emerald-forest" (misty morning rays drifting through pines)

Pick cameraMotion strictly from: "zoom-in", "zoom-out", "pan-left", "pan-right", "pulse", "drift".
Pick filter strictly from: "none", "teal-orange", "kodak-warm", "noir", "moody-slate", "golden-hour", "vivid-pop", "faded-film".
Pick transition strictly from: "fade", "slide-left", "slide-right", "zoom", "wipe", "none".
Pick musicMood strictly from: "cinematic", "lofi", "corporate", "upbeat", "ambient", "news".`;

    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      input: prompt,
      system_instruction:
        "You are an expert film director and viral video scriptwriter. Return valid structured JSON matching the requested schema. Make narration vivid, natural, and crisp enough to fit each scene duration comfortably.",
      generation_config: { thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            hook: { type: "string" },
            summary: { type: "string" },
            musicMood: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            scenes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  onScreenText: { type: "string" },
                  subtitle: { type: "string" },
                  narration: { type: "string" },
                  visualPrompt: { type: "string" },
                  visualTheme: { type: "string" },
                  cameraMotion: { type: "string" },
                  filter: { type: "string" },
                  transition: { type: "string" },
                  duration: { type: "number" },
                },
                required: [
                  "title",
                  "onScreenText",
                  "narration",
                  "visualPrompt",
                  "visualTheme",
                  "cameraMotion",
                  "filter",
                  "transition",
                  "duration",
                ],
              },
            },
          },
          required: ["title", "hook", "summary", "musicMood", "scenes"],
        },
      },
      store: false,
    });

    const jsonText = (interaction.output_text || "{}").trim();
    const parsed = JSON.parse(jsonText);
    res.json({ script: parsed });
  } catch (err) {
    console.error("Script generation error:", err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/enhance-prompt", async (req, res) => {
  try {
    const { prompt = "", style = "Cinematic" } = req.body || {};
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      res.status(400).json({ error: "Please enter a prompt to enhance." });
      return;
    }

    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      input: `Expand this short video idea into a crisp, vivid 2-sentence visual direction prompt in a ${style} style. Return only the enhanced prompt text with no quotes or preamble:\n\n${prompt.trim()}`,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    res.json({ enhanced: (interaction.output_text || "").trim() });
  } catch (err) {
    console.error("Enhance prompt error:", err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/regenerate-scene", async (req, res) => {
  try {
    const {
      storyTitle = "",
      sceneIndex = 0,
      currentScene = {},
      tone = "Cinematic",
      language = "English",
    } = req.body || {};

    const prompt = `Rewrite and upgrade scene ${Number(sceneIndex) + 1} for a video titled "${String(storyTitle).slice(0, 120)}".
Tone: ${tone}. Language: ${language}.
Previous scene draft: ${JSON.stringify(currentScene).slice(0, 800)}.
Provide a fresh, stronger angle, punchy onScreenText, vivid narration, and pick:
- visualTheme from: "castle-trails", "ocean-horizon", "cosmos-nebula", "cyber-rain", "aurora-peaks", "editorial-studio", "desert-sunset", "emerald-forest"
- cameraMotion from: "zoom-in", "zoom-out", "pan-left", "pan-right", "pulse", "drift"
- filter from: "none", "teal-orange", "kodak-warm", "noir", "moody-slate", "golden-hour", "vivid-pop", "faded-film"
- transition from: "fade", "slide-left", "slide-right", "zoom", "wipe", "none"`;

    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      input: prompt,
      system_instruction: "Return valid structured JSON for one upgraded video storyboard scene.",
      generation_config: { thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            onScreenText: { type: "string" },
            narration: { type: "string" },
            visualPrompt: { type: "string" },
            visualTheme: { type: "string" },
            cameraMotion: { type: "string" },
            filter: { type: "string" },
            transition: { type: "string" },
            duration: { type: "number" },
          },
          required: ["title", "onScreenText", "narration", "visualPrompt", "visualTheme", "cameraMotion", "filter", "transition", "duration"],
        },
      },
      store: false,
    });

    const parsed = JSON.parse((interaction.output_text || "{}").trim());
    res.json({ scene: parsed });
  } catch (err) {
    console.error("Regenerate scene error:", err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

const TAMIL_VOICE_PERSONAS: Record<string, { baseVoice: string; style: string }> = {
  "ta-kavya": {
    baseVoice: "Kore",
    style: "Speak in natural, warm Tamil (ta-IN) as a clear, expressive female video narrator with smooth Chennai diction, steady pacing, and inviting warmth.",
  },
  "ta-arjun": {
    baseVoice: "Charon",
    style: "Speak in authoritative, deep Tamil (ta-IN) like a cinematic documentary narrator with rich baritone resonance, calm gravitas, and deliberate pauses.",
  },
  "ta-nila": {
    baseVoice: "Zephyr",
    style: "Speak in soft, melodic Tamil (ta-IN) as a gentle female storyteller with soothing emotional warmth, smooth rhythm, and delicate pauses.",
  },
  "ta-vikram": {
    baseVoice: "Fenrir",
    style: "Speak in bold, dramatic, booming Tamil (ta-IN) like a blockbuster Tamil cinema trailer voiceover, intense energy, commanding presence, and sharp dramatic pauses.",
  },
  "ta-priya": {
    baseVoice: "Puck",
    style: "Speak in energetic, cheerful, fast-paced Tamil (ta-IN) like a lively young Tamil YouTube and Reels creator, smiling tone, friendly everyday conversational energy.",
  },
  "ta-surya": {
    baseVoice: "Puck",
    style: "Speak in crisp, confident, modern Tamil (ta-IN) as an engaging male tech reviewer and tutorial host, clear articulation, upbeat yet informative cadence.",
  },
  "ta-meera": {
    baseVoice: "Kore",
    style: "Speak in crisp, neutral, authoritative standard Tamil (ta-IN) like a primetime Tamil television news anchor, precise pronunciation, balanced formal pacing.",
  },
  "ta-karthik": {
    baseVoice: "Fenrir",
    style: "Speak in passionate, high-energy Tamil (ta-IN) like an electrifying Tamil cricket and sports commentator, rising excitement, lively punchy rhythm.",
  },
  "ta-ananya": {
    baseVoice: "Zephyr",
    style: "Speak in slow, tranquil, serene Tamil (ta-IN) as a calm female meditation and devotional guide, peaceful breathing, warm reassuring softness.",
  },
  "ta-raghavan": {
    baseVoice: "Charon",
    style: "Speak in dignified, poetic Tamil (ta-IN) with classic Senthamizh grace like a distinguished elder Tamil scholar and literary narrator, measured cadence, timeless warmth.",
  },
};

app.post("/api/ai/voiceover", async (req, res) => {
  try {
    const {
      text = "",
      voice = "Kore",
      style = "Clear, engaging video narrator",
      language = "en-US",
    } = req.body || {};

    if (!text || typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Please provide text for the voiceover." });
      return;
    }

    const allowedVoices = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"];
    const tamilPersona = typeof voice === "string" ? TAMIL_VOICE_PERSONAS[voice] : undefined;
    const safeVoice = tamilPersona
      ? tamilPersona.baseVoice
      : allowedVoices.includes(voice)
      ? voice
      : "Kore";
    const resolvedLanguage = tamilPersona ? "ta-IN" : String(language || "en-US");
    const customStyle = String(style || "").trim();
    const resolvedStyle = tamilPersona
      ? customStyle && customStyle !== tamilPersona.style
        ? `${tamilPersona.style} Additional delivery nuance: ${customStyle}.`
        : tamilPersona.style
      : customStyle || "Clear, natural narrator";

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text: text.trim().slice(0, 2000),
          annotations: [
            {
              type: "speech_metadata",
              style: resolvedStyle,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language: resolvedLanguage,
            voice: safeVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error(`No voiceover audio returned (${interaction.status ?? "unknown"})`);
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
      voice: tamilPersona ? voice : safeVoice,
      baseVoice: safeVoice,
      language: resolvedLanguage,
    });
  } catch (err) {
    console.error("Voiceover TTS error:", err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/dialogue", async (req, res) => {
  try {
    const { lines = [], speakerAVoice = "Puck", speakerBVoice = "Kore" } = req.body || {};
    if (!Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: "Provide at least one dialogue line." });
      return;
    }

    const inputBlocks = lines.slice(0, 12).map((line: { speaker?: string; text?: string; style?: string }) => {
      const speaker = line.speaker === "B" ? "Host B" : "Host A";
      return {
        type: "text" as const,
        text: `${speaker}: ${String(line.text || "").trim()}`,
        annotations: [
          {
            type: "speech_metadata" as const,
            speaker,
            style: String(line.style || (speaker === "Host A" ? "Warm, energetic host" : "Articulate, curious co-host")),
          },
        ],
      };
    });

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-tts",
      input: inputBlocks,
      response_format: { type: "audio" },
      generation_config: {
        speech_config: {
          speakers: [
            { speaker: "Host A", voice: String(speakerAVoice || "Puck") },
            { speaker: "Host B", voice: String(speakerBVoice || "Kore") },
          ],
        },
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error(`No dialogue audio returned (${interaction.status ?? "unknown"})`);
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
    });
  } catch (err) {
    console.error("Dialogue TTS error:", err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/transcribe", async (req, res) => {
  try {
    const { audioBase64 = "", mimeType = "audio/wav" } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== "string") {
      res.status(400).json({ error: "Please supply audio data to transcribe." });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: String(mimeType || "audio/wav"),
        },
        {
          type: "text",
          text: "Transcribe this audio accurately into clean sentences suitable for video captions.",
        },
      ],
      store: false,
    });

    res.json({ transcript: (interaction.output_text || "").trim() });
  } catch (err) {
    console.error("Transcribe error:", err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CutFlow Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
