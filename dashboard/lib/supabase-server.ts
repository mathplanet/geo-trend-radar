import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

/** 서버 컴포넌트/Route Handler/Server Action 전용 - next/headers를 쓰므로
 * "use client" 컴포넌트에서 import하면 빌드가 깨진다 (lib/i18n-server.ts와 동일 패턴). */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component에서 호출되면 쓰기가 막힘(정상) - proxy.ts가
            // 매 요청마다 세션을 갱신해주므로 여기서 못 써도 문제 없음.
          }
        },
      },
    }
  );
}
