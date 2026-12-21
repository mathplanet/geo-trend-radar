import { notFound } from "next/navigation";
import NewsletterView from "@/components/NewsletterView";
import WeekPicker from "@/components/WeekPicker";
import { t } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n-server";
import { getAllDigestWeeks, getDigestByWeek, getItemsForWeek } from "@/lib/queries";

export default async function NewsletterWeekPage({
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
          {t(locale, "newsletterDescription")}
        </p>
        <WeekPicker weeks={weeks} currentWeek={digest.week} />
      </div>
      <div className="mt-8">
        <NewsletterView digest={digest} items={items} locale={locale} />
      </div>
    </div>
  );
}
