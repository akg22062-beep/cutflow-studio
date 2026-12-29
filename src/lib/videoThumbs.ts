const stripCache = new Map<string, string[]>();
const pending = new Set<string>();

/**
 * Extracts a strip of lightweight JPEG frame thumbnails from an HTML5 video URL
 * for rendering real video filmstrips on the timeline.
 */
export async function extractVideoFilmstrip(
  assetId: string,
  url: string,
  frameCount = 5
): Promise<string[]> {
  if (stripCache.has(assetId)) return stripCache.get(assetId)!;
  if (pending.has(assetId)) return [];
  pending.add(assetId);

  try {
    const frames = await new Promise<string[]>((resolve) => {
      const video = document.createElement("video");
      video.src = url;
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = "anonymous";
      video.preload = "auto";

      const results: string[] = [];
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 54;
      const ctx = canvas.getContext("2d");

      const finish = () => {
        video.src = "";
        resolve(results);
      };

      const timeout = window.setTimeout(finish, 6000);

      video.onerror = () => {
        window.clearTimeout(timeout);
        finish();
      };

      video.onloadedmetadata = async () => {
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
        for (let i = 0; i < frameCount; i++) {
          const target = Math.min(dur - 0.05, Math.max(0, (i / Math.max(1, frameCount - 1)) * dur * 0.92));
          await new Promise<void>((res) => {
            const onSeeked = () => {
              video.removeEventListener("seeked", onSeeked);
              if (ctx && video.videoWidth > 0) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                try {
                  results.push(canvas.toDataURL("image/jpeg", 0.55));
                } catch {
                  // cross-origin canvas taint fallback
                }
              }
              res();
            };
            video.addEventListener("seeked", onSeeked);
            try {
              video.currentTime = target;
            } catch {
              video.removeEventListener("seeked", onSeeked);
              res();
            }
          });
        }
        window.clearTimeout(timeout);
        finish();
      };
    });

    if (frames.length > 0) stripCache.set(assetId, frames);
    return frames;
  } finally {
    pending.delete(assetId);
  }
}

export function getCachedFilmstrip(assetId: string): string[] | undefined {
  return stripCache.get(assetId);
}
