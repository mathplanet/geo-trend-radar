import { redirect } from "next/navigation";
import RequestBoard from "@/components/RequestBoard";
import { getSessionProfile } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import type { RequestItem } from "@/lib/types";

export default async function RequestsPage() {
  const [locale, { supabase, user, profile }] = await Promise.all([
    getLocale(),
    getSessionProfile(),
  ]);

  if (!user) redirect("/login?next=/requests");
  if (profile?.status !== "approved") redirect("/pending");

  const { data: requests } = await supabase
    .from("requests")
    .select("*")
    .order("created_at", { ascending: false });

  const displayName = profile.display_name || profile.email.split("@")[0];
  const isAdmin = profile.role === "admin";

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "requestsTitle")}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        {locale === "en"
          ? "Leave any feature requests or improvements for the dashboard. Any approved member can update the status."
          : "대시보드에 필요한 기능이나 개선사항을 자유롭게 남겨주세요. 진행 상태는 승인된 팀원 누구나 바꿀 수 있습니다."}
      </p>
      <div className="mt-8">
        <RequestBoard
          initialRequests={(requests ?? []) as RequestItem[]}
          currentUserId={user.id}
          displayName={displayName}
          isAdmin={isAdmin}
        />
      </div>
    </div>
  );
}
