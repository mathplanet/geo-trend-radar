import { logout } from "@/app/actions";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";

export default async function PendingPage() {
  const locale = await getLocale();

  return (
    <div className="mx-auto max-w-sm text-center">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
        {t(locale, "pendingTitle")}
      </h1>
      <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
        {t(locale, "pendingDescription")}
      </p>
      <form action={logout} className="mt-6">
        <button
          type="submit"
          className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
        >
          {t(locale, "logout")}
        </button>
      </form>
    </div>
  );
}
