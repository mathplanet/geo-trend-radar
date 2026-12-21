"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminResetPassword } from "@/app/actions";
import { supabase } from "@/lib/supabase";
import { t, type Locale } from "@/lib/i18n";
import type { Profile, ProfileStatus } from "@/lib/types";

const STATUS_BADGE: Record<ProfileStatus, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  rejected: "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400",
};

export default function AdminApprovalList({
  initialProfiles,
  locale,
}: {
  initialProfiles: Profile[];
  locale: Locale;
}) {
  const router = useRouter();
  const [profiles, setProfiles] = useState(initialProfiles);
  const [resetResults, setResetResults] = useState<Record<string, { password?: string; error?: string }>>({});
  const [resetting, setResetting] = useState<Record<string, boolean>>({});

  async function setStatus(id: string, status: ProfileStatus) {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    await supabase.from("profiles").update({ status }).eq("id", id);
    router.refresh();
  }

  async function resetPassword(id: string) {
    if (!window.confirm(t(locale, "adminResetPasswordConfirm"))) return;
    setResetting((prev) => ({ ...prev, [id]: true }));
    try {
      const result = await adminResetPassword(id);
      setResetResults((prev) => ({
        ...prev,
        [id]: "error" in result ? { error: result.error } : { password: result.password },
      }));
    } catch {
      setResetResults((prev) => ({ ...prev, [id]: { error: t(locale, "authError") } }));
    } finally {
      setResetting((prev) => ({ ...prev, [id]: false }));
    }
  }

  const pending = profiles.filter((p) => p.status === "pending");
  const others = profiles.filter((p) => p.status !== "pending");

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          {t(locale, "adminPendingHeading")}
          <span className="ml-2 font-normal text-neutral-400 dark:text-neutral-500">
            {pending.length}건
          </span>
        </h2>
        <div className="mt-3 space-y-2">
          {pending.length === 0 && (
            <p className="text-sm text-neutral-400 dark:text-neutral-500">
              {t(locale, "adminNoPending")}
            </p>
          )}
          {pending.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900"
            >
              <div>
                <p className="font-medium text-neutral-900 dark:text-neutral-100">
                  {p.display_name || p.email}
                </p>
                <p className="text-xs text-neutral-400 dark:text-neutral-500">{p.email}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={`/admin/chats/${p.id}`}
                  className="text-xs text-white hover:underline dark:text-neutral-900"
                >
                  {t(locale, "adminChatHistoryLink")}
                </Link>
                <button
                  type="button"
                  onClick={() => setStatus(p.id, "approved")}
                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  {t(locale, "approveButton")}
                </button>
                <button
                  type="button"
                  onClick={() => setStatus(p.id, "rejected")}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  {t(locale, "rejectButton")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          전체 계정
        </h2>
        <div className="mt-3 space-y-2">
          {others.map((p) => (
            <div
              key={p.id}
              className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm dark:border-neutral-800 dark:bg-neutral-900"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-neutral-900 dark:text-neutral-100">
                    {p.display_name || p.email}
                    {p.role === "admin" && (
                      <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        admin
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-neutral-400 dark:text-neutral-500">{p.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Link
                    href={`/admin/chats/${p.id}`}
                    className="text-xs text-white hover:underline dark:text-neutral-900"
                  >
                    {t(locale, "adminChatHistoryLink")}
                  </Link>
                  <button
                    type="button"
                    onClick={() => resetPassword(p.id)}
                    disabled={resetting[p.id]}
                    className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    {t(locale, "adminResetPasswordButton")}
                  </button>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[p.status]}`}
                  >
                    {p.status}
                  </span>
                </div>
              </div>

              {resetResults[p.id]?.password && (
                <div className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  <p>{t(locale, "adminResetPasswordHint")}</p>
                  <p className="mt-1 font-mono text-sm font-semibold tracking-wider">
                    {resetResults[p.id].password}
                  </p>
                </div>
              )}
              {resetResults[p.id]?.error && (
                <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                  {resetResults[p.id].error}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
