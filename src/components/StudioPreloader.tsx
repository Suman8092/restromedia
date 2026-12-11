"use client";

import { useEffect, useRef, useState } from "react";
import { useProgress } from "@react-three/drei";
import gsap from "gsap";
import { STUDIO_CONFIG } from "@/data/portfolio";

/**
 * Clean ivory archival curtain that tracks 3D GLTF + 2K texture readiness
 * and smoothly lifts upward once the camera model is ready (with a 2.2s safety ceiling).
 */
export default function StudioPreloader() {
  const { progress, active } = useProgress();
  const curtainRef = useRef<HTMLDivElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const [readyToLift, setReadyToLift] = useState(false);

  useEffect(() => {
    if (!active && progress >= 100) {
      const t = window.setTimeout(() => setReadyToLift(true), 220);
      return () => window.clearTimeout(t);
    }
  }, [active, progress]);

  useEffect(() => {
    const safetyTimer = window.setTimeout(() => setReadyToLift(true), 4500);
    return () => window.clearTimeout(safetyTimer);
  }, []);

  useEffect(() => {
    if (!readyToLift || !curtainRef.current || dismissed) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      const id = window.setTimeout(() => setDismissed(true), 0);
      return () => window.clearTimeout(id);
    }

    const tween = gsap.to(curtainRef.current, {
      yPercent: -100,
      duration: 0.85,
      ease: "power3.inOut",
      onComplete: () => setDismissed(true),
    });

    return () => {
      tween.kill();
    };
  }, [readyToLift, dismissed]);

  if (dismissed) return null;

  const displayPct = readyToLift ? 100 : Math.min(99, Math.round(progress));

  return (
    <div
      ref={curtainRef}
      aria-live="polite"
      aria-label="Loading 3D studio optics"
      className="fixed inset-0 z-[80] flex flex-col justify-between bg-[#f5f1e8] p-5 text-[#171512] sm:p-8 md:p-14"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[10px] tracking-[0.2em] uppercase text-[#6e675e] sm:text-[11px] sm:tracking-[0.24em]">
        <span>{STUDIO_CONFIG.brandName} · Studio</span>
        <span>{STUDIO_CONFIG.location}</span>
      </div>

      <div className="my-auto flex flex-col items-center text-center">
        <p className="font-mono text-[9px] tracking-[0.24em] text-[#9a472c] uppercase sm:text-[10px] sm:tracking-[0.3em]">
          Calibrating 50mm f/1.2 Optics
        </p>
        <p className="mt-4 font-serif text-5xl font-normal tracking-tight tabular-nums sm:text-8xl">
          {String(displayPct).padStart(2, "0")}%
        </p>
        <div className="mt-6 h-[1.5px] w-40 bg-[#171512]/12 sm:w-48">
          <div
            className="h-full bg-[#9a472c] transition-all duration-200"
            style={{ width: `${displayPct}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[9px] tracking-[0.18em] text-[#6e675e] uppercase sm:text-[10px] sm:tracking-[0.22em]">
        <span>2K PBR Camera Rig</span>
        <span>Scroll Experience</span>
      </div>
    </div>
  );
}
