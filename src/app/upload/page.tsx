import UploadForm from "@/components/upload/UploadForm";

export const metadata = { title: "Upload a lecture · Clueless" };

export default function UploadPage() {
  return (
    <main className="page grid items-start gap-6 lg:grid-cols-[1fr_1.65fr] lg:gap-12">
      <header className="border-l-4 border-violet-300 pl-5">
        <h1 className="text-3xl font-extrabold tracking-tight">Upload a lecture</h1>
        <p className="mt-3 text-zinc-600 dark:text-zinc-400">
          Build your study pack from lecture slides, a recording, or both. Upload up to 19 MB in total.
        </p>
      </header>
      <div className="min-w-0 rounded-2xl border border-rule bg-white p-4 shadow-sm sm:p-7">
        <UploadForm />
      </div>
    </main>
  );
}
