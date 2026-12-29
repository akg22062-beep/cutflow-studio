import { MediaAsset, ProjectState } from "../types/editor";

const DB_NAME = "cutflow_studio_db";
const DB_VERSION = 1;
const STORE_PROJECTS = "projects";
const STORE_BLOBS = "media_blobs";

export interface SavedProjectRecord {
  id: string;
  name: string;
  updatedAt: number;
  clipCount: number;
  aspectRatio: string;
  duration: number;
  data: ProjectState;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB unavailable"));
  });
}

export async function saveMediaBlob(assetId: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, "readwrite");
      tx.objectStore(STORE_BLOBS).put(blob, assetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful fallback if storage quota is exceeded
  }
}

export async function loadMediaBlob(assetId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    const result = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, "readonly");
      const req = tx.objectStore(STORE_BLOBS).get(assetId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(assetId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_BLOBS, "readwrite");
      tx.objectStore(STORE_BLOBS).delete(assetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function saveProjectRecord(id: string, state: ProjectState): Promise<SavedProjectRecord> {
  const duration = state.clips.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);
  const serializable: ProjectState = {
    ...state,
    assets: state.assets.map((a) => ({
      ...a,
      // Blob URLs are ephemeral per session; rehydrated via IndexedDB media_blobs on load
      url: a.url?.startsWith("blob:") ? undefined : a.url,
    })),
  };
  const record: SavedProjectRecord = {
    id,
    name: state.settings.name || "Untitled",
    updatedAt: Date.now(),
    clipCount: state.clips.length,
    aspectRatio: state.settings.aspectRatio,
    duration,
    data: serializable,
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, "readwrite");
    tx.objectStore(STORE_PROJECTS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

export async function listProjectRecords(): Promise<SavedProjectRecord[]> {
  try {
    const db = await openDb();
    const list = await new Promise<SavedProjectRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as SavedProjectRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function loadProjectRecord(id: string): Promise<SavedProjectRecord | null> {
  try {
    const db = await openDb();
    const record = await new Promise<SavedProjectRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve((req.result as SavedProjectRecord) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function deleteProjectRecord(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, "readwrite");
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

/**
 * Rehydrates ephemeral blob: URLs for all assets stored in IndexedDB.
 */
export async function rehydrateAssetUrls(assets: MediaAsset[]): Promise<MediaAsset[]> {
  return Promise.all(
    assets.map(async (asset) => {
      if (asset.url || asset.type === "scene") return asset;
      const blob = await loadMediaBlob(asset.id);
      if (!blob) return asset;
      return {
        ...asset,
        url: URL.createObjectURL(blob),
        sizeBytes: asset.sizeBytes || blob.size,
      };
    })
  );
}

export interface PortableProjectBundle {
  format: "cutflow-project-v1";
  exportedAt: string;
  project: ProjectState;
}

export function buildPortableProjectBlob(state: ProjectState): Blob {
  const bundle: PortableProjectBundle = {
    format: "cutflow-project-v1",
    exportedAt: new Date().toISOString(),
    project: {
      ...state,
      assets: state.assets.map((a) => ({
        ...a,
        url: a.url?.startsWith("blob:") ? undefined : a.url,
      })),
    },
  };
  return new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
}

export async function parsePortableProjectFile(file: File): Promise<ProjectState> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<PortableProjectBundle> & Partial<ProjectState>;
  const candidate = parsed.project || (parsed as ProjectState);
  if (!candidate?.settings || !Array.isArray(candidate.tracks) || !Array.isArray(candidate.clips)) {
    throw new Error("Invalid CutFlow project file.");
  }
  return {
    settings: candidate.settings,
    tracks: candidate.tracks,
    clips: candidate.clips,
    assets: Array.isArray(candidate.assets) ? candidate.assets : [],
  };
}
