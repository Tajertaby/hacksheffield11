// Upload slides or a recording to build a new study pack.

/** Entry point for creating a personal study pack from lecture material. */
import Image from "next/image";
import UploadForm from "@/components/upload/UploadForm";

/** Name the upload workspace in the browser tab. */
/** Browser tab title. */
export const metadata = { title: "Upload a lecture · Clueless" };

/** Keep the upload instructions and form together across screen sizes. */
/** Intro text and the upload form. */
export default function UploadPage() {
  return (
    <main className="page max-w-4xl text-ink 2xl:max-w-4xl">
      <header className="mb-6 flex items-center justify-between gap-4 sm:mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Upload a lecture</h1>
          <p className="mt-2 max-w-prose text-zinc-600">Turn your slides, a recording, or both into a study pack.</p>
        </div>
        <Image
          src="/notebook-purple.png"
          width={80}
          height={80}
          alt=""
          className="size-14 shrink-0 object-contain sm:size-20"
        />
      </header>
      <UploadForm />
    </main>
  );
}
