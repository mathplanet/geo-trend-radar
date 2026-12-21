import type { ReactNode } from "react";
import Link from "next/link";
import { pick, t, type Locale } from "@/lib/i18n";
import type { Item } from "@/lib/types";
import BulletList, { parseBulletLines } from "./BulletList";
import CopyButton from "./CopyButton";
import FavoriteButton from "./FavoriteButton";
import AnthropicIcon from "./icons/AnthropicIcon";
import BingIcon from "./icons/BingIcon";
import GoogleIcon from "./icons/GoogleIcon";
import MetaIcon from "./icons/MetaIcon";
import OpenAiIcon from "./icons/OpenAiIcon";
import RedditIcon from "./icons/RedditIcon";
import { SCORE_EXPLANATION, getScoreBand } from "@/lib/score";

/** 소스명으로 키를 잡는다 - 로고가 단순·인지도 높은 몇 개(원출처 신호가 큰 곳들)만 넣고
 * 나머지는 "공식/매체" 텍스트 배지로 충분하다고 판단해 일부러 안 넣음 (아이콘 난립 방지).
 * 새로 추가하고 싶은 소스가 생기면 여기 항목만 추가하면 됨. */
const SOURCE_ICONS: Record<string, ReactNode> = {
  "Reddit r/SEO": <RedditIcon />,
  "Google Search Central Blog": <GoogleIcon />,
  "Google Search Product Blog": <GoogleIcon />,
  "Google DeepMind Blog": <GoogleIcon />,
  "OpenAI News": <OpenAiIcon />,
  "Anthropic News": <AnthropicIcon />,
  "Bing Webmaster Blog": <BingIcon />,
  "Meta Newsroom": <MetaIcon />,
};

/** 공식/매체는 "기본값"이라 눈에 덜 띄는 회색으로, 커뮤니티(검증 안 된 개인 의견)만
 * amber로 튀게 - 셋 다 색을 강하게 주면 카드 왼쪽 테두리(관련도 점수)랑 헷갈림. */
const SOURCE_TYPE_LABELS: Record<string, { labelKey: "official" | "media" | "community"; className: string }> = {
  official: {
    labelKey: "official",
    className: "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400",
  },
  trade: {
    labelKey: "media",
    className: "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400",
  },
  community: {
    labelKey: "community",
    className: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  },
};

export function formatDate(ts: string | null, locale: Locale = "ko"): string {
  if (!ts) return "-";
  // timeZone을 명시하지 않으면 서버(빌드 시점)와 브라우저(사용자 로컬)가 서로 다른
  // 타임존으로 계산해 결과 문자열이 달라져 하이드레이션 불일치(React #418)가 났었음.
  return new Date(ts).toLocaleDateString(locale === "en" ? "en-US" : "ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Seoul",
  });
}

/** 클라이언트 자료에 바로 붙여넣기 좋은 형태로 정리 (제목 → 요약 불릿 → 시사점 → 출처). */
function buildCopyText(item: Item, locale: Locale): string {
  const summary = pick(locale, item.summary, item.summary_en);
  const insight = pick(locale, item.insight, item.insight_en);
  const lines = [item.title];
  if (summary) {
    lines.push(...parseBulletLines(summary).map((line) => `- ${line}`));
  }
  if (insight) {
    lines.push(`→ ${insight}`);
  }
  lines.push(`(${t(locale, "source")}: ${item.source ?? t(locale, "unknownSource")}, ${item.url})`);
  return lines.join("\n");
}

type RelatedRef = { id: number; title: string };

export default function ItemCard({
  item,
  locale = "ko",
  showBodyExcerpt = false,
  newsletterHref,
  relatedItems,
  prevItem,
  nextItem,
}: {
  item: Item;
  locale?: Locale;
  /** 뉴스레터(상세) 화면에서만 켜는 옵션 - 다이제스트(CategoryExplorer)는 안 넘기므로
   * 영향 없음. body_text(수집 단계에서 추출한 원문 발췌)가 있을 때만 실제로 보인다. */
  showBodyExcerpt?: boolean;
  /** 다이제스트에서만 넘기는 옵션 - 넘기면 카드 오른쪽 아래에 "상세 보기" 버튼이 생겨
   * 뉴스레터(/newsletter/[week])의 같은 기사 위치로 이동한다. */
  newsletterHref?: string;
  /** 뉴스레터 전용 - 같은 주차 내 matched_keywords가 겹치는(다른 클러스터) 기사들.
   * showBodyExcerpt가 꺼져있으면(다이제스트) 넘겨도 무시된다. */
  relatedItems?: RelatedRef[];
  /** 뉴스레터 전용 - 같은 클러스터 안에서 이 기사 바로 앞/뒤 기사 (없으면 null/undefined). */
  prevItem?: RelatedRef | null;
  nextItem?: RelatedRef | null;
}) {
  const band = getScoreBand(item.relevance_score, locale);
  const summary = pick(locale, item.summary, item.summary_en);
  const detail = pick(locale, item.detail, item.detail_en);
  const insight = pick(locale, item.insight, item.insight_en);
  // 뉴스레터(상세) 화면에서는 요약(summary)과 상세 브리핑(detail)을 따로 나눠 보여주지 않고
  // 하나로 합쳐서 더 자세한 단일 목록으로 보여준다 - 다이제스트는 summary만 그대로 유지.
  const displayText = showBodyExcerpt ? [summary, detail].filter(Boolean).join("\n") : summary;

  return (
    <article
      className={`group rounded-xl border border-l-4 border-neutral-200 bg-white p-4 transition-shadow hover:shadow-md dark:border-neutral-800 ${band.borderClass} dark:bg-neutral-900`}
    >
      <div className="flex items-start justify-between gap-3">
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer"
          className="font-semibold leading-snug text-neutral-900 underline-offset-2 group-hover:underline dark:text-neutral-100"
        >
          {item.title}
        </a>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${band.badgeClass}`}
          title={`${locale === "en" ? "Relevance score" : "관련도 점수"} ${item.relevance_score ?? "-"} — ${band.label}. ${SCORE_EXPLANATION[locale]}`}
        >
          {band.label} · {item.relevance_score ?? "-"}
        </span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
          {item.source && SOURCE_ICONS[item.source]}
          {item.source ?? t(locale, "unknownSource")}
          {item.source_type && SOURCE_TYPE_LABELS[item.source_type] && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${SOURCE_TYPE_LABELS[item.source_type].className}`}
            >
              {t(locale, SOURCE_TYPE_LABELS[item.source_type].labelKey)}
            </span>
          )}
          <span>· {formatDate(item.published_at ?? item.collected_at, locale)}</span>
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <FavoriteButton itemId={item.id} />
          <CopyButton text={buildCopyText(item, locale)} locale={locale} />
        </div>
      </div>
      {showBodyExcerpt && insight && (
        <p className="mt-2.5 rounded-lg border-l-2 border-amber-400 bg-amber-50/60 px-3 py-2 text-sm leading-relaxed text-neutral-700 dark:border-amber-500 dark:bg-amber-950/20 dark:text-neutral-300">
          <span className="font-semibold text-amber-700 dark:text-amber-400">
            {t(locale, "insightHeading")}
          </span>{" "}
          {insight}
        </p>
      )}
      {showBodyExcerpt && item.matched_keywords && item.matched_keywords.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {item.matched_keywords.map((kw) => (
            <span
              key={kw}
              className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
            >
              {kw}
            </span>
          ))}
        </div>
      )}
      {displayText && (
        <>
          <BulletList
            text={displayText}
            className="mt-2.5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300"
          />
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-xs text-neutral-400 underline-offset-2 hover:text-neutral-600 hover:underline dark:text-neutral-500 dark:hover:text-neutral-300"
          >
            {locale === "en"
              ? `View original at ${item.source ?? t(locale, "unknownSource")} ↗`
              : `${item.source ?? "출처 미상"}에서 원문 보기 ↗`}
          </a>
        </>
      )}
      {newsletterHref && !showBodyExcerpt && (
        <div className="mt-2.5 flex justify-end">
          <Link
            href={newsletterHref}
            className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
          >
            {t(locale, "viewDetailButton")} →
          </Link>
        </div>
      )}
      {showBodyExcerpt && relatedItems && relatedItems.length > 0 && (
        <div className="mt-3 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
          <p className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
            {t(locale, "relatedItemsHeading")}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {relatedItems.map((ref) => (
              <a
                key={ref.id}
                href={`#item-${ref.id}`}
                className="max-w-[220px] truncate rounded-full bg-neutral-100 px-2.5 py-1 text-xs text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                title={ref.title}
              >
                {ref.title}
              </a>
            ))}
          </div>
        </div>
      )}
      {showBodyExcerpt && (prevItem || nextItem) && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-xs dark:border-neutral-800">
          {prevItem ? (
            <a
              href={`#item-${prevItem.id}`}
              className="max-w-[48%] truncate text-neutral-500 underline-offset-2 hover:text-neutral-700 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
              title={prevItem.title}
            >
              ← {prevItem.title}
            </a>
          ) : (
            <span />
          )}
          {nextItem ? (
            <a
              href={`#item-${nextItem.id}`}
              className="max-w-[48%] truncate text-right text-neutral-500 underline-offset-2 hover:text-neutral-700 hover:underline dark:text-neutral-400 dark:hover:text-neutral-200"
              title={nextItem.title}
            >
              {nextItem.title} →
            </a>
          ) : (
            <span />
          )}
        </div>
      )}
    </article>
  );
}
