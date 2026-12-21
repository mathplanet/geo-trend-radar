"""Supabase 저장 레이어 (collect.py, summarize.py 공유).

3단계: 로컬 data/items.json -> Supabase 전환 (BUILD-GUIDE.md 3단계).
쓰기는 service_role 키만 사용 (원칙: 쓰기는 GitHub Actions에만, 대시보드는 anon 읽기 전용).
"""
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client

# Windows 콘솔 기본 코드페이지(cp949)가 이모지/특수문자에서 죽는 것을 방지
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

_client = None


def get_client():
    global _client
    if _client is None:
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        _client = create_client(url, key)
    return _client


def count_items():
    resp = get_client().table("items").select("id", count="exact").limit(1).execute()
    return resp.count


def get_last_collected_at():
    """DB에 저장된 가장 최근 collected_at. 행이 없으면 None (최초 실행)."""
    resp = (
        get_client()
        .table("items")
        .select("collected_at")
        .order("collected_at", desc=True)
        .limit(1)
        .execute()
    )
    if not resp.data:
        return None
    ts = resp.data[0]["collected_at"]
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def upsert_items(items):
    """url_hash UNIQUE 제약 기반 upsert. summary/cluster/insight/relevant는 payload에서 빠져있어야
    (즉 이 함수 호출 시 items에 그 키들을 넣지 않아야) 재수집 시 기존 요약 결과를 덮어쓰지 않는다."""
    if not items:
        return
    get_client().table("items").upsert(items, on_conflict="url_hash").execute()


def fetch_all_items():
    """PostgREST 기본 응답 한도(최대 1000행)에 걸리면 조용히 일부가 잘려나가 다이제스트
    빌드/요약/번역 대상에서 누락된다 (실제로 1029건 중 29건이 이렇게 빠졌었음) - 페이지
    단위로 끝까지 읽어온다."""
    client = get_client()
    page_size = 1000
    all_rows = []
    start = 0
    while True:
        resp = (
            client.table("items")
            .select("*")
            .range(start, start + page_size - 1)
            .execute()
        )
        rows = resp.data
        all_rows.extend(rows)
        if len(rows) < page_size:
            break
        start += page_size
    return all_rows


def update_item_summary(
    item_id, summary, cluster, insight, relevant,
    summary_en=None, cluster_en=None, insight_en=None,
    detail=None, detail_en=None,
):
    get_client().table("items").update({
        "summary": summary,
        "cluster": cluster,
        "insight": insight,
        "relevant": relevant,
        "summary_en": summary_en,
        "cluster_en": cluster_en,
        "insight_en": insight_en,
        "detail": detail,
        "detail_en": detail_en,
    }).eq("id", item_id).execute()


def update_item_cluster(item_id, cluster, cluster_en=None):
    get_client().table("items").update(
        {"cluster": cluster, "cluster_en": cluster_en}
    ).eq("id", item_id).execute()


def upsert_digest(
    week, headline_item_ids, overview, category_insights=None, overview_points=None, theme=None,
    overview_en=None, category_insights_en=None, overview_points_en=None, theme_en=None,
    cluster_stories=None,
):
    """week UNIQUE 제약 기반 upsert. 같은 주에 여러 번 실행돼도 digests에 중복 행이 쌓이지 않는다.
    overview_points: [{"text": str, "item_ids": [int, ...]}, ...] - 대시보드가 불릿마다 근거 글
    링크를 보여줄 때 씀. overview(평문)는 이 필드가 없는 예전 소비자를 위한 폴백으로 계속 채움.
    theme: 이번 주를 관통하는 한 문장 요약.
    *_en: 위 필드들의 영문 버전 (영어 대시보드용).
    created_at을 매번 현재 시각으로 명시해서 보낸다 - DB 기본값은 최초 insert에만 찍히고
    기존 행 업데이트(같은 주 재실행)에는 안 바뀌는데, notify_teams.py는 이 값으로 "방금 새로
    만들어진 다이제스트인지"를 판단한다(FRESHNESS_HOURS). 명시적으로 갱신 안 하면 과거에
    만들어진 주를 다시 손봐도 오래된 것으로 보여 알림이 조용히 스킵된다 - 대시보드는 이
    컬럼을 표시에 쓰지 않으므로 "최초 생성 시각"에서 "최근 upsert 시각"으로 의미가 바뀌어도
    안전하다.
    cluster_stories: {"<클러스터명(한글)>": {"headline": str, "headline_en": str,
    "sections": [{"key": str, "heading": str, "heading_en": str, "text": str, "text_en": str,
    "item_ids": [int, ...]}, ...]}, ...} - 기사 2건 이상인 클러스터를 종합해 쓴 뉴스 기사.
    key는 무슨 일/확인된 범위/SEO 영향/이번 주 점검 4개 고정 순서(CLUSTER_STORY_SECTION_KEYS)이지만
    heading은 그 key 이름이 아니라 실제 내용을 요약하는 구체적 소제목이다. category_insights_en과
    달리 언어별 컬럼을 나누지 않고 각 항목 안에 text/text_en을 같이 담는다(overview_points와 동일 패턴)."""
    get_client().table("digests").upsert({
        "week": week,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "headline_items": headline_item_ids,
        "overview": overview,
        "category_insights": category_insights or {},
        "overview_points": overview_points or [],
        "theme": theme,
        "overview_en": overview_en,
        "category_insights_en": category_insights_en or {},
        "overview_points_en": overview_points_en or [],
        "theme_en": theme_en,
        "cluster_stories": cluster_stories or {},
    }, on_conflict="week").execute()


def upsert_ai_usage(rows):
    """(week, provider) UNIQUE 제약 기반 upsert. rows: [{week, provider, total_tokens, share_pct}, ...]"""
    if not rows:
        return
    get_client().table("ai_usage").upsert(rows, on_conflict="week,provider").execute()


def replace_active_models(provider_slugs, rows):
    """provider_slugs 범위의 기존 행을 전부 지우고 rows로 교체한다 (단종/개명된 모델이 안 남게)."""
    client = get_client()
    client.table("ai_active_models").delete().in_("provider", list(provider_slugs)).execute()
    if rows:
        client.table("ai_active_models").insert(rows).execute()


def within_window(item, days):
    """published_at(피드 제공, 가끔 부정확/오래됨)나 collected_at(우리가 기록, 항상 신뢰 가능)
    둘 중 하나라도 최근 N일 이내면 포함시킨다. published_at만 믿으면 피드가 잘못된 날짜를 주는
    글이 영원히 요약 대상에서 빠지는 문제가 있었음 (ISSUES.md 참고)."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    for key in ("published_at", "collected_at"):
        ts = item.get(key)
        if not ts:
            continue
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if dt >= cutoff:
            return True
    return False


def current_week_range(grace_hours=12):
    """이번 주 [월요일 00:00, 일요일 23:59:59] UTC 범위.
    대시보드(queries.ts의 isoWeekToRange)와 동일한 규칙.

    grace_hours: 예약 실행(cron)이 지연되어 주 경계(월요일 00:00 UTC)를 넘겨 도는 경우를
    대비한 유예 시간. publish.yml은 일요일 23:00 UTC에 도는 걸 전제로 "막 끝난 주"를
    다이제스트 대상으로 잡는데, 지연되어 월요일 새벽에 실제로 돌면 보정 없이는 "이번 주"가
    방금 막 시작해 아직 데이터가 없는 새 주로 계산되어 다이제스트가 통째로 스킵된다
    (2026-W38 발행 때 1시간 48분 지연으로 실제로 이 문제가 발생함). 자정 이후 grace_hours
    이내는 여전히 "막 끝난 지난 주"로 취급해 이를 막는다."""
    now = datetime.now(timezone.utc) - timedelta(hours=grace_hours)
    monday = (now - timedelta(days=now.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    sunday = monday + timedelta(days=6, hours=23, minutes=59, seconds=59)
    return monday, sunday


def recent_cluster_labels(items, exclude_ids, weeks=6):
    """최근 N주 동안 실제로 쓰인 클러스터 라벨(ko->en) 목록. build_clusters()가 이번 주
    재배정 시 참고해서 같은 주제에 매번 새 표현을 짓지 않고 기존 라벨을 재사용하게 한다
    (그래야 /stats의 "지속되는 주제"가 문구 차이로 끊기지 않고 누적됨).
    exclude_ids: 이번 주 재배정 대상 글 id - 자기 자신의 기존 라벨을 "참고용 기존 라벨"로
    되먹이면 의미가 없으므로 제외."""
    cutoff = datetime.now(timezone.utc) - timedelta(weeks=weeks)
    labels = {}
    for item in items:
        if item["id"] in exclude_ids or not item.get("cluster"):
            continue
        ts = item.get("published_at") or item.get("collected_at")
        if not ts:
            continue
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if dt >= cutoff:
            labels[item["cluster"]] = item.get("cluster_en")
    return labels


def within_current_week(item):
    """다이제스트에 다른 주의 글이 섞이는 것을 막기 위한 엄격한 필터.
    --days 롤링 윈도우는 정확한 주 경계와 어긋날 수 있어(예: --days 30으로 재실행하면
    지난 주 글까지 이번 주 다이제스트에 섞임), 다이제스트 대상 선정에는 이 함수를 쓴다.

    대시보드(queries.ts의 getItemsForWeek)와 동일하게 published_at을 우선하고, 없을 때만
    collected_at으로 대체한다. 예전엔 "둘 중 하나라도 범위에 들면 포함"이었는데, 그러면
    발행일은 지난 주인데 수집만 이번 주에 늦게 됐다는 이유로 다이제스트(Python)엔 실리지만
    대시보드 주차별 조회(published_at 우선, TS)엔 안 잡히는 불일치가 있었음."""
    start, end = current_week_range()
    ts = item.get("published_at") or item.get("collected_at")
    if not ts:
        return False
    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    return start <= dt <= end
