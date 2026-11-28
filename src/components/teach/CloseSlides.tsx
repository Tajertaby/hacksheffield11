import Link from "next/link";

const className = "shrink-0 rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700";

export default function CloseSlides({ lectureId, onClose }: { lectureId: string; onClose?: () => void }) {
  if (onClose) {
    return (
      <button type="button" onClick={onClose} className={className}>
        Close slides
      </button>
    );
  }

  return (
    <Link href={`/teach/${encodeURIComponent(lectureId)}`} className={className}>
      Close slides
    </Link>
  );
}
