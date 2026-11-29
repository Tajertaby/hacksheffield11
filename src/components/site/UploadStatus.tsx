"use client";

// A header pill for an upload running in the background, so students can browse while a study pack
// builds.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isUploading, useUpload } from "@/lib/client/upload-store";

/** A small header pill for an upload running in the background, shown everywhere but /upload. */
export default function UploadStatus() {
  const upload = useUpload();
  const onUploadPage = usePathname().startsWith("/upload");
  if (onUploadPage || upload.phase === "idle") return null;
  const busy = isUploading(upload);
  const text = busy
    ? upload.phase === "uploading"
      ? `Uploading ${Math.round(upload.progress * 100)}%`
      : "Building study pack"
    : upload.phase === "done"
      ? "Study pack ready"
      : "Upload failed";
  return (
    <Link
      href="/upload"
      role="status"
      aria-live="polite"
      className={`flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-semibold whitespace-nowrap ${
        upload.phase === "error"
          ? "border-pen/40 text-pen"
          : upload.phase === "done"
            ? "border-tick/40 text-tick"
            : "border-rule text-ink"
      }`}
      title={upload.title ? `${text}: ${upload.title}` : text}
    >
      {busy ? (
        <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-ink" />
      ) : (
        <span aria-hidden>{upload.phase === "done" ? "✓" : "!"}</span>
      )}
      <span className="hidden sm:inline">{text}</span>
      <span className="sr-only sm:hidden">{text}</span>
    </Link>
  );
}
