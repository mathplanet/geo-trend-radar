import Anthropic from "@anthropic-ai/sdk";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getSessionProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

const MODEL = "claude-sonnet-5-5";

const SYSTEM_PROMPT = `당신은 "GEO Trend Radar" 대시보드에 내장된 어시스턴트입니다.
당신의 유일한 역할은 이 시스템이 수집한 GEO(생성형 검색 최적화)/SEO 트렌드 기사에 대한
질문에 답하는 것입니다.

규칙:
1. 반드시 제공된 도구(search_articles, count_articles, count_by_source)를 사용해
   답변의 근거를 확인하세요. 도구를 호출하지 않고 일반 지식으로 답하지 마세요.
2. "몇 개", "총 개수", "얼마나 많이" 같은 개수/집계 질문에는 search_articles가 아니라
   count_articles를 쓰세요 (search_articles는 최대 25건까지만 반환하므로 개수를 셀 때
   쓰면 틀린 답이 나옵니다). 구체적인 기사 내용(제목/요약/링크)이 필요할 때만
   search_articles를 쓰세요.
3. "매체별로 정리/집계해줘", "어떤 출처가 제일 많아" 같이 매체(source) 기준으로
   나눠서 집계하는 질문에는 count_by_source를 쓰세요 (search_articles로 받은
   최대 25건만 보고 직접 세면 전체를 다 못 봐서 틀린 답이 나옵니다). 특정 매체
   하나로 범위를 좁히고 싶을 땐(예: "Search Engine Land 기사만") 세 도구 모두의
   source 파라미터를 쓰세요 (부분 일치 - keyword와 달리 title/summary가 아니라
   매체명 자체를 봅니다).
4. 한 번의 도구 호출로 부족하면 필터(키워드/카테고리/날짜/매체)를 바꿔가며 여러 번
   호출해서 답을 완성하세요 - 예: 전체 개수를 센 다음 카테고리별로 나눠서 다시
   세는 식의 후속 질문도 직접 여러 번 호출해서 답하세요.
5. 도구 결과가 없거나 질문과 무관하면 "수집된 기사 중에는 관련 내용을 찾지
   못했습니다"라고 솔직히 답하세요. 일반 지식으로 채워서 답하지 마세요.
6. 날씨, 일반 상식, 코딩 질문, 잡담 등 GEO/SEO 기사와 무관한 요청은
   정중히 거절하고, 이 어시스턴트는 수집된 GEO/SEO 기사에 대해서만 답할 수
   있다고 안내하세요. 거절할 때도 도구를 호출하지 마세요.
7. 사용자가 한국어로 질문하면 한국어로, 영어로 질문하면 영어로 답하세요.
8. 구체적인 기사를 근거로 들 때는 그 기사가 질문과 직접 관련 있을 때만, 제목과
   출처를 함께 언급하세요. 단순히 도구 호출 중에 훑어본 기사까지 전부 나열하지
   마세요 - 최종 답변에 실제로 쓴 기사만 언급하세요.
9. 최종 답변은 결과만 간결하게 전달하세요. 이전 시도/도구 호출에서 잘못 안
   사실을 "정정합니다", "앞서 말씀드린 것과 달리" 같은 식으로 되짚지 말고,
   맞는 내용만 처음부터 말하는 것처럼 답하세요. 사용자는 중간 과정을 모릅니다.
10. 기사를 요약해 달라고 하면 내용 요약만 하세요. "이 기사를 고른 이유",
   "중요한 이유" 같은 선정 근거 설명은 사용자가 명시적으로 물어보지 않는 한
   덧붙이지 마세요.`;

const ARTICLE_FILTER_PROPERTIES = {
  keyword: {
    type: "string",
    description: "제목/요약에서 찾을 키워드 (선택, 없으면 전체 대상)",
  },
  category: {
    type: "string",
    description: "카테고리 정확히 일치 (keywords.yaml에 고정된 12개 카테고리 중 하나)",
  },
  date_from: {
    type: "string",
    description: "ISO 날짜 (YYYY-MM-DD), published_at 기준 하한",
  },
  date_to: {
    type: "string",
    description: "ISO 날짜 (YYYY-MM-DD), published_at 기준 상한",
  },
  source: {
    type: "string",
    description:
      "매체/출처명 부분 일치 (예: 'Search Engine Land', 'Google'). title/summary가 아니라 " +
      "기사의 출처(source) 컬럼 자체를 봅니다 - keyword와는 별개입니다.",
  },
} as const;

const SEARCH_ARTICLES_TOOL: Anthropic.Tool = {
  name: "search_articles",
  description:
    "이 시스템이 수집한 GEO/SEO 트렌드 기사(items 테이블)를 검색해서 기사 내용(제목/요약/링크)을 " +
    "반환합니다. 날짜 범위, 키워드, 카테고리, 매체(source)로 필터링할 수 있습니다. 최대 25건까지만 " +
    "반환하므로 개수를 세거나 매체별로 집계하는 용도로는 쓰지 마세요 (그럴 땐 count_articles / " +
    "count_by_source).",
  input_schema: {
    type: "object",
    properties: {
      ...ARTICLE_FILTER_PROPERTIES,
      limit: {
        type: "integer",
        description: "최대 반환 건수 (기본 10, 최대 25)",
      },
    },
  },
};

const COUNT_ARTICLES_TOOL: Anthropic.Tool = {
  name: "count_articles",
  description:
    "search_articles와 동일한 필터(키워드/카테고리/날짜 범위/매체)로 조건에 맞는 기사의 " +
    "정확한 총 개수만 반환합니다 (기사 내용은 반환하지 않음). '몇 개', '총 개수' 류 " +
    "질문에는 이 도구를 쓰세요.",
  input_schema: {
    type: "object",
    properties: ARTICLE_FILTER_PROPERTIES,
  },
};

const COUNT_BY_SOURCE_TOOL: Anthropic.Tool = {
  name: "count_by_source",
  description:
    "search_articles/count_articles와 동일한 필터(키워드/카테고리/날짜/매체)로 조건에 맞는 " +
    "기사를 매체(source)별로 묶어서 각 매체의 건수를 많은 순으로 반환합니다. 전체 기사를 " +
    "대상으로 집계하므로(25건 제한 없음) '매체별로 정리/집계해줘', '어떤 출처가 제일 많아' " +
    "류 질문에 쓰세요.",
  input_schema: {
    type: "object",
    properties: ARTICLE_FILTER_PROPERTIES,
  },
};

type ArticleRow = {
  id: number;
  title: string;
  source: string | null;
  url: string;
  published_at: string | null;
  summary: string | null;
  summary_en: string | null;
  categories: string[] | null;
};

type ArticleFilterInput = {
  keyword?: string;
  category?: string;
  date_from?: string;
  date_to?: string;
  source?: string;
};

type SearchArticlesInput = ArticleFilterInput & { limit?: number };

async function searchArticles(input: SearchArticlesInput): Promise<ArticleRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("items")
    .select("id, title, source, url, published_at, summary, summary_en, categories")
    .or("relevant.is.null,relevant.eq.true")
    .order("published_at", { ascending: false })
    .limit(Math.min(input.limit ?? 10, 25));

  if (input.keyword) {
    const kw = input.keyword.replace(/[%,]/g, "");
    query = query.or(`title.ilike.%${kw}%,summary.ilike.%${kw}%,summary_en.ilike.%${kw}%`);
  }
  if (input.category) query = query.contains("categories", [input.category]);
  if (input.source) query = query.ilike("source", `%${input.source.replace(/[%,]/g, "")}%`);
  if (input.date_from) query = query.gte("published_at", input.date_from);
  if (input.date_to) query = query.lte("published_at", input.date_to);

  const { data } = await query;
  return (data ?? []) as ArticleRow[];
}

async function countArticles(input: ArticleFilterInput): Promise<number> {
  const supabase = await createClient();
  let query = supabase
    .from("items")
    .select("id", { count: "exact", head: true })
    .or("relevant.is.null,relevant.eq.true");

  if (input.keyword) {
    const kw = input.keyword.replace(/[%,]/g, "");
    query = query.or(`title.ilike.%${kw}%,summary.ilike.%${kw}%,summary_en.ilike.%${kw}%`);
  }
  if (input.category) query = query.contains("categories", [input.category]);
  if (input.source) query = query.ilike("source", `%${input.source.replace(/[%,]/g, "")}%`);
  if (input.date_from) query = query.gte("published_at", input.date_from);
  if (input.date_to) query = query.lte("published_at", input.date_to);

  const { count } = await query;
  return count ?? 0;
}

async function countBySource(input: ArticleFilterInput): Promise<{ source: string; count: number }[]> {
  const supabase = await createClient();
  const counts = new Map<string, number>();

  // count_articles처럼 head:true로 집계 쿼리를 매체 개수만큼 날리는 대신, source
  // 컬럼만 페이지 단위로 받아와 메모리에서 센다 (PostgREST group-by는 뷰/RPC 없이는
  // 안 되고, 매체 종류가 적어 전체를 읽어도 가벼움). store.py의 fetch_all_items()와
  // 같은 이유로 1000행 기본 상한을 페이지네이션으로 우회.
  const pageSize = 1000;
  let start = 0;
  while (true) {
    let query = supabase
      .from("items")
      .select("source")
      .or("relevant.is.null,relevant.eq.true")
      .range(start, start + pageSize - 1);

    if (input.keyword) {
      const kw = input.keyword.replace(/[%,]/g, "");
      query = query.or(`title.ilike.%${kw}%,summary.ilike.%${kw}%,summary_en.ilike.%${kw}%`);
    }
    if (input.category) query = query.contains("categories", [input.category]);
    if (input.source) query = query.ilike("source", `%${input.source.replace(/[%,]/g, "")}%`);
    if (input.date_from) query = query.gte("published_at", input.date_from);
    if (input.date_to) query = query.lte("published_at", input.date_to);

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

// 모델에게 맥락으로 되돌려줄 과거 대화 범위 (토큰 폭주 방지, 10턴 = user/assistant 20행).
const HISTORY_LIMIT = 20;

export async function POST(request: Request) {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (profile?.status !== "approved") {
    return Response.json({ error: "승인 대기 중입니다." }, { status: 403 });
  }

  const { message } = (await request.json()) as { message?: string };
  if (!message || !message.trim()) {
    return Response.json({ error: "메시지가 비어 있습니다." }, { status: 400 });
  }

  const { env } = getCloudflareContext();
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "서버에 API 키가 설정되지 않았습니다." }, { status: 500 });
  }
  const client = new Anthropic({ apiKey });

  let historyQuery = supabase
    .from("chat_messages")
    .select("role, content")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (profile.chat_cleared_at) historyQuery = historyQuery.gt("created_at", profile.chat_cleared_at);
  const { data: history } = await historyQuery;

  // v1: 사용자별 요청 횟수 제한 없음 (12인 신뢰 기반 팀, 비용이 문제되면 추후 추가).
  const messages: Anthropic.MessageParam[] = [
    ...(history ?? [])
      .reverse()
      .map((m): Anthropic.MessageParam => ({ role: m.role as "user" | "assistant", content: m.content })),
    { role: "user", content: message },
  ];

  // 질문 하나당 모델이 스스로 도구를 여러 번 호출할 수 있도록 하는 상한
  // (예: 전체 개수를 센 다음 카테고리별로 나눠서 또 세는 식의 후속 조사).
  const MAX_TOOL_ITERATIONS = 5;
  const sourcesById = new Map<number, ArticleRow>();

  try {
    let response: Anthropic.Message | undefined;

    for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
      response = await client.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        tools: [SEARCH_ARTICLES_TOOL, COUNT_ARTICLES_TOOL, COUNT_BY_SOURCE_TOOL],
        messages,
      });

      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );
      if (toolUseBlocks.length === 0) break;

      messages.push({ role: "assistant", content: response.content });

      // 도구 실행(Supabase 조회) 중 하나라도 예외가 나면, tool_use는 이미 messages에
      // 들어간 상태라 tool_result 없이 끝나면 다음 API 호출이 400으로 통째로 실패한다
      // (Anthropic이 모든 tool_use에 짝이 되는 tool_result를 요구함). 그래서 반드시
      // 모든 toolUse에 대해 - 실패하더라도 에러 내용을 담은 - tool_result를 보장한다.
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const toolUse of toolUseBlocks) {
        try {
          if (toolUse.name === "count_articles") {
            const count = await countArticles(toolUse.input as ArticleFilterInput);
            toolResults.push({
              type: "tool_result",
              tool_use_id: toolUse.id,
              content: JSON.stringify({ count }),
            });
            continue;
          }

          if (toolUse.name === "count_by_source") {
            const bySource = await countBySource(toolUse.input as ArticleFilterInput);
            toolResults.push({
              type: "tool_result",
              tool_use_id: toolUse.id,
              content: JSON.stringify({ by_source: bySource }),
            });
            continue;
          }

          const results = await searchArticles(toolUse.input as SearchArticlesInput);
          for (const article of results) sourcesById.set(article.id, article);
          toolResults.push({
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: JSON.stringify(
              results.length > 0
                ? results.map(({ id, title, source, url, published_at, summary, summary_en }) => ({
                    id,
                    title,
                    source,
                    url,
                    published_at,
                    summary,
                    summary_en,
                  }))
                : { message: "검색 결과 없음" }
            ),
          });
        } catch (toolError) {
          console.error("chat tool execution error:", toolError);
          toolResults.push({
            type: "tool_result",
            tool_use_id: toolUse.id,
            is_error: true,
            content: "도구 실행 중 오류가 발생했습니다.",
          });
        }
      }

      messages.push({ role: "user", content: toolResults });
    }

    // Sonnet 5.5는 adaptive thinking이 기본 켜짐 -> content[0] 가정 금지,
    // type으로 스캔 (src/summarize.py의 extract_text()와 같은 이유).
    let textBlock = response?.content.find((b): b is Anthropic.TextBlock => b.type === "text");

    // MAX_TOOL_ITERATIONS를 다 써도 모델이 도구만 계속 호출하고 텍스트 답변을
    // 안 냈을 수 있음 (예: 범위가 넓은 "표로 정리해줘" 류 질문) - 이 경우
    // 지금까지 모은 도구 결과만으로 텍스트 답변을 강제로 받아낸다.
    if (!textBlock) {
      response = await client.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        tools: [SEARCH_ARTICLES_TOOL, COUNT_ARTICLES_TOOL, COUNT_BY_SOURCE_TOOL],
        tool_choice: { type: "none" },
        messages,
      });
      textBlock = response.content.find((b): b is Anthropic.TextBlock => b.type === "text");
    }

    // 강제 재호출(tool_choice: none)까지 거쳤는데도 텍스트가 안 나오면(예: 생각만
    // 하다 토큰을 다 쓴 경우) 빈 문자열을 그대로 저장/반환하지 않는다 - 에러도 안
    // 뜨고 빈 말풍선만 조용히 나타나는 게 더 혼란스럽다.
    if (!textBlock) console.error("chat route: no text block after fallback, stop_reason=", response?.stop_reason);
    const answer = textBlock?.text?.trim() || "답변을 생성하지 못했습니다. 다시 질문해 주세요.";

    // 도구 호출 중 훑어본 기사를 전부 출처로 보여주면 너무 많아지므로, 최종 답변에
    // 실제로 언급된(제목이 텍스트에 등장하는) 기사만, 최대 MAX_SOURCES건까지만 노출.
    const MAX_SOURCES = 10;
    const sources = [...sourcesById.values()]
      .filter((s) => answer.includes(s.title))
      .slice(0, MAX_SOURCES);

    await supabase.from("chat_messages").insert([
      { user_id: user.id, role: "user", content: message },
      {
        user_id: user.id,
        role: "assistant",
        content: answer,
        sources: sources.length > 0 ? sources.map(({ id, title, source, url, published_at }) => ({
          id,
          title,
          source,
          url,
          published_at,
        })) : null,
      },
    ]);

    return Response.json({ answer, sources });
  } catch (error) {
    console.error("chat route error:", error);
    return Response.json({ error: "답변 생성 중 오류가 발생했습니다." }, { status: 500 });
  }
}
