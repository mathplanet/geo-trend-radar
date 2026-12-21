"use client";

import { useState } from "react";
import { categoryLabel, pick, t, type Locale } from "@/lib/i18n";
import type { CategoryGroup } from "@/lib/queries";
import type { ClusterStory as ClusterStoryType, Item } from "@/lib/types";
import ClusterStory from "./ClusterStory";

export default function NewsTabs({
  groups,
  clusterStories,
  locale,
}: {
  groups: CategoryGroup<Item>[];
  clusterStories: Record<string, ClusterStoryType> | null;
  locale: Locale;
}) {
  const [activeCategory, setActiveCategory] = useState<string | null>(groups[0]?.category ?? null);
  const activeGroup = groups.find((group) => group.category === activeCategory) ?? groups[0];

  const allItems = groups.flatMap((group) => group.clusters.flatMap((cluster) => cluster.items));
  const itemsById = new Map(allItems.map((item) => [item.id, item]));

  // 기사 하나가 카테고리 여러 개에 걸칠 수 있어, 클러스터 하나가 카테고리 탭 여러 개에
  // 나뉘어 나타날 수 있다. 종합 기사는 거기서 기사가 제일 많이 걸린 탭 한 곳에만 보여주고
  // (안 그러면 같은 스토리가 탭마다 그대로 중복 노출됨), 나머지 탭에서는 원문 카드만 보여준다.
  const primaryCategoryByCluster = new Map<string, string>();
  const bestCountByCluster = new Map<string, number>();
  for (const group of groups) {
    for (const cluster of group.clusters) {
      if (!cluster.cluster) continue;
      const best = bestCountByCluster.get(cluster.cluster) ?? -1;
      if (cluster.items.length > best) {
        bestCountByCluster.set(cluster.cluster, cluster.items.length);
        primaryCategoryByCluster.set(cluster.cluster, group.category);
      }
    }
  }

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
              {
                group.clusters.filter(
                  (c) => c.cluster && clusterStories?.[c.cluster] && primaryCategoryByCluster.get(c.cluster) === group.category
                ).length
              }
            </span>
          </button>
        ))}
      </nav>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
          {categoryLabel(locale, activeGroup.category)}
        </h2>
        {(() => {
          // 아직 종합 기사로 엮이지 않은 주제(기사 1건뿐이거나, 다른 카테고리 탭이 주 탭인 경우)는
          // 뉴스레터 화면에서 아예 보여주지 않는다 - "기사화된 뉴스만 읽는 화면"이라는 성격을 살림.
          const storyClusters = activeGroup.clusters.filter(
            (cluster) =>
              cluster.cluster &&
              clusterStories?.[cluster.cluster] &&
              primaryCategoryByCluster.get(cluster.cluster) === activeGroup.category
          );
          if (storyClusters.length === 0) {
            return (
              <p className="mt-6 text-sm text-neutral-400 dark:text-neutral-500">
                {t(locale, "newsNoStoriesInCategory")}
              </p>
            );
          }
          return (
            <div className="mt-6 space-y-10">
              {storyClusters.map((cluster, ci) => {
                const story = clusterStories![cluster.cluster!];
                return (
                  <section key={ci}>
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                      {pick(locale, cluster.cluster, cluster.cluster_en) || t(locale, "uncategorized")}
                      <span className="font-normal text-neutral-400 dark:text-neutral-500">
                        {cluster.items.length}
                        {t(locale, "itemsCountSuffix")}
                      </span>
                    </h3>
                    <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
                      <ClusterStory story={story} itemsById={itemsById} locale={locale} />
                    </div>
                  </section>
                );
              })}
            </div>
          );
        })()}
      </section>
    </div>
  );
}
