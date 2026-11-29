// Closes the slides panel, or goes back from the slides page on a phone.

import Link from "next/link";

const className = "btn btn-secondary shrink-0 px-3 py-1.5";

/** One button that does the right thing for either layout. */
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
