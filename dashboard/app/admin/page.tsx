import { redirect } from "next/navigation";
import AdminApprovalList from "@/components/AdminApprovalList";
import { getSessionProfile } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import type { Profile } from "@/lib/types";

export default async function AdminPage() {
  const [locale, { supabase, user, profile }] = await Promise.all([
    getLocale(),
    getSessionProfile(),
  ]);

  if (!user) redirect("/login?next=/admin");
  if (profile?.role !== "admin" || profile.status !== "approved") redirect("/");

  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "adminTitle")}
      </h1>
      <div className="mt-8">
        <AdminApprovalList initialProfiles={(profiles ?? []) as Profile[]} locale={locale} />
      </div>
    </div>
  );
}
