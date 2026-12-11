"use client";

import { forwardRef } from "react";

interface ShutterIrisOverlayProps {
  bladeRefs: React.MutableRefObject<(SVGGElement | null)[]>;
}

/**
 * 8-blade mechanical aperture / shutter diaphragm overlay.
 * Precision charcoal-steel blades snap inward and open during the shutter click window.
 */
const ShutterIrisOverlay = forwardRef<HTMLDivElement, ShutterIrisOverlayProps>(
  function ShutterIrisOverlay({ bladeRefs }, ref) {
    const blades = Array.from({ length: 8 }, (_, index) => index * 45);

    return (
      <div
        ref={ref}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center opacity-0"
      >
        <svg
          viewBox="-100 -100 200 200"
          className="h-[155vmax] w-[155vmax]"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id="bladeGradLight" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#26231f" />
              <stop offset="65%" stopColor="#171512" />
              <stop offset="100%" stopColor="#0f0e0c" />
            </linearGradient>
          </defs>
          {blades.map((deg, idx) => (
            <g key={deg} transform={`rotate(${deg})`}>
              <g
                ref={(el) => {
                  bladeRefs.current[idx] = el;
                }}
                transform="translate(98, -98)"
              >
                <path
                  d="M -18,-98 L 130,-98 L 130,36 L 6,10 Z"
                  fill="url(#bladeGradLight)"
                  stroke="rgba(245, 241, 232, 0.22)"
                  strokeWidth="0.6"
                />
              </g>
            </g>
          ))}
        </svg>
      </div>
    );
  }
);

export default ShutterIrisOverlay;
