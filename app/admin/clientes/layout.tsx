import { requireAdmin } from "@/lib/auth/guards";

// Admin-only area. The proxy already keeps collaborators out
// (lib/auth/permissions.ts); this is the second lock.
export default async function AdminOnlyLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return children;
}
