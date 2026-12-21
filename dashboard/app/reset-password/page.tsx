import Link from "next/link";
import { updatePassword } from "@/app/actions";
import { getSessionProfile } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [locale, params, { user }] = await Promise.all([
    getLocale(),
    searchParams,
    getSessionProfile(),
  ]);

  // /reset-password/confirm이 재설정 메일 링크의 token_hash를 검증해 복구 세션을
  // 만들어준 다음에만 이 페이지에 의미가 있다. 세션이 없으면 링크를 안 거치고
  // 바로 들어왔거나(만료/재사용 등) 잘못된 경우라 새로 요청하라고 안내한다.
  if (!user) {
    return (
      <div className="mx-auto max-w-sm">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
          {t(locale, "resetPasswordTitle")}
        </h1>
        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(locale, "resetPasswordInvalidLink")}
        </p>
        <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">
          <Link href="/forgot-password" className="text-indigo-600 hover:underline dark:text-indigo-400">
            {t(locale, "forgotPasswordTitle")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "resetPasswordTitle")}
      </h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
        {t(locale, "resetPasswordDescription")}
      </p>

      {params.error && (
        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(locale, "authError")}
        </p>
      )}

      <form action={updatePassword} className="mt-6 space-y-3">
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
          className="w-full rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        >
          {t(locale, "resetPasswordButton")}
        </button>
      </form>
    </div>
  );
}
