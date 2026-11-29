// The speaker icon used for voice on/off and replay buttons.

/** Shows sound waves when voice is on and a cross when it's off. */
export default function SpeakerIcon({
  voiceOn = true,
  className = "h-5 w-5 text-ink",
}: {
  voiceOn?: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path
        fill="currentColor"
        stroke="none"
        d="M3.5 9.5c0-.55.45-1 1-1H7l4.6-3.4c.66-.48 1.6-.01 1.6.8v12.2c0 .81-.94 1.28-1.6.8L7 15.5H4.5a1 1 0 0 1-1-1v-5Z"
      />
      {voiceOn ? (
        <>
          <path d="M16 9a5 5 0 0 1 0 6" />
          <path d="M18.5 6.5a9 9 0 0 1 0 11" />
        </>
      ) : (
        <path d="m16 9 5 6m0-6-5 6" />
      )}
    </svg>
  );
}
