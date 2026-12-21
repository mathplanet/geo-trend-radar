"use client";

import { useState } from "react";
import MarkdownContent from "@/components/MarkdownContent";
import { supabase } from "@/lib/supabase";
import { t, type Locale } from "@/lib/i18n";
import type { ChatMessage, ChatSource } from "@/lib/types";

type Turn = {
  role: "user" | "assistant";
  text: string;
  sources?: ChatSource[];
};

function toTurns(history: ChatMessage[]): Turn[] {
  return history.map((m) => ({ role: m.role, text: m.content, sources: m.sources ?? undefined }));
}

export default function ChatbotPanel({
  locale,
  initialHistory,
}: {
  locale: Locale;
  initialHistory: ChatMessage[];
}) {
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>(() => toTurns(initialHistory));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function handleReset() {
    if (!window.confirm(t(locale, "chatbotResetConfirm"))) return;
    await supabase.rpc("reset_my_chat_history");
    setTurns([]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || loading) return;

    setTurns((prev) => [...prev, { role: "user", text: message }]);
    setInput("");
    setLoading(true);
    setError(false);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!res.ok) throw new Error("request failed");
      const data = (await res.json()) as { answer: string; sources: ChatSource[] };
      setTurns((prev) => [...prev, { role: "assistant", text: data.answer, sources: data.sources }]);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {turns.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs text-neutral-400 hover:text-neutral-600 hover:underline dark:text-neutral-500 dark:hover:text-neutral-300"
          >
            {t(locale, "chatbotResetButton")}
          </button>
        </div>
      )}
      <div className="space-y-4">
        {turns.map((turn, i) => (
          <div
            key={i}
            className={
              turn.role === "user"
                ? "ml-auto max-w-[80%] rounded-lg bg-neutral-900 px-4 py-2.5 text-sm text-white dark:bg-neutral-100 dark:text-neutral-900"
                : "max-w-[80%] rounded-lg border border-neutral-200 bg-white px-4 py-2.5 text-sm text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
            }
          >
            {turn.role === "assistant" ? (
              <MarkdownContent text={turn.text} />
            ) : (
              <p className="whitespace-pre-wrap">{turn.text}</p>
            )}
            {turn.sources && turn.sources.length > 0 && (
              <div className="mt-2.5 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
                <p className="text-[11px] font-semibold text-neutral-400 dark:text-neutral-500">
                  {t(locale, "chatbotSourcesHeading")}
                </p>
                <ul className="mt-1 space-y-1">
                  {turn.sources.map((s) => (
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
          </div>
        ))}
        {loading && (
          <p className="text-sm text-neutral-400 dark:text-neutral-500">
            {t(locale, "chatbotThinking")}
          </p>
        )}
        {error && (
          <p className="text-sm text-red-500">{t(locale, "chatbotError")}</p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t(locale, "chatbotPlaceholder")}
          className="flex-1 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-indigo-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
        >
          {t(locale, "chatbotSend")}
        </button>
      </form>
    </div>
  );
}
