"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";

export default function NavLinks({ locale }: { locale: Locale }) {
  const pathname = usePathname();

  const LINKS = [
    { href: "/", label: t(locale, "navDigest") },
    { href: "/newsletter", label: t(locale, "navNewsletter") },
    { href: "/news", label: t(locale, "navNews") },
    { href: "/search", label: t(locale, "navSearch") },
    { href: "/stats", label: t(locale, "navStats") },
    { href: "/ai-usage", label: t(locale, "navAiUsage") },
    { href: "/requests", label: t(locale, "navRequests") },
    // 챗봇은 잠시 대시보드에서만 숨김 (삭제 아님) - 사용자 요청. 라우트(/chatbot)와
    // 코드는 그대로 두고, 네비게이션 진입점만 뺀다.
    { href: "/mypage", label: t(locale, "navMypage") },
  ];

  return (
    <nav className="flex gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800">
      {LINKS.map(({ href, label }) => {
        // "/news"가 "/newsletter"의 접두사라 startsWith만 쓰면 둘 다 active가 돼버린다 -
        // 정확히 그 경로이거나 그 경로 + "/"로 시작할 때만 active로 본다.
        const active =
          href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
              active
                ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-neutral-100"
                : href === "/stats"
                  ? "text-indigo-600 hover:bg-white/60 dark:text-indigo-400 dark:hover:bg-neutral-700/60"
                  : "text-neutral-500 hover:bg-white/60 dark:text-neutral-400 dark:hover:bg-neutral-700/60"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
