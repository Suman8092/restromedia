"use client";

import { Component, Suspense, type MutableRefObject, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import type { HospitalityProject } from "@/data/portfolio";
import GameWorld3D, { type GameScrollState } from "./GameWorld3D";

interface CanvasErrorBoundaryProps {
  children: ReactNode;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  state: CanvasErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CanvasErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("3D Scene error:", error);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

interface GameCanvasSceneProps {
  gameStateRef: MutableRefObject<GameScrollState>;
  freeCam: boolean;
  onSelectProject: (project: HospitalityProject) => void;
  onHoverProject: (project: HospitalityProject | null) => void;
}

export default function GameCanvasScene({
  gameStateRef,
  freeCam,
  onSelectProject,
  onHoverProject,
}: GameCanvasSceneProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.18, 3.85], fov: 33, near: 0.1, far: 90 }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        alpha: true,
      }}
      className="h-full w-full"
    >
      <color attach="background" args={["#ede8de"]} />
      <CanvasErrorBoundary>
        <Suspense fallback={null}>
          <GameWorld3D
            gameStateRef={gameStateRef}
            freeCam={freeCam}
            onSelectProject={onSelectProject}
            onHoverProject={onHoverProject}
          />
        </Suspense>
      </CanvasErrorBoundary>
    </Canvas>
  );
}
