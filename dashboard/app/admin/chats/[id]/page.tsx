import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import MarkdownContent from "@/components/MarkdownContent";
import { getSessionProfile } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import type { ChatMessage, Profile } from "@/lib/types";

export default async function AdminChatHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [locale, { supabase, user, profile }] = await Promise.all([
    getLocale(),
    getSessionProfile(),
  ]);

  if (!user) redirect("/login?next=/admin");
  if (profile?.role !== "admin" || profile.status !== "approved") redirect("/");

  const [{ data: targetProfile }, { data: history }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("chat_messages")
      .select("*")
      .eq("user_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (!targetProfile) notFound();

  const target = targetProfile as Profile;
  const messages = (history ?? []) as ChatMessage[];

  return (
    <div>
      <Link
        href="/admin"
        className="text-sm text-neutral-500 hover:underline dark:text-neutral-400"
      >
        {t(locale, "adminBackToList")}
      </Link>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "adminChatHistoryTitle")}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        {target.display_name || target.email} · {target.email}
      </p>

      <div className="mt-8 space-y-4">
        {messages.length === 0 && (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">
            {t(locale, "adminNoMessages")}
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === "user"
                ? "ml-auto max-w-[80%] rounded-lg bg-neutral-900 px-4 py-2.5 text-sm text-white dark:bg-neutral-100 dark:text-neutral-900"
                : "max-w-[80%] rounded-lg border border-neutral-200 bg-white px-4 py-2.5 text-sm text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
            }
          >
            {m.role === "assistant" ? (
              <MarkdownContent text={m.content} />
            ) : (
              <p className="whitespace-pre-wrap">{m.content}</p>
            )}
            {m.sources && m.sources.length > 0 && (
              <div className="mt-2.5 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
                <p className="text-[11px] font-semibold text-neutral-400 dark:text-neutral-500">
                  {t(locale, "chatbotSourcesHeading")}
                </p>
                <ul className="mt-1 space-y-1">
                  {m.sources.map((s) => (
                    <li key={s.id}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {s.title}
                      </a>
                      {s.source && (
                        <span className="ml-1 text-xs text-neutral-400 dark:text-neutral-500">
                          · {s.source}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-1.5 text-[10px] text-neutral-400 dark:text-neutral-500">
              {new Date(m.created_at).toLocaleString(locale === "en" ? "en-US" : "ko-KR")}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
