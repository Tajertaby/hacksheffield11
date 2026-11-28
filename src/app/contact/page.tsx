import { Suspense } from "react";
import ContactForm from "@/components/contact/ContactForm";

export const metadata = { title: "Contact us | Clueless" };

export default function ContactPage() {
  return (
    <main className="page max-w-2xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Contact us</h1>
      <p className="mt-2 mb-8 max-w-[60ch] text-zinc-600">
        Something broken, confusing or wrong? Tell us what happened and we&apos;ll look into it. The more detail you
        give (what you clicked, what you expected, what you saw), the faster we can fix it.
      </p>
      <Suspense fallback={<p className="text-zinc-500">Loading form…</p>}>
        <ContactForm />
      </Suspense>
    </main>
  );
}
