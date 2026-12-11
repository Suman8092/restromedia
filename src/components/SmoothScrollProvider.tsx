"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

interface SmoothScrollContextValue {
  scrollToTarget: (target: string | number | HTMLElement) => void;
  setScrollPaused: (paused: boolean) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  scrollToTarget: () => {},
  setScrollPaused: () => {},
});

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

export default function SmoothScrollProvider({
  children,
}: {
  children: ReactNode;
}) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) return;

    gsap.registerPlugin(ScrollTrigger);

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.35,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", ScrollTrigger.update);

    const updateTicker = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(updateTicker);
    gsap.ticker.lagSmoothing(0);

    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        ScrollTrigger.refresh();
      });
    }

    const onAnchorClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href) return;

      e.preventDefault();
      if (href === "#") {
        lenis.scrollTo(0, { duration: 1.4 });
        return;
      }
      const el = document.querySelector(href) as HTMLElement | null;
      if (el) {
        lenis.scrollTo(el, { duration: 1.3, offset: -12 });
      }
    };

    document.addEventListener("click", onAnchorClick);

    return () => {
      document.removeEventListener("click", onAnchorClick);
      gsap.ticker.remove(updateTicker);
      lenis.destroy();
      lenisRef.current = null;
      document.documentElement.style.overflow = "";
    };
  }, []);

  const setScrollPaused = useCallback((paused: boolean) => {
    if (paused) {
      lenisRef.current?.stop();
      document.documentElement.style.overflow = "hidden";
    } else {
      document.documentElement.style.overflow = "";
      lenisRef.current?.start();
    }
  }, []);

  const scrollToTarget = useCallback(
    (target: string | number | HTMLElement) => {
      setScrollPaused(false);
      const lenis = lenisRef.current;
      if (lenis) {
        lenis.scrollTo(target, { duration: 1.3 });
        return;
      }
      if (typeof target === "number") {
        window.scrollTo({ top: target, behavior: "smooth" });
      } else if (typeof target === "string") {
        document.querySelector(target)?.scrollIntoView({ behavior: "smooth" });
      } else {
        target.scrollIntoView({ behavior: "smooth" });
      }
    },
    [setScrollPaused]
  );

  return (
    <SmoothScrollContext.Provider value={{ scrollToTarget, setScrollPaused }}>
      {children}
    </SmoothScrollContext.Provider>
  );
}
