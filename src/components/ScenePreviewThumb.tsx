import { useEffect, useRef } from "react";
import { FilterId, LutPresetId, SceneThemeId } from "../types/editor";
import { buildLutCssFilter, drawLutGrade, drawPostEffects, drawProceduralScene } from "../lib/renderer";

interface ScenePreviewThumbProps {
  theme: SceneThemeId;
  filter?: FilterId;
  lut?: LutPresetId;
  lutIntensity?: number;
  width?: number;
  height?: number;
  animate?: boolean;
  className?: string;
}

export function ScenePreviewThumb({
  theme,
  filter = "none",
  lut = "none",
  lutIntensity = 100,
  width = 240,
  height = 135,
  animate = false,
  className = "",
}: ScenePreviewThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = animate ? (now - start) / 1000 : 1.4;
      ctx.save();
      ctx.filter = lut !== "none" ? buildLutCssFilter(lut, lutIntensity) : "none";
      drawProceduralScene(ctx, theme, width, height, t);
      ctx.filter = "none";
      ctx.restore();

      if (filter !== "none") {
        drawPostEffects(ctx, "none", filter, width, height, t);
      }
      if (lut !== "none") {
        drawLutGrade(ctx, lut, lutIntensity, width, height);
      }
      if (animate) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw(start);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [theme, filter, lut, lutIntensity, width, height, animate]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`block w-full h-full object-cover ${className}`}
    />
  );
}
