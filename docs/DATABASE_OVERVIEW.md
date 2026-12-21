# GEO Trend Radar — DB 쉽게 보기

`docs/REFERENCE.md` §5의 SQL이 너무 빽빽해서 보기 힘들 때 참고하는 **쉬운 설명판**입니다.
정확한 컬럼/제약조건이 필요하면 REFERENCE.md가 정본이고, 이 문서는 "이게 뭐 하는 테이블이야?"를
빠르게 파악하기 위한 용도예요.

## 한눈에 그림

```mermaid
erDiagram
    SOURCES ||--o{ ITEMS : "수집 출처"
    ITEMS ||--o{ DIGESTS : "주간 다이제스트에 묶임"
    ITEMS ||--o{ FAVORITES : "즐겨찾기 대상"
    PROFILES ||--o{ REQUESTS : "작성"
    PROFILES ||--o{ CHAT_MESSAGES : "대화"
    PROFILES ||--o{ FAVORITES : "즐겨찾기한 사람"
```

가운데 핵심은 **`items`**(수집된 기사 하나하나)예요. 나머지 테이블은 전부 이 `items`를
"어떻게 묶어서 보여줄지"(digests), "누가 저장해뒀는지"(favorites), "AI가 이걸 근거로 뭐라고
답했는지"(chat_messages) 같은 걸 다루는 보조 테이블이에요.

## 테이블별 설명

### 1. `items` — 수집된 기사 하나하나 (제일 중요)
RSS/커뮤니티에서 긁어온 글 한 건 = 행 하나.

| 필드 | 쉬운 설명 |
|---|---|
| `title`, `url`, `source` | 제목, 링크, 어디서 왔는지 |
| `url_hash` | 같은 기사 중복 저장 방지용 (url을 해시한 값, **중복이면 안 됨**) |
| `published_at` | 원문이 실제로 올라온 날짜 |
| `matched_keywords`, `relevance_score` | 이 글이 어떤 키워드에 걸려서 점수가 몇 점인지 (키워드 목록은 `keywords.yaml`) |
| `categories` | 대시보드 탭 분류 (한 글이 여러 탭에 동시에 속할 수 있음) |
| `body_text` | 원문 본문 발췌 (최대 12,000자, 수집 단계에서 자동 추출) |
| `summary` / `summary_en` | Claude가 만든 3줄 요약 (한/영) |
| `detail` / `detail_en` | `summary`보다 훨씬 자세한 세부 브리핑 불릿 (본문 기반) |
| `insight` / `insight_en` | "그래서 우리한테 뭘 의미하는지" 한 줄 코멘트 |
| `cluster` / `cluster_en` | 같은 주 안에서 비슷한 소재끼리 묶는 소제목 |
| `relevant` | Claude가 다시 봤을 때 "사실 노이즈였다"고 판단하면 `false` |

**누가 채우나**: `source`~`categories`까지는 `collect.py`(매일/격일 수집)가, `summary`부터는
`summarize.py`(주 1회 배치)가 채웁니다. 그래서 수집 직후엔 요약 관련 필드가 전부 비어있다가
주간 배치가 돌면 채워지는 식이에요.

### 2. `digests` — 주간 다이제스트 (한 주 = 행 하나)
그 주의 `items`를 모아서 만든 "이번 주 요약" 한 장.

| 필드 | 쉬운 설명 |
|---|---|
| `week` | `'2026-W50'` 형식, 이 값이 유니크해서 같은 주는 한 번만 발행됨 |
| `theme` / `theme_en` | 이번 주를 관통하는 한 문장 |
| `overview_points` | 전체 총평 불릿들 - 불릿마다 근거가 된 `items.id` 목록을 같이 들고 있음 |
| `category_insights` / `_en` | 카테고리(탭)별 종합 코멘트 (`{"AI 검색 플랫폼": "...", ...}` 형태) |
| `headline_items` | 이번 주 대표 기사로 뽑힌 `items.id` 목록 |

### 3. `requests` — 요청 게시판 글
팀원이 "이런 기능/소스 추가해줘" 하고 남기는 글.

| 필드 | 쉬운 설명 |
|---|---|
| `content` | 글 내용 |
| `author` | 작성 당시 표시 이름 (화면에 그대로 보여주는 용도) |
| `author_id` | 실제 작성자 계정 (로그인 전 옛날 글은 `null` - 주인 없는 글 취급) |
| `status` | `요청` → `진행 중` → `완료` |

로그인 + 관리자 승인된 사람만 쓸 수 있고, 수정/삭제는 본인 글이거나 관리자만 가능해요.

### 4. `profiles` — 계정 (가입 승인 상태)
Supabase 로그인 계정(`auth.users`)에 붙는 우리 서비스만의 추가 정보.

| 필드 | 쉬운 설명 |
|---|---|
| `status` | `pending`(승인 대기) → `approved`(승인됨) / `rejected` |
| `role` | `user` / `admin` - 관리자만 `/admin`에서 승인 처리 가능 |
| `chat_cleared_at` | 본인이 "대화 초기화" 누른 시각 (실제로 지우진 않고, 이 시각 이후 것만 본인에게 보여줌) |

가입하면 자동으로 `pending` 상태 프로필이 생기고, 관리자가 승인해야 챗봇/요청 게시판을 쓸 수
있어요. 다이제스트/통계/검색 등 나머지 페이지는 로그인 없이 누구나 볼 수 있습니다.

### 5. `chat_messages` — 챗봇 대화 기록
사용자별로 쌓이는 챗봇 대화 로그 (user/assistant 턴마다 한 행).

| 필드 | 쉬운 설명 |
|---|---|
| `role` | `user`(질문) / `assistant`(답변) |
| `sources` | assistant 답변이 근거로 쓴 기사들 스냅샷 (제목/출처/링크) |

"대화 초기화"를 눌러도 이 행들은 안 지워지고, `profiles.chat_cleared_at` 기준으로 화면에서만
숨겨져요 (관리자는 초기화 이전 기록도 계속 볼 수 있음 - 감사 기록 보존 목적).

### 6. `favorites` — 즐겨찾기
로그인 사용자가 다이제스트/검색 화면에서 별표 누른 기사. `(user_id, item_id)` 조합이 곧
기본키라, 같은 기사를 두 번 즐겨찾기할 수 없어요.

### 7. `ai_usage` / `ai_active_models` — AI 사용량 통계 (`/ai-usage` 페이지용)
- `ai_usage`: 주차별·제공사(Anthropic/OpenAI 등)별 토큰 사용 비중.
- `ai_active_models`: 현재 활성 모델 목록 + 스펙(컨텍스트 길이, 가격 등). 둘 다 매주
  `collect_ai_usage.py`가 채우고, 화면에선 읽기만 합니다.

### 8. `sources` — 수집 출처 목록
지금은 DB 테이블보다 레포의 `sources.yaml`이 실제 기준(source of truth)이고, 이 테이블은
화면 표시용 보조 역할이에요.

## 접근 권한 요약

| 누가 | 뭘 할 수 있나 |
|---|---|
| 로그인 안 한 누구나 | 다이제스트 / 뉴스레터 / 통계 / AI사용량 / 검색 - 전부 읽기만 가능 |
| 로그인했지만 승인 대기(`pending`) | 위 공개 페이지까지만, 챗봇·요청 게시판은 `/pending`으로 막힘 |
| 승인된(`approved`) 사용자 | 챗봇 사용, 요청 게시판 글쓰기(본인 글만 수정/삭제), 즐겨찾기 |
| 관리자(`admin`) | 위 전부 + `/admin`에서 가입 승인, 남의 요청 글/챗봇 기록도 열람·수정 |

내부적으로는 전부 **anon 키**로 동작하고(관리자 승인도 포함), DB를 직접 건드릴 수 있는
`service_role` 키는 `ai_usage`/`ai_active_models`를 채우는 주간 배치 스크립트 말고는 아무데도
안 씁니다.
