import { requireUser } from "@/lib/auth";
import DayCloseClient from "@/components/DayCloseClient";

export default async function DayClosePage() {
  const user = await requireUser();
  return <DayCloseClient isAdmin={user.role === "admin"} />;
}
