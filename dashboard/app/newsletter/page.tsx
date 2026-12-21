import { redirect } from "next/navigation";
import { getLocale } from "@/lib/i18n-server";
import { getAllDigestWeeks } from "@/lib/queries";

// /newsletter는 항상 최신 주차의 상세 뷰로 리다이렉트한다 - 실제 페이지는
// /newsletter/[week]에 있고, 거기서 과거 주차도 그대로 열람할 수 있다.
export default async function NewsletterPage() {
  const [weeks, locale] = await Promise.all([getAllDigestWeeks(), getLocale()]);

  if (weeks.length === 0) {
    return (
      <p className="text-neutral-500 dark:text-neutral-400">
        {locale === "en"
          ? "No digest has been published yet. It will appear here once the first weekly batch runs."
          : "아직 발행된 다이제스트가 없습니다. 첫 주간 배치가 실행되면 여기에 표시됩니다."}
      </p>
    );
  }

  redirect(`/newsletter/${weeks[0]}`);
}
