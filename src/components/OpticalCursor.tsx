"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

/**
 * Minimalist archival viewfinder cursor for desktop fine-pointer devices.
 */
export default function OpticalCursor() {
  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const [cursorLabel, setCursorLabel] = useState<string>("");
  const [visible, setVisible] = useState<boolean>(false);

  useEffect(() => {
    const isFinePointer = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    ).matches;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!isFinePointer || prefersReduced || !ringRef.current || !dotRef.current) {
      return;
    }

    const moveRingX = gsap.quickTo(ringRef.current, "x", {
      duration: 0.34,
      ease: "power3.out",
    });
    const moveRingY = gsap.quickTo(ringRef.current, "y", {
      duration: 0.34,
      ease: "power3.out",
    });
    const moveDotX = gsap.quickTo(dotRef.current, "x", {
      duration: 0.1,
      ease: "power2.out",
    });
    const moveDotY = gsap.quickTo(dotRef.current, "y", {
      duration: 0.1,
      ease: "power2.out",
    });

    const onMouseMove = (e: MouseEvent) => {
      setVisible((curr) => (curr ? curr : true));
      moveRingX(e.clientX);
      moveRingY(e.clientY);
      moveDotX(e.clientX);
      moveDotY(e.clientY);

      const target = e.target as HTMLElement | null;
      const tagged = target?.closest("[data-cursor]") as HTMLElement | null;
      const nextLabel = tagged?.getAttribute("data-cursor") ?? "";
      setCursorLabel((curr) => (curr === nextLabel ? curr : nextLabel));
    };

    const onMouseLeave = () => {
      setVisible(false);
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
    };
  }, []);

  const hasLabel = cursorLabel.length > 0;

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        className={`pointer-events-none fixed left-0 top-0 z-[70] hidden -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition-[width,height,background-color,border-color,opacity] duration-200 md:flex ${
          visible ? "opacity-100" : "opacity-0"
        } ${
          hasLabel
            ? "h-16 w-16 border-[#171512] bg-[#f5f1e8]/90 shadow-sm backdrop-blur-xs"
            : "h-8 w-8 border-[#171512]/35 bg-transparent"
        }`}
      >
        {hasLabel && (
          <span className="font-mono text-[9px] font-semibold tracking-[0.2em] text-[#171512] uppercase">
            {cursorLabel}
          </span>
        )}
      </div>

      <div
        ref={dotRef}
        aria-hidden="true"
        className={`pointer-events-none fixed left-0 top-0 z-[70] hidden h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#9a472c] transition-opacity duration-200 md:block ${
          visible && !hasLabel ? "opacity-90" : "opacity-0"
        }`}
      />
    </>
  );
}
