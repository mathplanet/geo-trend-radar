import { pick, t, type Locale } from "@/lib/i18n";
import { groupItemsByCategory } from "@/lib/queries";
import type { Digest, Item } from "@/lib/types";
import NewsletterTabs from "./NewsletterTabs";

/** 같은 주차 내에서 matched_keywords가 겹치는 기사를 찾는다 (같은 클러스터는 이미 바로
 * 위/아래에 나란히 보이니 제외 - 겹치는 키워드가 많은 순으로 최대 max개). */
function findRelatedItems(item: Item, allItems: Item[], max = 3) {
  const keywords = new Set(item.matched_keywords ?? []);
  if (keywords.size === 0) return [];

  return allItems
    .filter((other) => other.id !== item.id && other.cluster !== item.cluster)
    .map((other) => ({
      other,
      overlap: (other.matched_keywords ?? []).filter((kw) => keywords.has(kw)).length,
    }))
    .filter((x) => x.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, max)
    .map((x) => ({ id: x.other.id, title: x.other.title }));
}

export default function NewsletterView({
  digest,
  items,
  locale,
}: {
  digest: Digest;
  items: Item[];
  locale: Locale;
}) {
  // relatedItems는 카테고리 그룹핑 전에 전체 주간 items를 대상으로 미리 계산해 각 item에
  // 붙여둔다 - 탭 전환(NewsletterTabs, 클라이언트 컴포넌트)에서는 활성 카테고리의 items만
  // 보이므로, 거기서 계산하면 다른 카테고리에 속한 관련 기사를 못 찾는다.
  const itemsWithRelated = items.map((item) => ({
    ...item,
    relatedItems: findRelatedItems(item, items),
  }));
  const groups = groupItemsByCategory(itemsWithRelated, digest);
  const theme = pick(locale, digest.theme, digest.theme_en);

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
          {digest.week} {t(locale, "newsletterTitle")}
        </h1>
        {theme && (
          <p className="mt-3 text-lg leading-snug font-medium text-neutral-700 italic dark:text-neutral-300">
            {theme}
          </p>
        )}
      </section>

      {groups.length > 0 ? (
        <NewsletterTabs groups={groups} locale={locale} />
      ) : (
        <p className="text-neutral-500 dark:text-neutral-400">{t(locale, "noItemsThisWeek")}</p>
      )}
    </div>
  );
}
