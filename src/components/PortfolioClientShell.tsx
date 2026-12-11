"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ArrowUpRight, Check, X } from "lucide-react";
import type { HospitalityProject } from "@/data/portfolio";
import SmoothScrollProvider from "./SmoothScrollProvider";
import SoundProvider from "./SoundContext";
import StudioPreloader from "./StudioPreloader";
import OpticalCursor from "./OpticalCursor";
import GameExperience, { type GameExperienceHandle } from "./GameExperience";

function mapCategoryToPackage(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("architecture")) return "Hotel & Venue Launch Residency";
  if (lower.includes("film") || lower.includes("motion")) {
    return "Service & Motion Reels";
  }
  return "Culinary Stills & Menu Archive";
}

function PortfolioContent() {
  const [shootType, setShootType] = useState<string>(
    "Culinary Stills & Menu Archive"
  );
  const [modalProject, setModalProject] = useState<HospitalityProject | null>(
    null
  );
  const modalPanelRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GameExperienceHandle>(null);

  useEffect(() => {
    if (!modalProject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalProject(null);
    };
    window.addEventListener("keydown", onKeyDown);

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (!prefersReduced && modalPanelRef.current) {
      gsap.fromTo(
        modalPanelRef.current,
        { opacity: 0, y: 24, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: "power3.out" }
      );
    }

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalProject]);

  return (
    <div className="min-h-screen bg-[#ede8de] text-[#171512] supports-[min-height:100dvh]:min-h-[100dvh]">
      <StudioPreloader />
      <OpticalCursor />
      <main>
        <GameExperience
          ref={gameRef}
          shootType={shootType}
          onShootTypeChange={setShootType}
          onInspectProject={setModalProject}
        />
      </main>

      {/* Shared Print Monograph Case Study Lightbox Modal */}
      {modalProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-project-title"
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171512]/75 p-4 backdrop-blur-sm sm:p-8"
          onClick={() => setModalProject(null)}
        >
          <div
            ref={modalPanelRef}
            className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto overscroll-contain border border-[#171512]/15 bg-[#f5f1e8] text-[#171512] shadow-2xl supports-[max-height:90dvh]:max-h-[90dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModalProject(null)}
              aria-label="Close monograph"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center bg-[#f5f1e8]/90 text-[#171512] transition hover:bg-[#171512] hover:text-[#f5f1e8] sm:right-4 sm:top-4 sm:h-10 sm:w-10"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="relative aspect-[16/9] w-full bg-[#eae3d5]">
              <Image
                src={modalProject.image}
                alt={`${modalProject.venue} — ${modalProject.title}`}
                fill
                sizes="(max-width: 1024px) 100vw, 896px"
                className="object-cover"
              />
            </div>

            <div className="p-5 sm:p-10">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] tracking-[0.18em] text-[#6e675e] uppercase sm:gap-3 sm:text-[11px] sm:tracking-[0.2em]">
                <span className="text-[#9a472c]">{modalProject.index}</span>
                <span>·</span>
                <span className="text-[#171512]">{modalProject.venue}</span>
                <span>·</span>
                <span>{modalProject.location}</span>
                <span>·</span>
                <span>{modalProject.lensSpec}</span>
              </div>

              <h3
                id="modal-project-title"
                className="mt-3 font-serif text-3xl font-normal text-[#171512] sm:text-5xl"
              >
                {modalProject.title}
              </h3>

              <p className="mt-4 text-base leading-relaxed text-[#4f4942]">
                {modalProject.summary}
              </p>

              <div className="mt-8 grid gap-8 border-y border-[#171512]/12 py-6 sm:grid-cols-2">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.22em] text-[#6e675e] uppercase">
                    Delivered Assets
                  </p>
                  <ul className="mt-3 space-y-2">
                    {modalProject.deliverables.map((item) => (
                      <li
                        key={item}
                        className="flex items-center gap-2.5 text-sm text-[#171512]"
                      >
                        <Check className="h-3.5 w-3.5 text-[#9a472c]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col justify-between border-l border-[#171512]/12 pl-0 sm:pl-6">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.22em] text-[#6e675e] uppercase">
                      Production Note
                    </p>
                    <p className="mt-2 font-serif text-xl italic text-[#171512]">
                      {modalProject.productionNotes}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const mappedPkg = mapCategoryToPackage(modalProject.category);
                      setModalProject(null);
                      setShootType(mappedPkg);
                      gameRef.current?.flyToProgress(0.98);
                    }}
                    className="mt-6 inline-flex items-center justify-center gap-2 bg-[#171512] px-6 py-3 font-mono text-[11px] font-medium tracking-[0.18em] text-[#f5f1e8] uppercase transition hover:bg-[#9a472c]"
                  >
                    <span>Commission Similar Work</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PortfolioClientShell() {
  return (
    <SmoothScrollProvider>
      <SoundProvider>
        <PortfolioContent />
      </SoundProvider>
    </SmoothScrollProvider>
  );
}
