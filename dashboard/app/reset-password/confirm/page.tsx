"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { LOCALE_COOKIE, t, type Locale } from "@/lib/i18n";

function readLocale(): Locale {
  const match = document.cookie.match(new RegExp(`${LOCALE_COOKIE}=([^;]+)`));
  return match?.[1] === "en" ? "en" : "ko";
}

export default function ResetPasswordConfirmPage() {
  const router = useRouter();
  const [locale] = useState<Locale>(() => (typeof document === "undefined" ? "ko" : readLocale()));

  useEffect(() => {
    // 기본(커스텀 SMTP 미설정) Reset Password 템플릿은 {{ .ConfirmationURL }}을 쓰는데,
    // 이건 GoTrue가 토큰을 검증한 뒤 세션을 URL 해시(#access_token=...&type=recovery)로
    // 돌려주는 구형 implicit 플로우다. 해시 프래그먼트는 서버로 전송되지 않아 Route
    // Handler에서는 절대 읽을 수 없으므로(이전 구현의 버그), 클라이언트에서 직접
    // 파싱해 세션을 확정지어야 한다.
    const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const type = params.get("type");

    if (type !== "recovery" || !accessToken || !refreshToken) {
      router.replace("/reset-password");
      return;
    }

    supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }).then(() => {
      // setSession이 쿠키(@supabase/ssr)에 세션을 기록하므로, 이어지는 /reset-password
      // 서버 컴포넌트가 getSessionProfile()로 이 세션을 읽을 수 있다.
      router.replace("/reset-password");
    });
  }, [router]);

  return (
    <div className="mx-auto max-w-sm text-center text-sm text-neutral-500 dark:text-neutral-400">
      {t(locale, "resetPasswordVerifying")}
    </div>
  );
}
