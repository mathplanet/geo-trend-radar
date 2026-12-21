import Link from "next/link";
import { requestPasswordReset } from "@/app/actions";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const [locale, params] = await Promise.all([getLocale(), searchParams]);

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "forgotPasswordTitle")}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        {t(locale, "forgotPasswordDescription")}
      </p>

      {params.sent ? (
        <p className="mt-6 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          {t(locale, "forgotPasswordSent")}
        </p>
      ) : (
        <form action={requestPasswordReset} className="mt-6 space-y-3">
          <div>
            <label className="text-sm text-neutral-600 dark:text-neutral-400">
              {t(locale, "emailLabel")}
            </label>
            <input
              type="email"
              name="email"
              required
              className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-indigo-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
          >
            {t(locale, "forgotPasswordButton")}
          </button>
        </form>
      )}

      <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">
        <Link href="/login" className="text-indigo-600 hover:underline dark:text-indigo-400">
          {t(locale, "loginTitle")}
        </Link>
      </p>
    </div>
  );
}
