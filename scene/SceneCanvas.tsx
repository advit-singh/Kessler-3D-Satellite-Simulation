/**
 * SceneCanvas — React component mounting the Three.js canvas.
 * Source: docs/06-system-architecture.md (scene/SceneCanvas.tsx)
 *
 * WHY a dedicated component: The canvas element must exist in the DOM
 * before Three.js can attach a renderer. This component creates the
 * canvas, initializes SceneManager on mount, and handles resize/context-loss.
 */

"use client";

import { useEffect, useRef, useCallback } from "react";

import { SceneManager } from "@/scene/SceneManager";

let sceneManager: SceneManager | null = null;

/** Exposes the SceneManager singleton for external access. */
export function getSceneManager(): SceneManager | null {
  return sceneManager;
}

export function SceneCanvas(): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleResize = useCallback(() => {
    if (sceneManager) {
      sceneManager.handleResize(window.innerWidth, window.innerHeight);
    }
  }, []);

  const handleContextLost = useCallback((event: Event) => {
    event.preventDefault();
    console.error(
      JSON.stringify({
        level: "error",
        event: "WEBGL_CONTEXT_LOST",
        timestamp: new Date().toISOString(),
      }),
    );
  }, []);

  const handleContextRestored = useCallback(() => {
    console.warn(
      JSON.stringify({
        level: "warn",
        event: "WEBGL_CONTEXT_RESTORED",
        timestamp: new Date().toISOString(),
      }),
    );
    if (sceneManager) {
      sceneManager.handleContextRestored();
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    /* Initialize SceneManager */
    sceneManager = new SceneManager(canvas);
    sceneManager.start();

    /* Event listeners */
    window.addEventListener("resize", handleResize);
    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);

    return () => {
      window.removeEventListener("resize", handleResize);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);

      if (sceneManager) {
        sceneManager.dispose();
        sceneManager = null;
      }
    };
  }, [handleResize, handleContextLost, handleContextRestored]);

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        zIndex: 0,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
        }}
      />
    </div>
  );
}
