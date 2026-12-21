"use client";

import { useEffect, useState } from "react";
import { categoryLabel, pick, t, type Locale } from "@/lib/i18n";
import type { CategoryGroup } from "@/lib/queries";
import type { Item } from "@/lib/types";
import BulletList from "./BulletList";
import ItemCard from "./ItemCard";

type RelatedRef = { id: number; title: string };

export type TabItem = Item & { relatedItems: RelatedRef[] };
export type TabGroup = CategoryGroup<TabItem>;

function findItemCategory(groups: TabGroup[], itemId: number): string | null {
  for (const group of groups) {
    for (const cluster of group.clusters) {
      if (cluster.items.some((item) => item.id === itemId)) return group.category;
    }
  }
  return null;
}

function parseItemIdFromHash(hash: string): number | null {
  const match = hash.match(/^#item-(\d+)$/);
  return match ? Number(match[1]) : null;
}

export default function NewsletterTabs({ groups, locale }: { groups: TabGroup[]; locale: Locale }) {
  const [activeCategory, setActiveCategory] = useState<string | null>(groups[0]?.category ?? null);

  // 다이제스트의 "상세 보기" 버튼이나 "관련 기사"/"이전·다음 기사" 링크는 전부 #item-{id}
  // 해시로 들어온다 - 그 기사가 속한 카테고리 탭으로 자동 전환한 뒤 스크롤한다.
  useEffect(() => {
    function handleHash() {
      const id = parseItemIdFromHash(window.location.hash);
      if (id == null) return;
      const category = findItemCategory(groups, id);
      if (category) setActiveCategory(category);
      requestAnimationFrame(() => {
        document.getElementById(`item-${id}`)?.scrollIntoView({ block: "start" });
      });
    }
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, [groups]);

  const activeGroup = groups.find((group) => group.category === activeCategory) ?? groups[0];
  if (!activeGroup) return null;

  return (
    <div>
      <nav className="flex flex-wrap gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-sm dark:border-neutral-800 dark:bg-neutral-900/50">
        {groups.map((group) => (
          <button
            key={group.category}
            type="button"
            onClick={() => setActiveCategory(group.category)}
            className={`rounded-full px-3 py-1 font-medium transition-colors ${
              activeGroup.category === group.category
                ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
                : "bg-white text-neutral-600 shadow-sm hover:bg-neutral-100 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
            }`}
          >
            {categoryLabel(locale, group.category)}
            <span className="ml-1.5 opacity-60">
              {group.clusters.reduce((sum, c) => sum + c.items.length, 0)}
            </span>
          </button>
        ))}
      </nav>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
          {categoryLabel(locale, activeGroup.category)}
        </h2>
        {activeGroup.insight && (
          <BulletList
            text={pick(locale, activeGroup.insight, activeGroup.insight_en)}
            className="mt-3 rounded-lg bg-indigo-50/60 px-4 py-3 text-sm leading-relaxed text-neutral-700 dark:bg-indigo-950/30 dark:text-neutral-300"
          />
        )}
        <div className="mt-6 space-y-8">
          {activeGroup.clusters.map((cluster, ci) => (
            <section key={ci}>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                {pick(locale, cluster.cluster, cluster.cluster_en) || t(locale, "uncategorized")}
                <span className="font-normal text-neutral-400 dark:text-neutral-500">
                  {cluster.items.length}
                  {t(locale, "itemsCountSuffix")}
                </span>
              </h3>
              <div className="mt-3 space-y-3">
                {cluster.items.map((item, idx) => (
                  <div key={item.id} id={`item-${item.id}`} className="scroll-mt-20">
                    <ItemCard
                      item={item}
                      locale={locale}
                      showBodyExcerpt
                      relatedItems={item.relatedItems}
                      prevItem={idx > 0 ? cluster.items[idx - 1] : null}
                      nextItem={idx < cluster.items.length - 1 ? cluster.items[idx + 1] : null}
                    />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
