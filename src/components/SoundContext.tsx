"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface SoundContextValue {
  soundEnabled: boolean;
  setSoundEnabled: (v: boolean | ((prev: boolean) => boolean)) => void;
}

const SoundContext = createContext<SoundContextValue>({
  soundEnabled: false,
  setSoundEnabled: () => {},
});

export function useSound() {
  return useContext(SoundContext);
}

export default function SoundProvider({ children }: { children: ReactNode }) {
  const [soundEnabled, setSoundEnabled] = useState(false);

  return (
    <SoundContext.Provider value={{ soundEnabled, setSoundEnabled }}>
      {children}
    </SoundContext.Provider>
  );
}
