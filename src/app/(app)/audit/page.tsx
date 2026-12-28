import { requireUser } from "@/lib/auth";
import AuditClient from "@/components/AuditClient";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const user = await requireUser();
  if (user.role !== "admin") {
    return <div className="rounded-xl bg-white p-8 text-center text-neutral-500 shadow-sm">Admin only</div>;
  }
  return <AuditClient />;
}
