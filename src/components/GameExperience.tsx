"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  forwardRef,
  type FormEvent,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Aperture,
  ArrowUpRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  HOSPITALITY_PROJECTS,
  SHOOT_PACKAGES,
  STUDIO_CONFIG,
  type HospitalityProject,
} from "@/data/portfolio";
import GameCanvasScene from "./GameCanvasScene";
import type { GameScrollState } from "./GameWorld3D";
import ShutterIrisOverlay from "./ShutterIrisOverlay";
import { useSmoothScroll } from "./SmoothScrollProvider";
import { useSound } from "./SoundContext";
import {
  playLensDetentSound,
  playMountLockSound,
  playShutterClickSound,
} from "@/lib/shutterAudio";

export interface GameExperienceHandle {
  flyToProgress: (targetP: number) => void;
}

interface GameExperienceProps {
  shootType: string;
  onShootTypeChange: (shootType: string) => void;
  onInspectProject: (project: HospitalityProject) => void;
}

type HudZone =
  | "optics"
  | "portal"
  | "tunnel"
  | "monoliths"
  | "vault"
  | "studio";

interface WaypointDef {
  id: HudZone;
  code: string;
  label: string;
  targetProgress: number;
}

const WAYPOINTS: WaypointDef[] = [
  { id: "optics", code: "01", label: "Optics", targetProgress: 0.0 },
  { id: "portal", code: "02", label: "Portal", targetProgress: 0.2 },
  { id: "monoliths", code: "03", label: "Archive", targetProgress: 0.42 },
  { id: "vault", code: "04", label: "Color Vault", targetProgress: 0.76 },
  { id: "studio", code: "05", label: "Booking", targetProgress: 0.98 },
];

const MONOLITH_STOPS = [0.42, 0.5, 0.575, 0.65];

const LAB_SAMPLES = [
  { idx: 0, label: "Kitchen Pass", lens: "35mm T1.5 Anamorphic" },
  { idx: 1, label: "Evening Plate", lens: "50mm f/1.2 Noctilux" },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function getZoneFromProgress(p: number): HudZone {
  if (p < 0.165) return "optics";
  if (p < 0.255) return "portal";
  if (p < 0.375) return "tunnel";
  if (p < 0.685) return "monoliths";
  if (p < 0.845) return "vault";
  return "studio";
}

function getMonolithIndexFromProgress(p: number): number {
  if (p < 0.46) return 0;
  if (p < 0.54) return 1;
  if (p < 0.615) return 2;
  return 3;
}

const GameExperience = forwardRef<GameExperienceHandle, GameExperienceProps>(
  function GameExperience(
    { shootType, onShootTypeChange, onInspectProject },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const shutterOverlayRef = useRef<HTMLDivElement>(null);
    const bladeRefs = useRef<(SVGGElement | null)[]>([]);
    const flashOverlayRef = useRef<HTMLDivElement>(null);
    const railBarRef = useRef<HTMLDivElement>(null);
    const telemetryRef = useRef<HTMLSpanElement>(null);

    const gameStateRef = useRef<GameScrollState>({
      progress: 0,
      mountFlash: 0,
      shotImpulse: 0,
      labSplit: 0.5,
      labSampleIdx: 0,
      freeCam: false,
      hoveredProjectId: null,
    });

    const mountTriggeredRef = useRef(false);
    const shutterTriggeredRef = useRef(false);
    const zoneRef = useRef<HudZone>("optics");
    const monoIdxRef = useRef<number>(0);
    const scrollTriggerRef = useRef<ScrollTrigger | null>(null);

    const [activeZone, setActiveZone] = useState<HudZone>("optics");
    const [activeMonolithIdx, setActiveMonolithIdx] = useState<number>(0);
    const [lensLockedBadge, setLensLockedBadge] = useState<boolean>(false);
    const [hoveredProject, setHoveredProject] =
      useState<HospitalityProject | null>(null);
    const [freeCam, setFreeCam] = useState<boolean>(false);
    const [labSplitPct, setLabSplitPct] = useState<number>(50);
    const [labSampleIdx, setLabSampleIdx] = useState<number>(0);
    const [reducedMotion, setReducedMotion] = useState<boolean>(false);

    // Studio Inquiry Form state (Zone 5)
    const [venueName, setVenueName] = useState("");
    const [city, setCity] = useState("");
    const [email, setEmail] = useState("");
    const [notes, setNotes] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [confirmedRef, setConfirmedRef] = useState<{
      referenceId: string;
      venueName: string;
    } | null>(null);

    const { scrollToTarget, setScrollPaused } = useSmoothScroll();
    const { soundEnabled, setSoundEnabled } = useSound();
    const soundEnabledRef = useRef(soundEnabled);

    useEffect(() => {
      soundEnabledRef.current = soundEnabled;
    }, [soundEnabled]);

    useEffect(() => {
      const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => setReducedMotion(mql.matches);
      sync();
      mql.addEventListener("change", sync);
      return () => mql.removeEventListener("change", sync);
    }, []);

    useEffect(() => {
      return () => {
        setScrollPaused(false);
      };
    }, [setScrollPaused]);

    const applyProgressSideEffects = useCallback((p: number) => {
      const clamped = clamp01(p);
      gameStateRef.current.progress = clamped;

      if (railBarRef.current) {
        railBarRef.current.style.transform = `scaleX(${clamped})`;
      }
      if (telemetryRef.current) {
        const focalMm =
          clamped < 0.16
            ? Math.round(50 + clamped * 120)
            : Math.round(24 + ((clamped - 0.16) / 0.84) * 61);
        const zDepth = (clamped * 47.5).toFixed(1);
        telemetryRef.current.textContent = `${focalMm}MM · Z -${zDepth}M`;
      }

      // Mount bayonet click at p >= 0.082
      if (clamped >= 0.082 && !mountTriggeredRef.current) {
        mountTriggeredRef.current = true;
        gameStateRef.current.mountFlash = 1;
        setLensLockedBadge(true);
        playMountLockSound(soundEnabledRef.current);
      } else if (clamped < 0.072 && mountTriggeredRef.current) {
        mountTriggeredRef.current = false;
        setLensLockedBadge(false);
      }

      // 8-Blade Shutter Diaphragm Animation (p = 0.132 .. 0.185)
      if (shutterOverlayRef.current) {
        if (clamped >= 0.132 && clamped <= 0.185) {
          const mid = 0.158;
          const half = 0.026;
          const amt = clamp01(1 - Math.abs(clamped - mid) / half);
          const eased = amt * amt * (3 - 2 * amt);
          shutterOverlayRef.current.style.opacity = String(eased * 0.94);

          const tx = 98 - eased * 112;
          const ty = -98 + eased * 112;
          const rot = -eased * 16;
          for (const blade of bladeRefs.current) {
            if (blade) {
              blade.setAttribute(
                "transform",
                `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) rotate(${rot.toFixed(1)})`
              );
            }
          }
        } else {
          shutterOverlayRef.current.style.opacity = "0";
        }
      }

      // Shutter Click + Flash Pulse at lens dive peak (p >= 0.155)
      if (clamped >= 0.155 && !shutterTriggeredRef.current) {
        shutterTriggeredRef.current = true;
        playShutterClickSound(soundEnabledRef.current);
        if (flashOverlayRef.current) {
          gsap.fromTo(
            flashOverlayRef.current,
            { opacity: 0.75 },
            { opacity: 0, duration: 0.42, ease: "power2.out" }
          );
        }
      } else if (clamped < 0.135) {
        shutterTriggeredRef.current = false;
      }

      const nextZone = getZoneFromProgress(clamped);
      if (nextZone !== zoneRef.current) {
        zoneRef.current = nextZone;
        setActiveZone(nextZone);
        if (nextZone !== "monoliths") {
          gameStateRef.current.hoveredProjectId = null;
          setHoveredProject(null);
        }
      }

      if (nextZone === "monoliths") {
        const nextMono = getMonolithIndexFromProgress(clamped);
        if (nextMono !== monoIdxRef.current) {
          monoIdxRef.current = nextMono;
          setActiveMonolithIdx(nextMono);
          playLensDetentSound(soundEnabledRef.current);
        }
      }
    }, []);

    const flyToProgress = useCallback(
      (targetP: number) => {
        const clamped = clamp01(targetP);
        if (freeCam) {
          setFreeCam(false);
          gameStateRef.current.freeCam = false;
          setScrollPaused(false);
        }

        if (reducedMotion || !containerRef.current) {
          applyProgressSideEffects(clamped);
          return;
        }

        const container = containerRef.current;
        const st = scrollTriggerRef.current;
        const targetY =
          st && st.end > st.start
            ? st.start + (st.end - st.start) * clamped
            : container.offsetTop +
              Math.max(1, container.offsetHeight - window.innerHeight) * clamped;
        scrollToTarget(targetY);
      },
      [
        freeCam,
        reducedMotion,
        applyProgressSideEffects,
        scrollToTarget,
        setScrollPaused,
      ]
    );

    useImperativeHandle(
      ref,
      () => ({
        flyToProgress,
      }),
      [flyToProgress]
    );

    // Master GSAP ScrollTrigger binding driving the entire 3D game camera rail
    useEffect(() => {
      if (reducedMotion || !containerRef.current) return;

      gsap.registerPlugin(ScrollTrigger);
      const trigger = ScrollTrigger.create({
        trigger: containerRef.current,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.7,
        onUpdate: (self) => {
          applyProgressSideEffects(self.progress);
        },
      });
      scrollTriggerRef.current = trigger;

      const onOrientation = () => {
        window.setTimeout(() => ScrollTrigger.refresh(), 160);
      };
      window.addEventListener("orientationchange", onOrientation);

      return () => {
        window.removeEventListener("orientationchange", onOrientation);
        trigger.kill();
        scrollTriggerRef.current = null;
      };
    }, [reducedMotion, applyProgressSideEffects]);

    // Keyboard flight controls: W / ArrowUp, S / ArrowDown, and 1..5 Zone Hotkeys
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (freeCam) {
          if (e.key === "Escape") {
            setFreeCam(false);
            gameStateRef.current.freeCam = false;
            setScrollPaused(false);
          }
          return;
        }

        if (e.key === "ArrowDown" || e.key.toLowerCase() === "s") {
          e.preventDefault();
          flyToProgress(gameStateRef.current.progress + 0.065);
        } else if (e.key === "ArrowUp" || e.key.toLowerCase() === "w") {
          e.preventDefault();
          flyToProgress(gameStateRef.current.progress - 0.065);
        } else if (["1", "2", "3", "4", "5"].includes(e.key)) {
          const wp = WAYPOINTS[Number(e.key) - 1];
          if (wp) flyToProgress(wp.targetProgress);
        }
      };

      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [freeCam, flyToProgress, setScrollPaused]);

    const handleToggleFreeCam = () => {
      const next = !freeCam;
      setFreeCam(next);
      gameStateRef.current.freeCam = next;
      setScrollPaused(next);
    };

    const handleSnapShutter = () => {
      gameStateRef.current.shotImpulse = 1;
      gameStateRef.current.mountFlash = 0.85;
      playShutterClickSound(soundEnabledRef.current);
      if (flashOverlayRef.current) {
        gsap.fromTo(
          flashOverlayRef.current,
          { opacity: 0.65 },
          { opacity: 0, duration: 0.36, ease: "power2.out" }
        );
      }
    };

    const handleHoverProject = useCallback(
      (proj: HospitalityProject | null) => {
        gameStateRef.current.hoveredProjectId = proj?.id ?? null;
        setHoveredProject(proj);
      },
      []
    );

    const handleSelectProject = useCallback(
      (proj: HospitalityProject) => {
        gameStateRef.current.hoveredProjectId = null;
        setHoveredProject(null);
        document.body.style.cursor = "auto";
        onInspectProject(proj);
      },
      [onInspectProject]
    );

    const handleLabSplitChange = (pct: number) => {
      const clampedPct = Math.max(5, Math.min(95, pct));
      setLabSplitPct(clampedPct);
      gameStateRef.current.labSplit = clampedPct / 100;
    };

    const handleLabSampleChange = (idx: number) => {
      setLabSampleIdx(idx);
      gameStateRef.current.labSampleIdx = idx;
      playLensDetentSound(soundEnabledRef.current);
    };

    const handleSubmitInquiry = async (e: FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      setSubmitError(null);
      try {
        const res = await fetch("/api/inquiry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            venueName: venueName.trim(),
            city: city.trim(),
            email: email.trim(),
            shootType,
            notes: notes.trim(),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          referenceId?: string;
          venueName?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.referenceId) {
          throw new Error(
            data.error ?? "Unable to log brief. Check venue & email fields."
          );
        }
        playShutterClickSound(soundEnabledRef.current);
        setConfirmedRef({
          referenceId: data.referenceId,
          venueName: data.venueName ?? venueName.trim(),
        });
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : "Network error sending brief."
        );
      } finally {
        setSubmitting(false);
      }
    };

    const activeProject =
      HOSPITALITY_PROJECTS[activeMonolithIdx] ?? HOSPITALITY_PROJECTS[0];

    return (
      <section
        ref={containerRef}
        id="world-experience"
        aria-label="Interactive 3D hospitality cinematography gallery"
        className={`relative w-full bg-[#ede8de] ${
          reducedMotion
            ? "h-screen supports-[height:100dvh]:h-[100dvh]"
            : "h-[1050vh]"
        }`}
      >
        <div className="sticky top-0 h-screen w-full overflow-hidden supports-[height:100dvh]:h-[100dvh]">
          {/* Full-Viewport Game-Engine 3D Canvas */}
          <div
            data-lenis-prevent={freeCam ? "" : undefined}
            className={`absolute inset-0 h-full w-full ${
              freeCam ? "touch-none cursor-grab active:cursor-grabbing" : ""
            }`}
          >
            <GameCanvasScene
              gameStateRef={gameStateRef}
              freeCam={freeCam}
              onSelectProject={handleSelectProject}
              onHoverProject={handleHoverProject}
            />
          </div>

          {/* Warm Tungsten Optical Viewfinder Frame Corner Brackets */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 z-10 border border-[#171512]/[0.06] sm:inset-6"
          >
            <span className="absolute -left-px -top-px h-3.5 w-3.5 border-l-2 border-t-2 border-[#9a472c]/70" />
            <span className="absolute -right-px -top-px h-3.5 w-3.5 border-r-2 border-t-2 border-[#9a472c]/70" />
            <span className="absolute -bottom-px -left-px h-3.5 w-3.5 border-b-2 border-l-2 border-[#9a472c]/70" />
            <span className="absolute -bottom-px -right-px h-3.5 w-3.5 border-b-2 border-r-2 border-[#9a472c]/70" />
          </div>

          {/* 8-Blade Mechanical Diaphragm + Optical Flash */}
          <ShutterIrisOverlay
            ref={shutterOverlayRef}
            bladeRefs={bladeRefs}
          />
          <div
            ref={flashOverlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 bg-[#fffaf0] opacity-0"
          />

          {/* ==================== TOP GAME HUD HEADER ==================== */}
          <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-3 py-3 sm:px-10 sm:py-5">
            <div className="pointer-events-auto flex items-center gap-2 border border-[#171512]/12 bg-[#f5f1e8]/80 px-2.5 py-1.5 backdrop-blur-md sm:gap-3.5 sm:px-4 sm:py-2">
              <Aperture className="h-4 w-4 shrink-0 text-[#9a472c]" />
              <div className="flex items-center gap-2.5">
                <span className="font-serif text-base font-medium tracking-tight text-[#171512] sm:text-lg">
                  {STUDIO_CONFIG.brandName}
                </span>
                <span className="hidden h-3 w-px bg-[#171512]/20 sm:inline-block" />
                <span
                  ref={telemetryRef}
                  className="hidden font-mono text-[10px] tracking-[0.2em] text-[#6e675e] uppercase tabular-nums sm:inline-block"
                >
                  50MM · Z -0.0M
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center justify-end gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleToggleFreeCam}
                data-cursor="ORBIT"
                className={`inline-flex items-center gap-1.5 border px-2.5 py-2 font-mono text-[9px] tracking-[0.15em] uppercase transition backdrop-blur-md sm:gap-2 sm:px-3.5 sm:text-[10px] sm:tracking-[0.18em] ${
                  freeCam
                    ? "border-[#9a472c] bg-[#9a472c] text-[#f5f1e8]"
                    : "border-[#171512]/15 bg-[#f5f1e8]/80 text-[#171512] hover:border-[#171512]/40"
                }`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">
                  {freeCam ? "Rail" : "Orbit"}
                </span>
                <span className="hidden sm:inline">
                  {freeCam ? "Exit Free Cam" : "Free Orbit Cam"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                aria-label={soundEnabled ? "Mute shutter audio" : "Enable shutter audio"}
                className="inline-flex h-8 w-8 items-center justify-center border border-[#171512]/15 bg-[#f5f1e8]/80 text-[#171512] backdrop-blur-md transition hover:border-[#171512]/40 sm:h-9 sm:w-9"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#9a472c]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[#6e675e]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => flyToProgress(0.98)}
                data-cursor="BOOK"
                className="inline-flex items-center gap-1.5 bg-[#171512] px-3 py-2 font-mono text-[9px] tracking-[0.15em] text-[#f5f1e8] uppercase transition hover:bg-[#9a472c] sm:gap-2 sm:px-4 sm:text-[10px] sm:tracking-[0.18em]"
              >
                <span className="sm:hidden">Book</span>
                <span className="hidden sm:inline">Commission</span>
                <ArrowUpRight className="h-3 w-3 shrink-0" />
              </button>
            </div>
          </header>

          {/* Free Orbit Cam Notice Banner */}
          {freeCam && (
            <div className="pointer-events-auto fixed left-1/2 top-16 z-40 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2.5 border border-[#9a472c]/40 bg-[#f5f1e8]/92 px-3 py-1.5 shadow-lg backdrop-blur-md sm:top-20 sm:gap-3 sm:px-4 sm:py-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#9a472c]" />
              <span className="font-mono text-[9px] tracking-[0.14em] text-[#171512] uppercase sm:hidden">
                Drag · Pinch Zoom
              </span>
              <span className="hidden font-mono text-[10px] tracking-[0.18em] text-[#171512] uppercase sm:inline">
                Free Orbit Active · Drag to Orbit · Scroll to Zoom · ESC to Return
              </span>
              <button
                type="button"
                onClick={handleToggleFreeCam}
                className="border border-[#171512]/20 px-2 py-0.5 font-mono text-[9px] tracking-[0.14em] text-[#9a472c] uppercase sm:hidden"
              >
                Return
              </button>
            </div>
          )}

          {/* Hover Target Lock Prompt on 3D Monoliths */}
          {hoveredProject && (
            <div className="pointer-events-none fixed left-1/2 top-16 z-30 max-w-[calc(100vw-2rem)] -translate-x-1/2 border border-[#171512]/15 bg-[#171512]/90 px-4 py-1.5 text-[#f5f1e8] backdrop-blur-md sm:top-20">
              <div className="flex items-center gap-2 truncate font-mono text-[10px] tracking-[0.2em] uppercase">
                <Crosshair className="h-3 w-3 shrink-0 text-[#d98463]" />
                <span className="truncate">
                  Click Frame · {hoveredProject.venue} ({hoveredProject.lensSpec})
                </span>
              </div>
            </div>
          )}

          {/* ==================== ZONE OVERLAYS ==================== */}

          {/* ZONE 1: HERO OPTICS ASSEMBLY */}
          {!freeCam && activeZone === "optics" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[76px] z-20 flex flex-col items-center px-4 text-center sm:bottom-28 sm:px-6">
              <div className="inline-flex items-center gap-2 border border-[#171512]/12 bg-[#f5f1e8]/80 px-2.5 py-1 backdrop-blur-md sm:px-3.5 sm:py-1.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                    lensLockedBadge ? "bg-[#9a472c]" : "bg-[#6e675e]"
                  }`}
                />
                <span className="font-mono text-[9px] tracking-[0.14em] text-[#171512] uppercase sm:text-[10px] sm:tracking-[0.22em]">
                  {lensLockedBadge
                    ? "50mm f/1.2 Bayonet Locked · Diving Into Optics"
                    : "Detached 50mm f/1.2 Prime · Scroll To Engage Mount"}
                </span>
              </div>

              <h1 className="mt-3 max-w-2xl font-serif text-3xl leading-[1.06] font-normal tracking-tight text-[#171512] sm:mt-4 sm:text-6xl">
                {STUDIO_CONFIG.brandTagline}
              </h1>

              <p className="mt-2 font-mono text-[9px] tracking-[0.18em] text-[#6e675e] uppercase sm:text-[10px] sm:tracking-[0.24em]">
                <span className="sm:hidden">Swipe Up · Tap Rail · or Orbit</span>
                <span className="hidden sm:inline">
                  Scroll · Arrow ↓ / S · or Drag Free Orbit Cam
                </span>
              </p>
            </div>
          )}

          {/* ZONE 1.5: HERO DINING CINEMA PORTAL */}
          {!freeCam && activeZone === "portal" && (
            <div className="pointer-events-none absolute bottom-[76px] left-3.5 right-3.5 z-20 max-w-md sm:bottom-28 sm:left-10 sm:right-auto">
              <div className="pointer-events-auto border border-[#171512]/12 bg-[#f5f1e8]/84 p-4 shadow-xl backdrop-blur-md sm:p-5">
                <p className="font-mono text-[9px] tracking-[0.18em] text-[#9a472c] uppercase sm:text-[10px] sm:tracking-[0.24em]">
                  02 · Candlelight Capture ·{" "}
                  {STUDIO_CONFIG.heroCapture.cameraTelemetry.lens}
                </p>
                <h2 className="mt-1.5 font-serif text-2xl font-normal leading-tight text-[#171512] sm:mt-2 sm:text-3xl">
                  {STUDIO_CONFIG.heroCapture.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4f4942] sm:mt-2">
                  {STUDIO_CONFIG.heroCapture.subtitle}
                </p>
                <button
                  type="button"
                  onClick={() => flyToProgress(0.42)}
                  className="mt-3.5 inline-flex items-center gap-2 bg-[#171512] px-4 py-2 font-mono text-[10px] tracking-[0.18em] text-[#f5f1e8] uppercase transition hover:bg-[#9a472c] sm:mt-4"
                >
                  <span>Enter Aperture Tunnel</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* ZONE 2: ROTATING BRASS APERTURE TUNNEL */}
          {!freeCam && activeZone === "tunnel" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[76px] z-20 flex flex-col items-center px-4 text-center sm:bottom-28 sm:px-6">
              <div className="border border-[#171512]/12 bg-[#f5f1e8]/82 px-4 py-3 shadow-lg backdrop-blur-md sm:px-6 sm:py-4">
                <p className="font-mono text-[9px] tracking-[0.2em] text-[#9a472c] uppercase sm:text-[10px] sm:tracking-[0.24em]">
                  Optical Corridor · f/1.2 – f/8.0
                </p>
                <p className="mt-1 font-serif text-xl text-[#171512] sm:mt-1.5 sm:text-3xl">
                  120fps Kitchen Choreography Meets Print Stillness.
                </p>
              </div>
            </div>
          )}

          {/* ZONE 3: ACTIVE 3D HOSPITALITY MONOLITH HUD */}
          {!freeCam && activeZone === "monoliths" && (
            <div className="pointer-events-none absolute bottom-[76px] left-3.5 right-3.5 z-20 flex items-end justify-between sm:bottom-28 sm:left-10 sm:right-10">
              <div className="pointer-events-auto w-full max-w-md border border-[#171512]/15 bg-[#f5f1e8]/88 p-3.5 shadow-xl backdrop-blur-md sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[9px] tracking-[0.18em] text-[#6e675e] uppercase sm:text-[10px] sm:tracking-[0.22em]">
                  <span className="text-[#9a472c]">
                    Plate {activeProject.index} / 04 · {activeProject.category}
                  </span>
                  <span>{activeProject.lensSpec}</span>
                </div>

                <h2 className="mt-1.5 font-serif text-xl font-normal text-[#171512] sm:mt-2 sm:text-3xl">
                  {activeProject.venue} — {activeProject.title}
                </h2>

                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4f4942] sm:mt-1.5 sm:line-clamp-none">
                  {activeProject.location} · {activeProject.summary}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#171512]/10 pt-3 sm:mt-4 sm:pt-3.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const prevIdx =
                          (activeMonolithIdx - 1 + MONOLITH_STOPS.length) %
                          MONOLITH_STOPS.length;
                        flyToProgress(MONOLITH_STOPS[prevIdx]);
                      }}
                      aria-label="Previous monolith"
                      className="inline-flex h-8 w-8 items-center justify-center border border-[#171512]/15 text-[#171512] transition hover:border-[#171512] hover:bg-[#171512] hover:text-[#f5f1e8]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx =
                          (activeMonolithIdx + 1) % MONOLITH_STOPS.length;
                        flyToProgress(MONOLITH_STOPS[nextIdx]);
                      }}
                      aria-label="Next monolith"
                      className="inline-flex h-8 w-8 items-center justify-center border border-[#171512]/15 text-[#171512] transition hover:border-[#171512] hover:bg-[#171512] hover:text-[#f5f1e8]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectProject(activeProject)}
                    data-cursor="OPEN"
                    className="inline-flex items-center gap-2 bg-[#171512] px-3.5 py-2 font-mono text-[10px] tracking-[0.16em] text-[#f5f1e8] uppercase transition hover:bg-[#9a472c] sm:px-4 sm:tracking-[0.18em]"
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>Inspect Monograph</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ZONE 4: 3D GLSL COLOR GRADING VAULT CONTROLS */}
          {!freeCam && activeZone === "vault" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[76px] z-20 flex justify-center px-3.5 sm:bottom-28 sm:px-6">
              <div className="pointer-events-auto w-full max-w-xl border border-[#171512]/15 bg-[#f5f1e8]/90 p-3.5 shadow-xl backdrop-blur-md sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-[9px] tracking-[0.18em] text-[#9a472c] uppercase sm:text-[10px] sm:tracking-[0.2em]">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>04 · Live GLSL Color Vault</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {LAB_SAMPLES.map((sample) => (
                      <button
                        key={sample.idx}
                        type="button"
                        onClick={() => handleLabSampleChange(sample.idx)}
                        className={`px-2 py-1 font-mono text-[9px] tracking-[0.13em] uppercase transition sm:px-2.5 sm:text-[10px] sm:tracking-[0.15em] ${
                          labSampleIdx === sample.idx
                            ? "bg-[#171512] text-[#f5f1e8]"
                            : "border border-[#171512]/15 text-[#6e675e] hover:text-[#171512]"
                        }`}
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="flex items-center justify-between sm:contents">
                    <span className="font-mono text-[9px] tracking-[0.14em] text-[#6e675e] uppercase sm:order-1 sm:text-[10px]">
                      LOG C3 Raw
                    </span>
                    <span className="font-mono text-[9px] tracking-[0.14em] text-[#9a472c] uppercase sm:order-3 sm:text-[10px]">
                      2383 Print ({labSplitPct}%)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={labSplitPct}
                    onChange={(e) =>
                      handleLabSplitChange(Number(e.target.value))
                    }
                    aria-label="GLSL LOG to Tungsten print wipe split"
                    className="touch-none h-2 flex-1 cursor-pointer accent-[#9a472c] sm:order-2 sm:h-1.5"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ZONE 5: SCULPTURAL STUDIO FINALE & COMMISSION CONSOLE */}
          {!freeCam && activeZone === "studio" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[76px] top-16 z-20 flex items-end justify-center px-3.5 sm:bottom-24 sm:top-20 sm:items-center sm:justify-end sm:px-10">
              <div
                data-lenis-prevent
                className="pointer-events-auto max-h-full w-full max-w-md overflow-y-auto overscroll-contain border border-[#171512]/15 bg-[#f5f1e8]/92 p-4 shadow-2xl backdrop-blur-md sm:p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] tracking-[0.22em] text-[#9a472c] uppercase sm:tracking-[0.24em]">
                    05 · Commission Studio
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSnapShutter}
                      className="inline-flex items-center gap-1 border border-[#171512]/15 px-2.5 py-1 font-mono text-[9px] tracking-[0.16em] text-[#171512] uppercase transition hover:border-[#9a472c] hover:text-[#9a472c]"
                    >
                      <Camera className="h-3 w-3" />
                      <span>Snap</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => flyToProgress(0)}
                      className="inline-flex items-center gap-1 border border-[#171512]/15 px-2.5 py-1 font-mono text-[9px] tracking-[0.16em] text-[#6e675e] uppercase transition hover:text-[#171512]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Replay</span>
                    </button>
                  </div>
                </div>

                <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#171512] sm:mt-2 sm:text-3xl">
                  Book Your Venue Shoot.
                </h2>
                <p className="mt-1 text-xs text-[#6e675e]">
                  {STUDIO_CONFIG.location} ·{" "}
                  <a
                    href={`mailto:${STUDIO_CONFIG.email}`}
                    className="underline decoration-[#9a472c]/50 underline-offset-2 hover:text-[#171512]"
                  >
                    {STUDIO_CONFIG.email}
                  </a>
                </p>

                {/* Scope Package Quick Selector */}
                <div className="mt-3 space-y-1.5 sm:mt-4">
                  <p className="font-mono text-[9px] tracking-[0.2em] text-[#6e675e] uppercase">
                    Select Production Scope
                  </p>
                  <div className="grid gap-1.5">
                    {SHOOT_PACKAGES.map((pkg) => {
                      const active = shootType === pkg.name;
                      return (
                        <button
                          key={pkg.code}
                          type="button"
                          onClick={() => onShootTypeChange(pkg.name)}
                          className={`flex items-center justify-between border px-2.5 py-1.5 text-left transition sm:px-3 sm:py-2 ${
                            active
                              ? "border-[#9a472c] bg-[#171512] text-[#f5f1e8]"
                              : "border-[#171512]/12 bg-[#f5f1e8]/70 text-[#171512] hover:border-[#171512]/35"
                          }`}
                        >
                          <div>
                            <p className="text-xs font-medium">{pkg.name}</p>
                            <p
                              className={`text-[10px] ${
                                active ? "text-[#f5f1e8]/75" : "text-[#6e675e]"
                              }`}
                            >
                              {pkg.duration}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] tracking-[0.15em] uppercase">
                            {pkg.code}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {confirmedRef ? (
                  <div className="mt-4 border border-[#9a472c]/40 bg-[#ede5d6] p-4 sm:mt-5">
                    <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-[#9a472c] uppercase">
                      <Check className="h-3.5 w-3.5" />
                      <span>Brief Logged · {confirmedRef.referenceId}</span>
                    </div>
                    <p className="mt-2 font-serif text-xl text-[#171512]">
                      Thank you — shoot dates for {confirmedRef.venueName} are
                      queued for review.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedRef(null);
                        setVenueName("");
                        setCity("");
                        setEmail("");
                        setNotes("");
                      }}
                      className="mt-3 font-mono text-[10px] tracking-[0.18em] text-[#171512] underline underline-offset-4 uppercase hover:text-[#9a472c]"
                    >
                      Submit Another Brief
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitInquiry} className="mt-3 space-y-2 sm:mt-4 sm:space-y-2.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={venueName}
                        onChange={(e) => setVenueName(e.target.value)}
                        placeholder="Restaurant / Hotel *"
                        className="border border-[#171512]/15 bg-[#fbf9f4] px-3 py-2 text-base text-[#171512] placeholder:text-[#6e675e] focus:border-[#9a472c] focus:outline-none sm:text-xs"
                      />
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City / Location"
                        className="border border-[#171512]/15 bg-[#fbf9f4] px-3 py-2 text-base text-[#171512] placeholder:text-[#6e675e] focus:border-[#9a472c] focus:outline-none sm:text-xs"
                      />
                    </div>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Work Email *"
                      className="w-full border border-[#171512]/15 bg-[#fbf9f4] px-3 py-2 text-base text-[#171512] placeholder:text-[#6e675e] focus:border-[#9a472c] focus:outline-none sm:text-xs"
                    />
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Target launch dates, menu courses, or interior rooms..."
                      className="w-full border border-[#171512]/15 bg-[#fbf9f4] px-3 py-2 text-base text-[#171512] placeholder:text-[#6e675e] focus:border-[#9a472c] focus:outline-none sm:text-xs"
                    />
                    {submitError && (
                      <p className="font-mono text-[10px] text-[#9a472c]">
                        {submitError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full bg-[#171512] py-2.5 font-mono text-[10px] tracking-[0.2em] text-[#f5f1e8] uppercase transition hover:bg-[#9a472c] disabled:opacity-50"
                    >
                      {submitting
                        ? "Transmitting Brief..."
                        : `Send ${shootType.split(" ")[0]} Brief`}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* ==================== BOTTOM 5-ZONE WAYPOINT RAIL ==================== */}
          <nav
            aria-label="3D Studio waypoints"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-10 sm:pb-6"
          >
            <div className="pointer-events-auto mx-auto max-w-3xl border border-[#171512]/12 bg-[#f5f1e8]/85 px-2 py-2 shadow-lg backdrop-blur-md sm:px-5 sm:py-2.5">
              {/* Scrub Progress Line */}
              <div className="mb-1.5 h-[2px] w-full overflow-hidden bg-[#171512]/10 sm:mb-2">
                <div
                  ref={railBarRef}
                  className="h-full w-full origin-left bg-[#9a472c]"
                  style={{ transform: "scaleX(0)" }}
                />
              </div>

              <div className="flex items-center justify-between gap-1 sm:gap-2">
                {WAYPOINTS.map((wp) => {
                  const isCurrent =
                    activeZone === wp.id ||
                    (wp.id === "portal" && activeZone === "tunnel");
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => flyToProgress(wp.targetProgress)}
                      className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 font-mono text-[8px] tracking-[0.12em] uppercase transition sm:flex-row sm:gap-1.5 sm:text-[10px] sm:tracking-[0.16em] ${
                        isCurrent
                          ? "bg-[#171512] text-[#f5f1e8]"
                          : "text-[#6e675e] hover:bg-[#171512]/[0.06] hover:text-[#171512]"
                      }`}
                    >
                      <span
                        className={
                          isCurrent ? "text-[#d98463]" : "text-[#9a472c]"
                        }
                      >
                        {wp.code}
                      </span>
                      <span className="sm:hidden">
                        {wp.id === "vault" ? "Vault" : wp.label}
                      </span>
                      <span className="hidden sm:inline">{wp.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>
        </div>
      </section>
    );
  }
);

export default GameExperience;
