import Link from "next/link";

export default function HomeButton() {
  return (
    <Link
      href="/"
      aria-label="Home"
      title="Home"
      className="inline-flex h-10 w-fit shrink-0 items-center justify-center gap-2 rounded-lg border border-white bg-white px-3 text-sm font-medium text-black hover:bg-zinc-100"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z" />
      </svg>
      <span>Home</span>
    </Link>
  );
}
