import Link from "next/link";
import { login } from "@/app/actions";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; reset?: string }>;
}) {
  const [locale, params] = await Promise.all([getLocale(), searchParams]);
  const next = params.next || "/";

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "loginTitle")}
      </h1>

      {params.reset && (
        <p className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          {t(locale, "resetPasswordSuccess")}
        </p>
      )}

      {params.error && (
        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(locale, "authError")}
        </p>
      )}

      <form action={login} className="mt-6 space-y-3">
        <input type="hidden" name="next" value={next} />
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
            className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-indigo-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
          />
        </div>
        <button
          type="submit"
          className="w-full rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        >
          {t(locale, "loginButton")}
        </button>
      </form>

      <p className="mt-3 text-sm">
        <Link href="/forgot-password" className="text-indigo-600 hover:underline dark:text-indigo-400">
          {t(locale, "forgotPasswordLink")}
        </Link>
      </p>

      <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">
        {t(locale, "signupNoAccount")}{" "}
        <Link href="/signup" className="text-indigo-600 hover:underline dark:text-indigo-400">
          {t(locale, "signupTitle")}
        </Link>
      </p>
    </div>
  );
}
