import { requireUser } from "@/lib/auth";
import InventoryClient from "@/components/InventoryClient";

export default async function InventoryPage() {
  const user = await requireUser();
  return <InventoryClient isAdmin={user.role === "admin"} />;
}
