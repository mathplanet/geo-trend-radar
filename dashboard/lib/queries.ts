import { cache } from "react";
import { supabase } from "./supabase";
import type { StatsItem } from "./stats";
import type { ActiveModel, AiUsageRow, Digest, Item } from "./types";

export type GroupedCluster<T extends Item = Item> = {
  cluster: string | null;
  cluster_en: string | null;
  items: T[];
};

export type CategoryGroup<T extends Item = Item> = {
  category: string;
  insight: string | null;
  insight_en: string | null;
  clusters: GroupedCluster<T>[];
};

/** CategoryExplorer.tsx가 화면에서 하는 2단 그룹핑(카테고리 탭 -> cluster 소그룹 ->
 * 개별 기사 상세)을 다른 화면(뉴스레터 뷰)에서도 재사용하기 위해 뽑아낸 버전. 글 하나가
 * 카테고리 여러 개에 걸칠 수 있어(categories: string[]) 카테고리별로 따로 필터링 후
 * 그 안에서 cluster로 나눈다 - mcp-server/src/queries.ts의 groupItemsByCategory와 동일 로직.
 * 제네릭 T: 호출 쪽이 Item에 필드를 더 붙여서(예: relatedItems) 넘기면 그 타입 그대로 보존된다. */
export function groupItemsByCategory<T extends Item>(items: T[], digest: Digest): CategoryGroup<T>[] {
  const categories = new Set<string>();
  for (const item of items) for (const c of item.categories ?? []) categories.add(c);

  return [...categories].sort().map((category) => {
    const categoryItems = items.filter((item) => (item.categories ?? []).includes(category));

    const clusterMap = new Map<string, T[]>();
    for (const item of categoryItems) {
      const key = item.cluster ?? "__uncategorized__";
      if (!clusterMap.has(key)) clusterMap.set(key, []);
      clusterMap.get(key)!.push(item);
    }

    const clusters: GroupedCluster<T>[] = [...clusterMap.values()].map((clusterItems) => ({
      cluster: clusterItems[0]?.cluster ?? null,
      cluster_en: clusterItems[0]?.cluster_en ?? null,
      items: clusterItems,
    }));

    return {
      category,
      insight: digest.category_insights?.[category] ?? null,
      insight_en: digest.category_insights_en?.[category] ?? null,
      clusters,
    };
  });
}

/** ISO 8601 주차 문자열("2026-W29", collect.py의 "%G-W%V"와 동일 규칙)을
 * 해당 주의 [월요일 00:00, 일요일 23:59:59] UTC 범위로 변환한다. */
export function isoWeekToRange(week: string): { start: Date; end: Date } {
  const [yearStr, weekPart] = week.split("-W");
  const year = Number(yearStr);
  const weekNum = Number(weekPart);

  const simple = new Date(Date.UTC(year, 0, 1 + (weekNum - 1) * 7));
  const dayOfWeek = simple.getUTCDay() || 7; // 일요일(0) -> 7
  const monday = new Date(simple);
  monday.setUTCDate(simple.getUTCDate() - dayOfWeek + 1);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  sunday.setUTCHours(23, 59, 59, 999);

  return { start: monday, end: sunday };
}

/** "2026-W29" -> "7/13~7/19" (주차 라벨만으로는 실제 날짜를 알 수 없어서 함께 표시). */
export function formatWeekRange(week: string): string {
  const { start, end } = isoWeekToRange(week);
  const fmt = (d: Date) => `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  return `${fmt(start)}~${fmt(end)}`;
}

export async function getLatestDigest(): Promise<Digest | null> {
  const { data } = await supabase
    .from("digests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

export async function getDigestByWeek(week: string): Promise<Digest | null> {
  const { data } = await supabase
    .from("digests")
    .select("*")
    .eq("week", week)
    .maybeSingle();
  return data;
}

export async function getAllDigestWeeks(): Promise<string[]> {
  const { data } = await supabase
    .from("digests")
    .select("week")
    .order("week", { ascending: false });
  return (data ?? []).map((row) => row.week);
}

/** 그 주차에 "발행"된 글만 포함한다 (수집 시점이 아니라). published_at이 있으면 그것만 보고,
 * 피드가 날짜를 아예 안 준 글(published_at 없음)에 한해서만 collected_at으로 대체한다.
 * 예전엔 published_at/collected_at 중 하나라도 범위에 들면 포함시켰는데, 그러면 실제로는
 * 훨씬 이전에 쓰인 글이 우연히 그 주에 수집됐다는 이유만으로 그 주차에 끼어드는 문제가 있었음
 * (ISSUES.md 참고). React.cache로 감싸서, 같은 요청 안에서 DigestView/사이드바가 각자 호출해도
 * Supabase 쿼리는 한 번만 나간다.
 *
 * summary가 없는 글(격일 수집은 계속 도는데 요약은 주 1회 배치라, 다음 배치 전까지 그 사이
 * 수집된 글은 아직 요약 전)은 제외한다 - 안 그러면 클러스터도 없어서 다이제스트 화면에
 * "미분류"로 어중간하게 섞여 보임. */
/** PostgREST 기본 응답 한도(최대 1000행)에 걸리면 조용히 일부 행이 잘려나간다
 * (실제로 items 1029건 중 29건이 이렇게 빠져 검색/통계/주간 조회에서 누락됐었음).
 * select("*")는 범위를 넘는 페이지에서도 매번 전체 폭을 다시 긁어오니 데이터량이 커지면
 * 비효율적이지만, 지금 규모(수천 행)에서는 무시 가능한 수준이고 누락보다는 훨씬 낫다. */
const PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  pageFetch: (from: number, to: number) => PromiseLike<{ data: T[] | null }>
): Promise<T[]> {
  const all: T[] = [];
  let start = 0;
  for (;;) {
    const { data } = await pageFetch(start, start + PAGE_SIZE - 1);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    start += PAGE_SIZE;
  }
  return all;
}

export const getItemsForWeek = cache(async (week: string): Promise<Item[]> => {
  const { start, end } = isoWeekToRange(week);
  const data = await fetchAllRows<Item>((from, to) =>
    supabase
      .from("items")
      .select("*")
      .or(`relevant.is.null,relevant.eq.true`)
      .not("summary", "is", null)
      .order("relevance_score", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to)
  );

  return data.filter((item) => {
    const ts = item.published_at ?? item.collected_at;
    if (!ts) return false;
    const date = new Date(ts);
    return date >= start && date <= end;
  });
});

/** 통계 페이지(수집 현황)용 전체 items. 소스별 노이즈 비율을 보려면 relevant=false 행도
 * 필요해서(다른 화면과 달리) 여기서는 필터링하지 않는다 - "노이즈 제외"가 필요한 집계
 * (카테고리별 차트 등)는 lib/stats.ts의 각 aggregate 함수가 알아서 걸러낸다. */
export async function getAllItemsForStats(): Promise<StatsItem[]> {
  return fetchAllRows<StatsItem>((from, to) =>
    supabase
      .from("items")
      .select(
        "id, collected_at, published_at, categories, source, tier, relevance_score, relevant, matched_keywords, cluster, cluster_en"
      )
      .order("id", { ascending: true })
      .range(from, to)
  );
}

/** 전역 검색용 전체 items (주차 제한 없이 전 기간 대상). */
export async function getAllItemsForSearch(): Promise<Item[]> {
  return fetchAllRows<Item>((from, to) =>
    supabase
      .from("items")
      .select("*")
      .or(`relevant.is.null,relevant.eq.true`)
      .order("relevance_score", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to)
  );
}

/** 'AI 서비스' 탭용 주간 사용 비중 추이. src/collect_ai_usage.py가 매주 채움. */
export async function getAiUsageTrend(): Promise<AiUsageRow[]> {
  const { data } = await supabase
    .from("ai_usage")
    .select("*")
    .order("week", { ascending: true });
  return data ?? [];
}

/** 'AI 서비스' 탭용 현재 활성 모델 목록. 매주 전체 교체되므로 항상 최신 스냅샷. */
export async function getActiveModels(): Promise<ActiveModel[]> {
  const { data } = await supabase
    .from("ai_active_models")
    .select("*")
    .order("released_at", { ascending: false });
  return data ?? [];
}

