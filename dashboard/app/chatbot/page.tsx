import { redirect } from "next/navigation";
import ChatbotPanel from "@/components/ChatbotPanel";
import { getSessionProfile } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import type { ChatMessage } from "@/lib/types";

export default async function ChatbotPage() {
  const [locale, { supabase, user, profile }] = await Promise.all([getLocale(), getSessionProfile()]);

  if (!user) redirect("/login?next=/chatbot");
  if (profile?.status !== "approved") redirect("/pending");

  let historyQuery = supabase
    .from("chat_messages")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (profile.chat_cleared_at) historyQuery = historyQuery.gt("created_at", profile.chat_cleared_at);
  const { data: history } = await historyQuery;

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "chatbotTitle")}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        {t(locale, "chatbotDescription")}
      </p>
      <div className="mt-8">
        <ChatbotPanel locale={locale} initialHistory={(history ?? []) as ChatMessage[]} />
      </div>
    </div>
  );
}
