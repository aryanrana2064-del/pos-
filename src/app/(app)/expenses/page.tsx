import { requireUser } from "@/lib/auth";
import ExpensesClient from "@/components/ExpensesClient";

export default async function ExpensesPage() {
  const user = await requireUser();
  return <ExpensesClient isAdmin={user.role === "admin"} />;
}
