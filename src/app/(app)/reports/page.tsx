import { requireUser } from "@/lib/auth";
import ReportsClient from "@/components/ReportsClient";

export default async function ReportsPage() {
  const user = await requireUser();
  return <ReportsClient isAdmin={user.role === "admin"} />;
}
