import { redirect } from "next/navigation";
import { changeOwnPassword } from "@/app/actions";
import FavoritesList from "@/components/FavoritesList";
import { getSessionProfile } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import type { Item } from "@/lib/types";

export default async function MyPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [locale, { supabase, user, profile }, params] = await Promise.all([
    getLocale(),
    getSessionProfile(),
    searchParams,
  ]);

  if (!user) redirect("/login?next=/mypage");
  if (profile?.status !== "approved") redirect("/pending");

  const { data } = await supabase
    .from("favorites")
    .select("created_at, items(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const items = ((data ?? []) as unknown as { items: Item | null }[])
    .map((row) => row.items)
    .filter((item): item is Item => item !== null);

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "mypageTitle")}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        {t(locale, "mypageDescription")}
      </p>
      <div className="mt-8">
        <FavoritesList items={items} locale={locale} />
      </div>

      <section className="mt-10 max-w-sm border-t border-neutral-200 pt-6 dark:border-neutral-800">
        <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          {t(locale, "changePasswordHeading")}
        </h2>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          {t(locale, "changePasswordDescription")}
        </p>

        {params.error && (
          <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {t(locale, "authError")}
          </p>
        )}

        <form action={changeOwnPassword} className="mt-3 space-y-3">
          <div>
            <label className="text-sm text-neutral-600 dark:text-neutral-400">
              {t(locale, "newPasswordLabel")}
            </label>
            <input
              type="password"
              name="password"
              required
              minLength={6}
              className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-indigo-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
          >
            {t(locale, "changePasswordButton")}
          </button>
        </form>
      </section>
    </div>
  );
}
