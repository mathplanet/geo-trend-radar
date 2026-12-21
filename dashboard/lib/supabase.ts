import { createBrowserClient } from "@supabase/ssr";

/** 클라이언트 컴포넌트용 anon 브라우저 클라이언트. 세션은 쿠키 기반(@supabase/ssr)이라
 * 서버(Proxy/Server Component)와 로그인 상태를 공유한다. */
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
