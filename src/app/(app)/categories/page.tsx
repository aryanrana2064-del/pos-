import { requireUser } from "@/lib/auth";
import CategoriesClient from "@/components/CategoriesClient";

export default async function CategoriesPage() {
  const user = await requireUser();
  return <CategoriesClient isAdmin={user.role === "admin"} />;
}
