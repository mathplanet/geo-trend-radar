import { createClient } from "@/lib/supabase-server";
import type { Profile } from "@/lib/types";

/** proxy.ts(Next 16 Proxy)는 Node.js 런타임 전용이고 @opennextjs/cloudflare@1.20.1이
 * Node.js 미들웨어를 지원하지 않아 (cf:preview에서 "Node.js middleware is not
 * currently supported" 빌드 에러로 확인됨) 중앙 게이트를 둘 수 없다. 그래서 /requests,
 * /chatbot, /admin, /api/chat 각자가 이 헬퍼로 직접 세션/승인 상태를 확인한다. */
export async function getSessionProfile() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return { supabase, user: null, profile: null as Profile | null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return { supabase, user, profile: profile as Profile | null };
}
