import Link from "next/link";
import { logout } from "@/app/actions";
import { getSessionProfile } from "@/lib/auth";
import { t, type Locale } from "@/lib/i18n";

export default async function AccountStatus({ locale }: { locale: Locale }) {
  const { user, profile } = await getSessionProfile();

  if (!user) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Link
          href="/login"
          className="text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200"
        >
          {t(locale, "accountLoginLink")}
        </Link>
        <Link
          href="/signup"
          className="text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200"
        >
          {t(locale, "accountSignupLink")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      {profile?.role === "admin" && (
        <Link
          href="/admin"
          className="text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {t(locale, "adminLink")}
        </Link>
      )}
      <span className="text-neutral-500 dark:text-neutral-400">
        {profile?.display_name || user.email}
      </span>
      <form action={logout}>
        <button
          type="submit"
          className="text-neutral-400 hover:text-neutral-600 hover:underline dark:text-neutral-500 dark:hover:text-neutral-300"
        >
          {t(locale, "logout")}
        </button>
      </form>
    </div>
  );
}
