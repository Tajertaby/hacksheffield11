"use client";

// A short confetti burst for catching one of Clueless's planted mistakes, the moment the whole app
// is built around. Pure DOM with the Web Animations API, so there's no library or canvas, and it's
// skipped for people who prefer reduced motion.

import { useEffect, useRef } from "react";

const COLOURS = ["#2f6b45", "#e0a43a", "#c2502e", "#4f86c6", "#8b5cf6", "#f2c94c"];
const PIECES = 70;

/** Fires once each time `burst` changes (pass a counter). Nothing renders between bursts. */
export default function Confetti({ burst }: { burst: number }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = box.current;
    if (!burst || !root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pieces: HTMLElement[] = [];
    for (let i = 0; i < PIECES; i++) {
      const el = document.createElement("span");
      const size = 6 + Math.random() * 6;
      Object.assign(el.style, {
        position: "absolute",
        left: "50%",
        top: "45%",
        width: `${size}px`,
        height: `${size * (0.4 + Math.random() * 0.8)}px`,
        background: COLOURS[i % COLOURS.length],
        borderRadius: Math.random() < 0.3 ? "50%" : "2px",
      });
      root.appendChild(el);
      pieces.push(el);
      // Burst outwards and upwards, then fall with a spin.
      const angle = Math.random() * Math.PI * 2;
      const power = 160 + Math.random() * 260;
      const dx = Math.cos(angle) * power;
      const dy = Math.sin(angle) * power * 0.7 - 160;
      el.animate(
        [
          { transform: "translate(-50%, -50%) rotate(0deg)", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) rotate(${360 * Math.random()}deg)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${dx * 1.2}px, ${dy + 420}px) rotate(${720 * Math.random()}deg)`, opacity: 0 },
        ],
        { duration: 1600 + Math.random() * 700, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)", fill: "forwards" },
      );
    }
    const cleanup = setTimeout(() => pieces.forEach((p) => p.remove()), 2600);
    return () => {
      clearTimeout(cleanup);
      pieces.forEach((p) => p.remove());
    };
  }, [burst]);

  return <div ref={box} aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden" />;
}
