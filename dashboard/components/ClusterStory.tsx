import { pick, t, type Locale } from "@/lib/i18n";
import type { ClusterStory as ClusterStoryType, ClusterStorySectionKey, Item } from "@/lib/types";

const SECTION_HEADING_KEY: Record<ClusterStorySectionKey, Parameters<typeof t>[1]> = {
  what_happened: "newsSectionWhatHappened",
  confirmed_scope: "newsSectionConfirmedScope",
  seo_geo_impact: "newsSectionSeoGeoImpact",
  weekly_check: "newsSectionWeeklyCheck",
};

export default function ClusterStory({
  story,
  itemsById,
  locale,
}: {
  story: ClusterStoryType;
  itemsById: Map<number, Item>;
  locale: Locale;
}) {
  // 섹션 전체를 훑어 처음 등장하는 순서대로 번호를 매긴다 - 섹션마다 따로 매기면 같은
  // 기사가 섹션마다 다른 번호를 받아 헷갈리므로, 스토리 전체 기준 번호 하나로 통일한다.
  const orderedIds: number[] = [];
  for (const s of story.sections) {
    for (const id of s.item_ids) {
      if (!orderedIds.includes(id)) orderedIds.push(id);
    }
  }
  const numberOf = new Map(orderedIds.map((id, i) => [id, i + 1]));
  const headline = pick(locale, story.headline, story.headline_en);

  return (
    <div>
      {headline && (
        <p className="text-base leading-snug font-semibold text-neutral-900 dark:text-neutral-100">
          {headline}
        </p>
      )}
      <div className="mt-3 space-y-4">
        {story.sections.map((s, i) => {
          const nums = [...new Set(s.item_ids)]
            .map((id) => numberOf.get(id))
            .filter((n): n is number => n != null)
            .sort((a, b) => a - b);
          return (
            <div key={i}>
              <h4 className="text-xs font-semibold tracking-wide text-indigo-500 dark:text-indigo-400">
                {pick(locale, s.heading, s.heading_en) || t(locale, SECTION_HEADING_KEY[s.key])}
              </h4>
              <p className="mt-1 text-[15px] leading-relaxed text-neutral-800 dark:text-neutral-200">
                {pick(locale, s.text, s.text_en)}
                {nums.length > 0 && (
                  <sup className="ml-1 space-x-0.5">
                    {nums.map((n) => (
                      <a
                        key={n}
                        href={`#ref-${n}`}
                        className="text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        [{n}]
                      </a>
                    ))}
                  </sup>
                )}
              </p>
            </div>
          );
        })}
      </div>

      {orderedIds.length > 0 && (
        <div className="mt-4 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <h4 className="text-xs font-semibold text-neutral-400 dark:text-neutral-500">
            {t(locale, "newsReferencesHeading")}
          </h4>
          <ol className="mt-1.5 space-y-1 text-xs text-neutral-500 dark:text-neutral-400">
            {orderedIds.map((id) => {
              const item = itemsById.get(id);
              const n = numberOf.get(id);
              if (!item || n == null) return null;
              return (
                <li key={id} id={`ref-${n}`} className="scroll-mt-20">
                  [{n}]{" "}
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                  >
                    {item.title}
                  </a>
                  {item.source && <span className="ml-1 opacity-70">· {item.source}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
