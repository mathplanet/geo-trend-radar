import { notFound } from "next/navigation";
import NewsView from "@/components/NewsView";
import WeekPicker from "@/components/WeekPicker";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import { getAllDigestWeeks, getDigestByWeek, getItemsForWeek } from "@/lib/queries";

export default async function NewsWeekPage({
  params,
}: {
  params: Promise<{ week: string }>;
}) {
  const { week } = await params;
  const [digest, weeks, locale] = await Promise.all([
    getDigestByWeek(week),
    getAllDigestWeeks(),
    getLocale(),
  ]);

  if (!digest) {
    notFound();
  }

  const items = await getItemsForWeek(digest.week);

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          {t(locale, "newsDescription")}
        </p>
        <WeekPicker weeks={weeks} currentWeek={digest.week} basePath="/news" />
      </div>
      <div className="mt-8">
        <NewsView digest={digest} items={items} locale={locale} />
      </div>
    </div>
  );
}
