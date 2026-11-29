"use client";

// Publishes the site header's real height as --site-header on <html>, so full-height screens
// (teaching, Ask AI) fit beneath it even when large text makes the header taller than usual.

import { useEffect, useRef } from "react";

/** Renders nothing visible; watches its header and keeps --site-header up to date. */
export default function HeaderHeight() {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const header = marker.current?.closest("header");
    if (!header) return;
    const update = () => document.documentElement.style.setProperty("--site-header", `${header.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  return <span ref={marker} hidden />;
}
