import { createClient } from "@supabase/supabase-js";
import {
  createMcpHandler,
  McpServer,
  requireBearerAuth,
  hostHeaderValidationResponse,
  originValidationResponse,
  OAuthError,
  OAuthErrorCode,
  type AuthInfo,
  type OAuthTokenVerifier,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Env } from "./env";
import {
  searchArticles,
  countArticles,
  countBySource,
  listDigestWeeks,
  getDigest,
  getArticleById,
} from "./queries";

// dashboard/app/api/chat/route.ts의 ARTICLE_FILTER_PROPERTIES와 의미를 맞춘 필터 -
// 두 서비스가 같은 질문("매체별로 집계해줘" 등)에 다른 답을 하면 안 되므로 필드/의미 동일하게 유지.
const ARTICLE_FILTER_SHAPE = {
  keyword: z.string().optional().describe("제목/요약에서 찾을 키워드 (선택, 없으면 전체 대상)"),
  category: z.string().optional().describe("카테고리 정확히 일치 (keywords.yaml에 고정된 카테고리 중 하나)"),
  date_from: z.string().optional().describe("ISO 날짜 (YYYY-MM-DD), published_at 기준 하한"),
  date_to: z.string().optional().describe("ISO 날짜 (YYYY-MM-DD), published_at 기준 상한"),
  source: z
    .string()
    .optional()
    .describe("매체/출처명 부분 일치 (예: 'Search Engine Land'). title/summary가 아니라 출처(source) 컬럼 자체를 봄"),
};

function toolError(error: unknown) {
  console.error("mcp tool execution error:", error);
  return {
    content: [{ type: "text" as const, text: "도구 실행 중 오류가 발생했습니다." }],
    isError: true,
  };
}

function buildServer(env: Env): McpServer {
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
  const server = new McpServer({ name: "geo-trend-radar", version: "1.0.0" });

  server.registerTool(
    "search_articles",
    {
      description:
        "GEO/SEO 트렌드 기사(items 테이블)를 검색해서 기사 상세 내용을 반환합니다. 각 기사는 " +
        "제목/요약/링크뿐 아니라 insight(실무 시사점), detail(본문 기반 세부 브리핑 불릿), " +
        "matched_keywords(이 기사가 수집된 근거 키워드)까지 포함합니다. 날짜 범위, 키워드, " +
        "카테고리, 매체(source)로 필터링할 수 있습니다. 최대 200건까지만 반환하므로 단순 " +
        "개수만 필요하면 count_articles / count_by_source를 쓰세요.",
      inputSchema: z.object({
        ...ARTICLE_FILTER_SHAPE,
        limit: z.number().int().min(1).max(200).optional().describe("최대 반환 건수 (기본 10, 최대 200)"),
      }),
    },
    async (input) => {
      try {
        const results = await searchArticles(supabase, input);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(results.length > 0 ? results : { message: "검색 결과 없음" }),
            },
          ],
        };
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "count_articles",
    {
      description:
        "search_articles와 동일한 필터(키워드/카테고리/날짜 범위/매체)로 조건에 맞는 기사의 " +
        "정확한 총 개수만 반환합니다 (기사 내용은 반환하지 않음).",
      inputSchema: z.object(ARTICLE_FILTER_SHAPE),
    },
    async (input) => {
      try {
        const count = await countArticles(supabase, input);
        return { content: [{ type: "text" as const, text: JSON.stringify({ count }) }] };
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "count_by_source",
    {
      description:
        "search_articles/count_articles와 동일한 필터로 조건에 맞는 기사를 매체(source)별로 " +
        "묶어서 각 매체의 건수를 많은 순으로 반환합니다 (건수 제한 없이 전체 대상 집계).",
      inputSchema: z.object(ARTICLE_FILTER_SHAPE),
    },
    async (input) => {
      try {
        const bySource = await countBySource(supabase, input);
        return { content: [{ type: "text" as const, text: JSON.stringify({ by_source: bySource }) }] };
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "list_digests",
    {
      description: "발행된 주간 다이제스트 목록을 최신순으로 반환합니다 (week, theme, created_at).",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(50).optional().describe("최대 반환 건수 (기본 20, 최대 50)"),
      }),
    },
    async ({ limit }) => {
      try {
        const weeks = await listDigestWeeks(supabase, limit);
        return { content: [{ type: "text" as const, text: JSON.stringify(weeks) }] };
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "get_digest",
    {
      description:
        "특정 주차의 다이제스트 전체 내용을 반환합니다. week를 생략하면 가장 최근 다이제스트를 " +
        "반환합니다. overview/theme는 그 주 전체 요약이고, groups는 카테고리별로 묶은 상세 " +
        "브리핑입니다 - 각 그룹은 category(카테고리명), insight(그 카테고리 전체에 대한 종합 " +
        "코멘트), clusters(같은 카테고리 안에서 세부 주제별로 다시 묶은 소그룹, 예: '업데이트', " +
        "'출시')로 구성되고, 각 cluster.items에 그 세부 주제에 해당하는 기사들의 실제 내용이 " +
        "들어있습니다 - 각 기사는 제목/요약/링크뿐 아니라 insight(실무 시사점), detail(본문 " +
        "기반 세부 브리핑 불릿), matched_keywords까지 포함합니다. '업데이트 그룹의 세부 내용까지 " +
        "알려줘' 같은 질문엔 groups에서 해당 category/cluster를 찾아 그 안의 items의 detail을 " +
        "근거로 답하세요 (summary보다 detail이 더 구체적입니다). headline_items은 그 주 대표 " +
        "기사 id 목록, headline_articles는 그 기사들의 상세 내용입니다.",
      inputSchema: z.object({
        week: z.string().optional().describe("ISO 주차 문자열 (예: '2026-W29'). 생략하면 최신 다이제스트"),
      }),
    },
    async ({ week }) => {
      try {
        const digest = await getDigest(supabase, week);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(digest ?? { message: "해당 주차 다이제스트를 찾을 수 없습니다." }),
            },
          ],
        };
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "get_article",
    {
      description:
        "기사 하나(id로 지정)의 원문 본문(body_text, 수집 시점에 추출한 원문 발췌)을 포함한 " +
        "전체 내용을 반환합니다. search_articles/get_digest의 summary/detail은 이미 LLM이 " +
        "한 번 요약한 결과라, 사용자가 요약에 없는 특정 관점이나 세부 사실을 물어볼 때는 이 " +
        "도구로 원문을 직접 읽고 답하세요. id는 search_articles/get_digest가 반환한 기사의 " +
        "id를 그대로 쓰면 됩니다. 원문이 너무 길면 일부만 잘려 있을 수 있습니다(body_text가 " +
        "null이면 원문 추출에 실패한 기사이니 url로 안내하세요).",
      inputSchema: z.object({
        id: z.number().int().describe("search_articles/get_digest가 반환한 기사의 id"),
      }),
    },
    async ({ id }) => {
      try {
        const article = await getArticleById(supabase, id);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(article ?? { message: "해당 id의 기사를 찾을 수 없습니다." }),
            },
          ],
        };
      } catch (error) {
        return toolError(error);
      }
    }
  );

  return server;
}

function makeVerifier(env: Env): OAuthTokenVerifier {
  return {
    async verifyAccessToken(token: string): Promise<AuthInfo> {
      // 전체 조직이 공유하는 정적 API 키 1개 뿐이라 OAuth 발급자/스코프 체계는 쓰지 않음 -
      // 토큰이 등록된 값과 같은지만 확인 (10년 뒤 만료 - expiresAt 미설정 토큰은
      // bearer-auth 헬퍼가 그 자체로 거부하므로 반드시 채워야 함).
      if (!env.MCP_API_KEY || token !== env.MCP_API_KEY) {
        throw new OAuthError(OAuthErrorCode.InvalidToken, "invalid token");
      }
      return {
        token,
        clientId: "geo-trend-radar-mcp-client",
        scopes: ["mcp"],
        expiresAt: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365 * 10,
      };
    },
  };
}

// 이 Worker는 전용 workers.dev 서브도메인(계정: cnx-aeo, dashboard와 동일 계정)으로만
// 서빙되므로 Host/Origin 모두 그 값 하나로 고정 - wrangler dev 로컬 테스트용 호스트도 허용.
const ALLOWED_HOSTS = ["geo-trend-radar-mcp.cnx-aeo.workers.dev", "localhost", "127.0.0.1"];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const rejected =
      hostHeaderValidationResponse(request, ALLOWED_HOSTS) ?? originValidationResponse(request, ALLOWED_HOSTS);
    if (rejected) return rejected;

    const gate = requireBearerAuth({ verifier: makeVerifier(env) });
    const auth = await gate(request);
    if (auth instanceof Response) return auth;

    const handler = createMcpHandler(() => buildServer(env), { responseMode: "json" });
    return handler.fetch(request, { authInfo: auth });
  },
} satisfies ExportedHandler<Env>;
