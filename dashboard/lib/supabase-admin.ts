import { createClient } from "@supabase/supabase-js";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** 서버 전용(Server Action) - service_role 키를 쓰므로 "use client" 컴포넌트에서
 * import하면 절대 안 된다 (lib/supabase-server.ts와 동일한 이유로 주의).
 *
 * service_role 키 전용 - 이 프로젝트의 "쓰기는 GitHub Actions에만, 대시보드는 anon
 * 읽기 전용" 원칙에서 유일하게 벗어나는 지점이다 (src/store.py 모듈 docstring 참고).
 * RLS를 완전히 우회하므로 관리자 비밀번호 초기화처럼 anon 키로는 절대 할 수 없는
 * auth.admin.* 호출에만 한정해서 쓸 것 - 일반 테이블 읽기/쓰기에는 쓰지 않는다.
 * 호출하는 쪽에서 반드시 먼저 getSessionProfile()로 role === "admin"을 확인해야 한다. */
export function createAdminClient() {
  const { env } = getCloudflareContext();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY가 설정되지 않았습니다.");

  // URL은 비밀값이 아니라 빌드 시 인라인되는 NEXT_PUBLIC_* 값이라 다른 Supabase
  // 클라이언트들(lib/supabase.ts, lib/supabase-server.ts)과 동일하게 process.env로 읽는다.
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
