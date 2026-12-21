import Link from "next/link";
import { signup } from "@/app/actions";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [locale, params] = await Promise.all([getLocale(), searchParams]);

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "signupTitle")}
      </h1>

      {params.error && (
        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(locale, "authError")}
        </p>
      )}

      <form action={signup} className="mt-6 space-y-3">
        <div>
          <label className="text-sm text-neutral-600 dark:text-neutral-400">
            {t(locale, "displayNameLabel")}
          </label>
          <input
            type="text"
            name="display_name"
            className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-indigo-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
          />
        </div>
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
        <div>
          <label className="text-sm text-neutral-600 dark:text-neutral-400">
            {t(locale, "passwordLabel")}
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
          className="w-full rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        >
          {t(locale, "signupButton")}
        </button>
      </form>

      <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">
        {t(locale, "loginHaveAccount")}{" "}
        <Link href="/login" className="text-indigo-600 hover:underline dark:text-indigo-400">
          {t(locale, "loginTitle")}
        </Link>
      </p>
    </div>
  );
}
