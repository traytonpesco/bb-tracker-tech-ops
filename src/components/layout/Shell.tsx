import React from "react";

import { cn } from "@/lib/utils";

interface ShellProps {
  isDark: boolean;
  children: React.ReactNode;
}

// App shell mirroring bright.blue/cloud: DM Sans, light slate canvas, and in
// dark mode the signature radial mesh glow. Content clears the floating
// sidebar rail via left padding on desktop.
export function Shell({ isDark, children }: ShellProps) {
  return (
    <div style={{ fontFamily: '"DM Sans", sans-serif' }}>
      <div
        className={cn(
          "relative min-h-screen transition-colors",
          isDark ? "bg-slate-950 text-slate-50" : "bg-slate-100/70 text-slate-950"
        )}
      >
        {isDark ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none fixed left-0 top-0 z-0 h-[281.25vw] w-[281.25vw] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl connect-mesh-a"
              style={{
                background:
                  "radial-gradient(circle, rgba(24,62,246,0.24) 0%, rgba(24,62,246,0.16) 18%, rgba(24,62,246,0.09) 34%, rgba(24,62,246,0.04) 50%, rgba(24,62,246,0.015) 62%, rgba(24,62,246,0) 76%)",
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none fixed left-0 top-0 z-0 h-[118.125vw] w-[118.125vw] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl connect-mesh-b"
              style={{
                background:
                  "radial-gradient(circle, rgba(255,255,255,0.07) 0%, rgba(24,62,246,0.055) 28%, rgba(24,62,246,0.02) 48%, rgba(24,62,246,0) 74%)",
              }}
            />
          </>
        ) : null}
        <style>{`
          .hide-scrollbar::-webkit-scrollbar { display: none; }
          .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        `}</style>
        <div className="relative">{children}</div>
      </div>
    </div>
  );
}
