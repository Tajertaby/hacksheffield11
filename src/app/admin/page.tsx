// Admin page shell: hidden from search engines; the dashboard does the admin check and loading.
import AdminDashboard from "@/components/admin/AdminDashboard";

export const metadata = { title: "Admin | Clueless", robots: { index: false, follow: false } };

/** The /admin route; non-admins get a "not available" message from the dashboard. */
export default function AdminPage() {
  return (
    <main className="page max-w-5xl">
      <AdminDashboard />
    </main>
  );
}
