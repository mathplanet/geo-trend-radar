import { pick, t, type Locale } from "@/lib/i18n";
import { groupItemsByCategory } from "@/lib/queries";
import type { Digest, Item } from "@/lib/types";
import NewsTabs from "./NewsTabs";

export default function NewsView({
  digest,
  items,
  locale,
}: {
  digest: Digest;
  items: Item[];
  locale: Locale;
}) {
  const groups = groupItemsByCategory(items, digest);
  const theme = pick(locale, digest.theme, digest.theme_en);
  const hasStories = Object.keys(digest.cluster_stories ?? {}).length > 0;

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
          {digest.week} {t(locale, "newsTitle")}
        </h1>
        {theme && (
          <p className="mt-3 text-lg leading-snug font-medium text-neutral-700 italic dark:text-neutral-300">
            {theme}
          </p>
        )}
        {!hasStories && (
          <p className="mt-3 text-sm text-neutral-400 dark:text-neutral-500">
            {t(locale, "newsNoStoriesYet")}
          </p>
        )}
      </section>

      {groups.length > 0 ? (
        <NewsTabs groups={groups} clusterStories={digest.cluster_stories} locale={locale} />
      ) : (
        <p className="text-neutral-500 dark:text-neutral-400">{t(locale, "noItemsThisWeek")}</p>
      )}
    </div>
  );
}
