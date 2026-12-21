import type { SupabaseClient } from "@supabase/supabase-js";

export type ArticleRow = {
  id: number;
  title: string;
  source: string | null;
  url: string;
  published_at: string | null;
  summary: string | null;
  summary_en: string | null;
  categories: string[] | null;
  // insight/detail/matched_keywords: 대시보드 뉴스레터(/newsletter)가 보여주는 것과 같은 깊이의
  // 정보를 MCP 사용자도 받도록 추가 (이전엔 summary만 반환해 뉴스레터보다 얕은 답이 나갔음).
  insight: string | null;
  insight_en: string | null;
  detail: string | null;
  detail_en: string | null;
  matched_keywords: string[] | null;
};

export type ArticleFilterInput = {
  keyword?: string;
  category?: string;
  date_from?: string;
  date_to?: string;
  source?: string;
};

export type SearchArticlesInput = ArticleFilterInput & { limit?: number };

// dashboard/app/api/chat/route.ts의 searchArticles/countArticles/countBySource와
// 동일한 필터 로직 - 두 쪽 모두 items 테이블의 공개 읽기 정책(anon 키)에 기대고 있어
// 필터 의미를 다르게 하면 챗봇과 MCP가 "매체별 집계"의 결과가 서로 달라지는 혼란이 생긴다.

function applyFilter<T>(
  query: T,
  input: ArticleFilterInput
): T {
  // supabase-js 쿼리 빌더는 메서드 체이닝마다 새 쿼리 객체를 반환하므로 any 캐스트로 체이닝.
  let q = query as any;
  if (input.keyword) {
    const kw = input.keyword.replace(/[%,]/g, "");
    q = q.or(`title.ilike.%${kw}%,summary.ilike.%${kw}%,summary_en.ilike.%${kw}%`);
  }
  if (input.category) q = q.contains("categories", [input.category]);
  if (input.source) q = q.ilike("source", `%${input.source.replace(/[%,]/g, "")}%`);
  if (input.date_from) q = q.gte("published_at", input.date_from);
  if (input.date_to) q = q.lte("published_at", input.date_to);
  return q as T;
}

export async function searchArticles(
  supabase: SupabaseClient,
  input: SearchArticlesInput
): Promise<ArticleRow[]> {
  let query = supabase
    .from("items")
    .select(
      "id, title, source, url, published_at, summary, summary_en, categories, insight, insight_en, detail, detail_en, matched_keywords"
    )
    .or("relevant.is.null,relevant.eq.true")
    .order("published_at", { ascending: false })
    .limit(Math.min(input.limit ?? 10, 200));

  query = applyFilter(query, input);
  const { data } = await query;
  return (data ?? []) as ArticleRow[];
}

export type ArticleDetail = ArticleRow & { body_text: string | null };

// search_articles/get_digest는 기사를 최대 수십~수백 건씩 한 번에 돌려주므로 body_text(원문
// 발췌, 최대 수천 자)까지 매번 다 얹으면 특정 기사 하나만 깊이 보고 싶을 때도 불필요하게
// 커진다. 그래서 원문은 기사 하나를 콕 집어 요청하는 이 함수로만 제공한다.
export async function getArticleById(
  supabase: SupabaseClient,
  id: number
): Promise<ArticleDetail | null> {
  const { data } = await supabase
    .from("items")
    .select(
      "id, title, source, url, published_at, summary, summary_en, categories, insight, insight_en, detail, detail_en, matched_keywords, body_text"
    )
    .eq("id", id)
    .maybeSingle();
  return (data ?? null) as ArticleDetail | null;
}

export async function countArticles(
  supabase: SupabaseClient,
  input: ArticleFilterInput
): Promise<number> {
  let query = supabase
    .from("items")
    .select("id", { count: "exact", head: true })
    .or("relevant.is.null,relevant.eq.true");

  query = applyFilter(query, input);
  const { count } = await query;
  return count ?? 0;
}

export async function countBySource(
  supabase: SupabaseClient,
  input: ArticleFilterInput
): Promise<{ source: string; count: number }[]> {
  const counts = new Map<string, number>();

  const pageSize = 1000;
  let start = 0;
  while (true) {
    let query = supabase
      .from("items")
      .select("source")
      .or("relevant.is.null,relevant.eq.true")
      .range(start, start + pageSize - 1);

    query = applyFilter(query, input);
    const { data } = await query;
    const rows = (data ?? []) as { source: string | null }[];
    for (const row of rows) {
      const key = row.source || "출처 미확인";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (rows.length < pageSize) break;
    start += pageSize;
  }

  return [...counts.entries()]
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count);
}

export type DigestRow = {
  id: number;
  week: string;
  headline_items: number[] | null;
  overview: string | null;
  theme: string | null;
  category_insights: Record<string, string> | null;
  overview_en: string | null;
  theme_en: string | null;
  category_insights_en: Record<string, string> | null;
  created_at: string;
};

export async function listDigestWeeks(
  supabase: SupabaseClient,
  limit = 20
): Promise<{ week: string; theme: string | null; created_at: string }[]> {
  const { data } = await supabase
    .from("digests")
    .select("week, theme, created_at")
    .order("week", { ascending: false })
    .limit(Math.min(limit, 50));
  return (data ?? []) as { week: string; theme: string | null; created_at: string }[];
}

// dashboard/lib/queries.ts의 isoWeekToRange()와 동일 규칙 ("2026-W29" -> 그 주
// [월요일 00:00, 일요일 23:59:59] UTC 범위). 다이제스트가 가리키는 주차의 실제
// 날짜 범위를 계산해 그 주에 "발행"된 글만 모으는 데 쓴다.
function isoWeekToRange(week: string): { start: Date; end: Date } {
  const [yearStr, weekPart] = week.split("-W");
  const year = Number(yearStr);
  const weekNum = Number(weekPart);

  const simple = new Date(Date.UTC(year, 0, 1 + (weekNum - 1) * 7));
  const dayOfWeek = simple.getUTCDay() || 7;
  const monday = new Date(simple);
  monday.setUTCDate(simple.getUTCDate() - dayOfWeek + 1);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  sunday.setUTCHours(23, 59, 59, 999);

  return { start: monday, end: sunday };
}

type DetailedItem = ArticleRow & {
  cluster: string | null;
  cluster_en: string | null;
  collected_at: string | null;
};

// dashboard/lib/queries.ts의 getItemsForWeek()와 동일 필터 (relevant 아닌 글 제외,
// 요약 미생성 글 제외, published_at 없으면 collected_at으로 대체) - 대시보드에서
// 사람이 그 주차 다이제스트를 열었을 때 보는 것과 동일한 글 집합이어야 한다.
async function getItemsForWeek(supabase: SupabaseClient, week: string): Promise<DetailedItem[]> {
  const { start, end } = isoWeekToRange(week);
  const all: DetailedItem[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data } = await supabase
      .from("items")
      .select(
        "id, title, source, url, published_at, collected_at, summary, summary_en, cluster, cluster_en, insight, insight_en, detail, detail_en, matched_keywords, categories"
      )
      .or("relevant.is.null,relevant.eq.true")
      .not("summary", "is", null)
      .range(from, from + pageSize - 1);

    const rows = (data ?? []) as DetailedItem[];
    all.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return all.filter((item) => {
    const ts = item.published_at ?? item.collected_at;
    if (!ts) return false;
    const date = new Date(ts);
    return date >= start && date <= end;
  });
}

export type DigestGroupCluster = {
  cluster: string | null;
  cluster_en: string | null;
  items: ArticleRow[];
};

export type DigestGroup = {
  category: string;
  insight: string | null;
  insight_en: string | null;
  clusters: DigestGroupCluster[];
};

function toArticleRow(item: DetailedItem): ArticleRow {
  const {
    id, title, source, url, published_at, summary, summary_en, categories,
    insight, insight_en, detail, detail_en, matched_keywords,
  } = item;
  return {
    id, title, source, url, published_at, summary, summary_en, categories,
    insight, insight_en, detail, detail_en, matched_keywords,
  };
}

// CategoryExplorer.tsx가 화면에서 하는 2단 그룹핑(카테고리 탭 -> cluster 소그룹 ->
// 개별 기사 상세)을 그대로 재현한다. 글 하나가 카테고리 여러 개에 걸칠 수 있어
// (categories: string[]) 카테고리별로 따로 필터링 후 그 안에서 cluster로 나눈다.
function groupItemsByCategory(items: DetailedItem[], digest: DigestRow): DigestGroup[] {
  const categories = new Set<string>();
  for (const item of items) for (const c of item.categories ?? []) categories.add(c);

  return [...categories].sort().map((category) => {
    const categoryItems = items.filter((item) => (item.categories ?? []).includes(category));

    const clusterMap = new Map<string, DetailedItem[]>();
    for (const item of categoryItems) {
      const key = item.cluster ?? "미분류";
      if (!clusterMap.has(key)) clusterMap.set(key, []);
      clusterMap.get(key)!.push(item);
    }

    const clusters: DigestGroupCluster[] = [...clusterMap.values()].map((clusterItems) => ({
      cluster: clusterItems[0]?.cluster ?? null,
      cluster_en: clusterItems[0]?.cluster_en ?? null,
      items: clusterItems.map(toArticleRow),
    }));

    return {
      category,
      insight: digest.category_insights?.[category] ?? null,
      insight_en: digest.category_insights_en?.[category] ?? null,
      clusters,
    };
  });
}

export async function getDigest(
  supabase: SupabaseClient,
  week?: string
): Promise<(DigestRow & { headline_articles: ArticleRow[]; groups: DigestGroup[] }) | null> {
  let query = supabase.from("digests").select("*");
  query = week ? query.eq("week", week) : query.order("created_at", { ascending: false });
  const { data } = await query.limit(1).maybeSingle();
  const digest = data as DigestRow | null;
  if (!digest) return null;

  let headlineArticles: ArticleRow[] = [];
  if (digest.headline_items && digest.headline_items.length > 0) {
    const { data: items } = await supabase
      .from("items")
      .select(
        "id, title, source, url, published_at, summary, summary_en, categories, insight, insight_en, detail, detail_en, matched_keywords"
      )
      .in("id", digest.headline_items);
    headlineArticles = (items ?? []) as ArticleRow[];
  }

  const weekItems = await getItemsForWeek(supabase, digest.week);
  const groups = groupItemsByCategory(weekItems, digest);

  return { ...digest, headline_articles: headlineArticles, groups };
}
