import AdminDashboard from "@/components/admin/AdminDashboard";

export const metadata = { title: "Admin | Clueless", robots: { index: false, follow: false } };

export default function AdminPage() {
  return (
    <main className="page max-w-5xl">
      <AdminDashboard />
    </main>
  );
}
