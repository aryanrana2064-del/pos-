import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/db";
import Nav from "@/components/Nav";
import TopBar from "@/components/TopBar";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const settings = getSettings();
  return (
    <div className="flex min-h-screen">
      <Nav user={{ name: user.name, role: user.role }} />
      <main className="ml-56 flex-1 px-6 py-5">
        <TopBar shopName={settings.shop_name} />
        {children}
      </main>
    </div>
  );
}
