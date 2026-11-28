import UploadForm from "@/components/upload/UploadForm";

export const metadata = { title: "Upload a lecture · Clueless" };

export default function UploadPage() {
  return (
    <main className="page max-w-2xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Upload a lecture</h1>
      <p className="mt-2 mb-8 text-zinc-600 dark:text-zinc-400">
        Build your study pack from lecture slides, a recording, or both. Upload up to 19 MB in total.
      </p>
      <div className="card p-6">
        <UploadForm />
      </div>
    </main>
  );
}
