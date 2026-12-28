import { requireAdmin } from "@/lib/auth";
import UsersClient from "@/components/UsersClient";

export default async function UsersPage() {
  await requireAdmin();
  return <UsersClient />;
}
