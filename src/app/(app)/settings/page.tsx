import { requireAdmin } from "@/lib/auth";
import SettingsClient from "@/components/SettingsClient";

export default async function SettingsPage() {
  await requireAdmin();
  return <SettingsClient />;
}
