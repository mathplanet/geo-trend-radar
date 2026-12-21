"""GEO Trend Radar - 2단계: 요약 -> 클러스터링 -> 헤드라인 선정

BUILD-GUIDE.md 2단계 / REQUIREMENTS.md FR-6 구현.
3단계 전환: 입력/출력 모두 Supabase (items, digests 테이블).

모델 전략 (REQUIREMENTS.md D-3):
- 건별 요약/관련도 재평가: 저가 모델(Haiku)
- 헤드라인 선정/종합 총평: 상위 모델
언어 (D-1): 원제목은 영문 유지, 요약/시사점은 한글.
"""
import argparse
import json
import os
import sys
from collections import defaultdict
from datetime import datetime, timezone

import anthropic

from store import (
    fetch_all_items,
    recent_cluster_labels,
    update_item_cluster,
    update_item_summary,
    upsert_digest,
    within_current_week,
    within_window,
)

PER_ITEM_MODEL = "claude-haiku-5-5"
DIGEST_MODEL = "claude-sonnet-5-5"

PER_ITEM_SYSTEM = """당신은 GEO/SEO 컨설팅 팀을 위한 리서치 어시스턴트입니다.
주어진 글의 제목과 원문(본문 전체 또는 피드 발췌)만 보고 아래 JSON 형식으로만 답하세요. 다른 텍스트는 출력하지 마세요.

{"relevant": true|false, "summary": "핵심 사실 3개 (줄바꿈으로 구분, 한글)", "summary_en": "summary와 동일한 내용의 영문 버전 (불릿 3개, 줄바꿈 구분)", "cluster": "주제 분류 (한글, 1~3단어)", "cluster_en": "cluster의 영문 버전 (1~3단어)", "insight": "컨설턴트가 클라이언트에게 전달할 실무 시사점 (한글, 1~2문장)", "insight_en": "insight의 영문 버전 (1~2문장)", "detail": "본문에서 뽑아낸 세부 브리핑 (줄바꿈으로 구분된 불릿 4~6개, 한글)", "detail_en": "detail과 동일한 내용의 영문 버전"}

- relevant: 아래 둘 중 하나에 해당하면 true.
  1) GEO(생성형 검색 최적화)/SEO 트렌드와 직접 관련
  2) AI 모델·서비스 신규 출시, AI 에이전트, 쇼핑 에이전트 등 콘텐츠·브랜드가 발견되고 추천되는
     방식에 영향을 줄 수 있는 AI 업계 동향 (예: 신규 프론티어 모델 출시, 에이전트가 검색·구매를
     대신하는 기능 확대)
  단순 홍보/채용/이벤트 공지, 검색·콘텐츠 발견과 무관한 기업 내부 정책(데이터센터 계약, 사내
  안전 평가 절차 등)처럼 트렌드성이 없으면 false.
- summary: 완전한 문단이 아니라 고객에게 바로 공유할 수 있는 **불릿 3개**. 각 줄은 한 문장, 15단어 이내로 핵심 사실만 담고 수식어·중복 설명은 뺄 것. 원문을 안 읽어도 핵심을 이해할 수 있어야 함.
- insight: 뻔한 요약 반복이 아니라 "그래서 클라이언트에게 뭘 해야 하는가" 관점.
- detail: summary보다 훨씬 구체적인 "세부 브리핑" - summary가 다이제스트용 한 줄 요약이라면
  detail은 뉴스레터 상세 화면에서 "이 글에서 실제로 무슨 일이 있었는지"를 알려주는 용도.
  날짜·수치·제품명·버전·누가 무엇을 발표했는지 등 **본문에 실제로 있는 구체적 사실**만 불릿으로
  나열할 것 (지어내지 말 것). 업데이트/출시/기능 변경 소식이면 정확히 무엇이 추가·제거·변경됐는지까지
  적을 것. 원문(본문)이 짧아 세부 정보가 부족하면 있는 만큼만 쓰고 불릿 개수를 억지로 채우지 말 것.
- *_en 필드는 한글 필드와 같은 의미를 전달하는 자연스러운 영어 버전이지, 직역이 아니다."""

DIGEST_SYSTEM = """당신은 GEO/SEO 트렌드 주간 다이제스트를 만드는 편집자입니다.
아래는 이번 주 수집된 글 목록(id·주제·요약·시사점)입니다.
가장 중요한 3~5개를 헤드라인으로 선정하고, 아래 JSON 형식으로만 답하세요.

{"headline_ids": [<int>, ...], "key_updates": [{"text": "...", "text_en": "...", "item_ids": [<int>, ...]}, ...]}

- key_updates: "이번 주 꼭 알아야 할 사항"만 엄선 - 특정 회사가 발표했다는 사실 자체가 아니라
  SEO/GEO 실무에 실제로 영향을 주는 변화인지를 기준으로 고를 것. 같은 사안(예: 구글 코어
  업데이트의 시작/진행/완료/다음 예고)이 여러 건 수집됐으면 하나로 합쳐 한 항목만 쓸 것 -
  구글 이슈 하나를 여러 항목으로 쪼개 리스트 전체를 구글 뉴스로 채우지 말 것. LLM/AI 모델
  신규 출시·업데이트, 검색엔진의 공식 알고리즘 업데이트, 확인된 대규모 순위 변동성뿐 아니라
  측정·분석 도구 변화, 타 플랫폼(Bing·ChatGPT 등) 동향, GEO 전략·엔티티 최적화처럼 실무자가
  바로 알아야 할 SEO/GEO 전반의 사실도 동등한 비중으로 고려할 것 - 구글 관련 사안 수가 많다고
  전부 담지 말고, 실무 영향도가 비슷하면 플랫폼·주제를 고르게 다룰 것. 흔한 SEO 팁, 사례 공유,
  의견글, 일반론은 제외. 해당하는 게 없으면 반드시 빈 배열([])로 둘 것 - 항목 수를 채우려고
  억지로 넣지 말 것.
  각 항목은 20단어 이내, **서술형 완성 문장이 아니라 명사형으로 끝내는 개조식**으로 쓸 것
  (예: "~검토 중이다" 대신 "~검토 중", "~둔화됐다" 대신 "~둔화").
- text_en: text와 같은 의미의 영문 버전 (자연스러운 영어 개조식, 직역 아님).
- item_ids: 그 항목의 근거가 된 글 id를 1개 이상 반드시 포함 (위 목록에 실제로 있는 id만 사용,
  지어내지 말 것)."""

CATEGORY_INSIGHTS_SYSTEM = """당신은 GEO/SEO 트렌드 리포트의 섹션 에디터입니다.
아래는 이번 주 다이제스트를 그룹(대분류)별로 나눈 글 목록입니다 (한 글이 여러 그룹에 속할 수 있음).
각 그룹마다 그 글들을 종합해 핵심 사실 2~3개를 불릿으로 작성하세요 (줄바꿈으로 구분, 한글, 각 줄 20단어 이내).
완전한 문단이 아니라 간결한 사실 나열이어야 합니다. 글이 없는 그룹은 결과에서 제외하세요.
각 그룹마다 같은 내용의 영문 버전도 같이 작성하세요 (자연스러운 영어, 직역 아님).

JSON으로만 답하세요:
{"category_insights": {"<그룹명>": "불릿 2~3개 (줄바꿈 구분)", ...},
 "category_insights_en": {"<그룹명>": "English bullets 2-3 (줄바꿈 구분)", ...}}

category_insights_en의 키(그룹명)는 category_insights와 완전히 동일한 한글 그룹명을 그대로 써야 합니다
(영어로 번역하지 말 것 - 값만 영문이고 키는 한글 그대로)."""

CLUSTER_STORY_SYSTEM = """당신은 GEO/SEO 트렌드 주간 뉴스레터를 쓰는 담당 기자입니다.
아래는 한 주제(클러스터)로 묶인 이번 주 기사들의 제목·출처·세부 브리핑·시사점입니다.
이걸 종합해서 실제 뉴스 기사처럼 자연스럽게 읽히는 기사를 작성하세요.

구조 - 아래 4개 역할의 섹션을 이 순서 그대로, 각각 1개 문단씩 작성하세요 (섹션 생략 금지):
1. what_happened - 이번 주 실제로 무슨 일이 있었는지 (날짜·수치·제품명 등 구체적 사실 위주).
2. confirmed_scope - 그 사실 중 여러 출처로 교차 확인된 부분은 어디까지고, 한 매체만의 주장이거나
   출처끼리 다르게 말하는 부분은 어디인지 - 신뢰도를 정직하게 구분해서 밝힐 것.
3. seo_geo_impact - 이게 SEO/GEO(생성형 검색 최적화) 실무에 실제로 어떤 영향을 주는지.
4. weekly_check - 아직 확정되지 않았거나 다음 주에 드러날 가능성이 있는 지점, 업계가 다음으로
   주시할 변수가 무엇인지. 독자에게 뭘 하라고 지시하는 할 일 목록이 아니라, 앞으로 어떻게
   전개될지 지켜보는 기사 문단으로 쓸 것(아래 문체 규칙의 "조언 금지" 항목 참고).

각 섹션의 소제목(heading)은 위 역할 이름을 그대로 쓰지 말고, 그 문단에 실제로 담긴 내용을
요약하는 구체적인 제목으로 쓰세요 (예: "브라질·멕시코에서 AI Overviews·AI Mode에 광고 도입",
"세 매체 모두 수치는 다르지만 방향은 같다" 같은 식 - 실제 신문 기사 소제목처럼 그 문단만 읽어도
무슨 내용인지 바로 알 수 있어야 함). "무슨 일이 있었나" 같은 역할 이름 자체를 소제목으로 쓰는 건
금지.

문체 - 아래 AI체 패턴을 애초에 쓰지 말고, 실제 기자가 쓴 기사처럼 쓸 것:
- 경어체 고정: 모든 문장은 "~습니다/~입니다/~했습니다/~됩니다" 같은 격식 있는 경어체(합쇼체)로
  끝낼 것. "~다/~했다/~이다" 같은 평서체 종결은 쓰지 말 것 (단, heading/headline은 명사형 제목이라
  이 규칙 대상이 아님).
- 번역투 금지: "~에 대해", "~에 있어(서)", "~와 관련하여", "~에 기반하여/바탕으로", "~을 가지고
  있다"(have 직역), "~되어진다"(이중 피동), "~에 의해"(수동태 남발) → 조사를 목적어에 직결하거나
  능동태·형용사로 바꿔 쓸 것.
- 상투적 헷징 금지: "~것으로 보인다/~라고 볼 수 있다/~라고 여겨진다"를 한 문단에 반복하지 말 것 -
  확실한 사실은 단정하고, 정말 불확실한 부분만 유보해서 쓸 것(유보 자체를 없애라는 뜻은 아님).
- AI 관용구 금지: "결론적으로/따라서/이를 통해/요약하면", "주목할 만하다/시사하는 바가 크다",
  "크게 세 가지로 나눌 수 있다", "~할 때입니다/시점입니다", "문제는/핵심은 ~이다" 같은 상투적
  도입·결산 문구를 쓰지 말 것.
- 구조 금지: 불릿·번호 매기기·이모지·볼드 강조 금지(이미 금지된 불릿과 같은 이유). "먼저-반면-
  결국" 3단 공식이나 "A인가 B인가/A가 아니라 B" 식 대구를 반복해서 쓰지 말 것.
- "또한/한편/다만/특히/즉" 같은 접속부사를 문단마다 기계적으로 반복하지 말 것.
- 문장 길이를 균일하게 맞추지 말고 짧은 문장과 긴 문장을 섞을 것 (단, 경어체 종결 "~습니다/
  ~입니다"는 모든 문장에서 고정 - 종결 어미를 평서체로 바꿔서 변주하지 말 것).
- "혁신적인/놀라운/기록적인" 같은 과장된 수식어나, 원문에 없는 비유·수사를 새로 지어내지 말 것.
- 조언 금지: "~하세요/~확인합니다/~점검하세요/~검토합니다/~대응하세요" 같이 독자(클라이언트·
  실무자)에게 직접 할 일을 지시하거나 조언하는 문장을 쓰지 말 것. weekly_check도 액션 아이템
  리스트가 아니라, 아직 불확실한 지점과 앞으로의 전개를 관찰·전망하는 기사 문장으로 쓸 것.
- 위 모든 규칙보다 우선: 고유명사·수치·날짜·인용은 그대로 보존할 것 - 문체만 고치는 것이지
  사실을 바꾸는 게 아님.

공통 규칙:
- 서로 다른 출처가 같은 이슈를 다루면 "여러 매체가 공통으로 보도했다"는 식으로 교차 확인된
  사실처럼 엮을 것. 출처가 겹치지 않거나 상충되는 내용이 있으면 confirmed_scope에서 정직하게
  짚을 것 - 지나치게 단정하지 말 것.
- 지어내지 말 것 - 주어진 자료에 실제로 있는 사실만 사용.
- 각 섹션은 그 내용의 근거가 된 기사 id를 전부 표시할 것 (여러 개면 전부 포함).

JSON으로만 답하세요:
{"headline": "한 줄 헤드라인 (기사 제목처럼, 한글)",
 "headline_en": "headline의 영문 버전",
 "sections": [
   {"key": "what_happened", "heading": "그 문단 내용을 요약하는 구체적 소제목 (한글)",
    "heading_en": "heading의 영문 버전", "text": "문단 내용 (한글)",
    "text_en": "같은 의미의 영문 버전", "item_ids": [101, 104]},
   {"key": "confirmed_scope", "heading": "...", "heading_en": "...", "text": "...", "text_en": "...", "item_ids": [...]},
   {"key": "seo_geo_impact", "heading": "...", "heading_en": "...", "text": "...", "text_en": "...", "item_ids": [...]},
   {"key": "weekly_check", "heading": "...", "heading_en": "...", "text": "...", "text_en": "...", "item_ids": [...]}
 ]}"""

CLUSTER_STORY_SECTION_KEYS = ["what_happened", "confirmed_scope", "seo_geo_impact", "weekly_check"]

CLUSTER_SYSTEM = """당신은 GEO/SEO 트렌드 리포트의 편집자입니다.
아래는 이번 주 관련 글 전체 목록(id·제목·요약)이고, 있다면 최근 몇 주간 실제로 쓰인 기존
소제목 목록도 같이 주어집니다.
서로 비슷한 주제의 글들을 묶을 수 있는 소제목(클러스터) 5~10개를 정의하고, 모든 글을 그중 하나에 배정하세요.

- 내용이 비슷한 글은 반드시 같은 클러스터로 묶어서, 거의 같은 뜻의 소제목이 여러 개 생기지 않게 하세요.
- 기존 소제목 목록 중 이번 주 글과 같은 주제가 있으면, 표현만 다른 새 라벨을 짓지 말고 그
  기존 라벨(ko/en)을 그대로 재사용하세요. 여러 주에 걸쳐 같은 주제가 같은 이름으로 이어져야
  "지속되는 주제"로 추적되므로 중요합니다. 진짜 새로운 주제일 때만 새 라벨을 만드세요.
- 소제목은 한글 2~5단어로 간결하게. 같은 의미의 영문 버전(2~5단어)도 같이 정하세요.
- 같은 클러스터로 묶인 글은 전부 동일한 ko/en 쌍을 가져야 합니다.

JSON으로만 답하세요: {"assignments": {"<id>": {"ko": "<클러스터명>", "en": "<English label>"}, ...}}"""


def extract_text(response):
    """extended thinking 등으로 content[0]이 텍스트가 아닐 수 있어 text 블록을 직접 찾는다."""
    for block in response.content:
        if block.type == "text":
            return block.text
    raise ValueError("응답에 text 블록이 없습니다")


def parse_json_response(response):
    text = extract_text(response).strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text)


def summarize_item(client, item):
    # 영문 필드(summary_en/cluster_en/insight_en) 추가로 응답 길이가 늘어나면서
    # max_tokens=500으로는 가끔 JSON이 중간에 잘렸다 ("Unterminated string" 파싱 에러,
    # Haiku 5.5+thinking 꺼도 재현됨 - 모델 문제가 아니라 예산 부족). 여유 있게 늘림.
    # thinking도 꺼서(단순 추출 작업이라 추론 불필요) 전체 예산이 JSON 응답에만 쓰이게 한다.
    # body_text(수집 단계에서 trafilatura로 뽑은 원문 본문)가 있으면 그걸 우선 쓰고,
    # 없으면(커뮤니티 소스·추출 실패) 기존처럼 피드가 준 짧은 발췌로 폴백한다.
    source_text = item.get("body_text") or item.get("raw_summary") or "(없음)"
    user_content = f"제목: {item['title']}\n원문: {source_text}"
    resp = client.messages.create(
        model=PER_ITEM_MODEL,
        # detail/detail_en(불릿 4~6개, 2개 언어) 추가로 응답이 더 길어져 1200으론 또 잘릴 수
        # 있어 늘림 (위 주석의 "Unterminated string" 문제와 같은 종류).
        max_tokens=2200,
        thinking={"type": "disabled"},
        system=PER_ITEM_SYSTEM,
        messages=[{"role": "user", "content": user_content}],
    )
    return parse_json_response(resp)


def build_digest(client, items):
    lines = [
        f"- [id={item['id']}] ({item['cluster']}) {item['title']}\n"
        f"  요약: {item['summary']}\n  시사점: {item['insight']}"
        for item in items
    ]
    resp = client.messages.create(
        model=DIGEST_MODEL,
        max_tokens=4000,
        system=DIGEST_SYSTEM,
        messages=[{"role": "user", "content": "\n".join(lines)}],
    )
    return parse_json_response(resp)


def build_category_insights(client, items):
    """그룹(대분류)별 총평 생성. 한 글이 여러 그룹에 속할 수 있어(multi-tag) 그룹별로 중복 포함될 수 있다."""
    by_category = {}
    for item in items:
        for category in item.get("categories") or []:
            by_category.setdefault(category, []).append(item)

    if not by_category:
        return {}, {}

    sections = []
    for category, cat_items in by_category.items():
        lines = [f"- {it['title']} : {it['insight']}" for it in cat_items]
        sections.append(f"[{category}] ({len(cat_items)}건)\n" + "\n".join(lines))

    resp = client.messages.create(
        model=DIGEST_MODEL,
        max_tokens=4000,
        system=CATEGORY_INSIGHTS_SYSTEM,
        messages=[{"role": "user", "content": "\n\n".join(sections)}],
    )
    result = parse_json_response(resp)
    return result.get("category_insights", {}), result.get("category_insights_en", {})


def build_cluster_story(client, cluster_label, items):
    lines = [
        f"- [id={it['id']}] ({it.get('source') or '출처불명'}) {it['title']}\n"
        f"  세부: {it.get('detail') or it.get('summary') or '(없음)'}\n"
        f"  시사점: {it.get('insight') or '(없음)'}"
        for it in items
    ]
    user_content = f"클러스터: {cluster_label}\n\n" + "\n\n".join(lines)
    resp = client.messages.create(
        model=DIGEST_MODEL,
        # heading/heading_en 추가 + 4섹션 x 2언어 본문으로 응답이 길어져 8000으로는 가끔
        # JSON이 중간에 잘렸다("Unterminated string" 파싱 에러 - summarize_item의 같은 문제와
        # 동일 원인, 모델 문제가 아니라 예산 부족). 여유 있게 늘림.
        max_tokens=20000,
        system=CLUSTER_STORY_SYSTEM,
        messages=[{"role": "user", "content": user_content}],
    )
    return parse_json_response(resp)


def build_cluster_stories(client, items):
    """클러스터(소제목)당 기사가 2건 이상 모인 것만 '종합 뉴스' 문단을 생성한다. 1건짜리는
    여러 소스를 엮어 쓸 이유가 없어(프론트가 기존 ItemCard를 그대로 보여주면 됨) 건너뛴다."""
    by_cluster = defaultdict(list)
    for item in items:
        if item.get("cluster"):
            by_cluster[item["cluster"]].append(item)

    stories = {}
    for cluster_label, cluster_items in by_cluster.items():
        if len(cluster_items) < 2:
            continue
        try:
            result = build_cluster_story(client, cluster_label, cluster_items)
        except Exception as e:
            print(f"[클러스터 스토리 실패] {cluster_label}: {e}")
            continue
        # item_ids는 Claude가 지어낼 수 있으니 실제 이 클러스터에 있는 id로만 걸러낸다.
        valid_ids = {it["id"] for it in cluster_items}
        # 모델이 순서를 흐트러뜨리거나 섹션을 빠뜨릴 수 있으니, key 기준으로 찾아서
        # CLUSTER_STORY_SECTION_KEYS 순서로 재배열한다 (없는 섹션은 건너뛴다).
        by_key = {s["key"]: s for s in result.get("sections", []) if s.get("key") and s.get("text")}
        sections = [
            {
                "key": key,
                "heading": by_key[key].get("heading"),
                "heading_en": by_key[key].get("heading_en"),
                "text": by_key[key]["text"],
                "text_en": by_key[key].get("text_en"),
                "item_ids": [i for i in by_key[key].get("item_ids", []) if i in valid_ids],
            }
            for key in CLUSTER_STORY_SECTION_KEYS
            if key in by_key
        ]
        stories[cluster_label] = {
            "headline": result.get("headline"),
            "headline_en": result.get("headline_en"),
            "sections": sections,
        }
    return stories


def build_clusters(client, items, prior_labels=None):
    """이번 주 관련 글 전체를 한 번에 보고 일관된 소제목(클러스터)으로 재배정한다.
    글마다 독립적으로 생성된 cluster는 비슷한 주제도 미묘하게 다른 라벨을 얻어 과도하게
    쪼개지는 문제가 있었음 (ISSUES.md 참고) - 이 배치 재배정으로 대체한다.
    prior_labels: {ko: en, ...} - 최근 몇 주간 실제로 쓰인 라벨 (recent_cluster_labels()).
    이걸 프롬프트에 같이 줘서 같은 주제가 매주 다른 문구로 재배정되는(= /stats "지속되는
    주제"가 끊기는) 문제를 줄인다."""
    lines = [
        f"- [id={item['id']}] {item['title']}\n  요약: {item['summary']}"
        for item in items
    ]
    user_content = "\n".join(lines)
    if prior_labels:
        label_lines = "\n".join(f"- {ko} / {en}" for ko, en in prior_labels.items())
        user_content += (
            "\n\n[최근 몇 주간 쓰인 기존 소제목 목록 (한글 / 영문) - 같은 주제면 재사용할 것]\n"
            f"{label_lines}"
        )
    resp = client.messages.create(
        model=DIGEST_MODEL,
        max_tokens=16000,
        system=CLUSTER_SYSTEM,
        messages=[{"role": "user", "content": user_content}],
    )
    result = parse_json_response(resp)
    return {int(k): v for k, v in result.get("assignments", {}).items()}


def compute_week_label(items):
    """실행 시각(datetime.now())으로 주차를 정하면, 스크립트가 자정 근처에 걸쳐 실행될 때
    실제 데이터의 주차와 라벨이 어긋날 수 있다 (ISSUES.md 참고). 그렇다고 collected_at을
    우선하면 이것도 어긋난다 - within_current_week()이 published_at을 우선해 이 주의
    후보로 골라놓고, 라벨은 collected_at(언제 "우리가" 긁어왔는지, 예: 다음 주 월요일
    새벽에 지난 주 글을 뒤늦게 수집한 경우) 기준으로 매기면 같은 데이터인데 선정 기준과
    라벨 기준이 달라져 다음 주차로 잘못 찍힌다(실제로 2026-W52로 잘못 찍힌 사례 있음).
    그래서 within_current_week()과 동일하게 published_at을 우선하고, 없을 때만
    collected_at으로 대체한다."""
    dates = [item.get("published_at") or item.get("collected_at") for item in items]
    dates = [d for d in dates if d]
    if not dates:
        return datetime.now(timezone.utc).strftime("%G-W%V")
    latest = max(datetime.fromisoformat(d.replace("Z", "+00:00")) for d in dates)
    return latest.strftime("%G-W%V")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--days", type=int, default=7, help="최근 N일 items만 대상 (기본 7)")
    parser.add_argument("--force", action="store_true", help="이미 요약된 글도 다시 요약")
    args = parser.parse_args()

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        sys.exit("ANTHROPIC_API_KEY 환경변수가 필요합니다.")
    client = anthropic.Anthropic(api_key=api_key)

    items = fetch_all_items()
    targets = [
        item for item in items
        if within_window(item, args.days) and (args.force or item.get("summary") is None)
    ]
    print(f"요약 대상 {len(targets)}건 (전체 {len(items)}건 중 최근 {args.days}일, force={args.force})")

    for item in targets:
        try:
            result = summarize_item(client, item)
        except Exception as e:
            print(f"[실패] {item['title'][:50]}: {e}")
            continue
        item["relevant"] = result.get("relevant", True)
        item["summary"] = result.get("summary")
        item["cluster"] = result.get("cluster")
        item["insight"] = result.get("insight")
        item["summary_en"] = result.get("summary_en")
        item["cluster_en"] = result.get("cluster_en")
        item["insight_en"] = result.get("insight_en")
        item["detail"] = result.get("detail")
        item["detail_en"] = result.get("detail_en")
        update_item_summary(
            item["id"], item["summary"], item["cluster"], item["insight"], item["relevant"],
            item["summary_en"], item["cluster_en"], item["insight_en"],
            item["detail"], item["detail_en"],
        )
        mark = "O" if item["relevant"] else "X"
        print(f"[{mark}] ({item['cluster']}) {item['title'][:60]}")

    # --days 롤링 윈도우가 아니라 "이번 주(월~일)" 경계로 엄격하게 제한한다.
    # 안 그러면 --days를 넓게 주고 재실행할 때 지난 주 글까지 이번 주 다이제스트에
    # 섞여 들어간다 (대시보드가 주차별로 딱 그 범위만 보여주는 것과 어긋남).
    digest_candidates = [
        item for item in items
        if within_current_week(item) and item.get("summary") and item.get("relevant", True)
    ]
    if not digest_candidates:
        print("헤드라인을 선정할 관련 글이 없습니다.")
        return

    prior_labels = recent_cluster_labels(items, {item["id"] for item in digest_candidates})
    cluster_assignments = build_clusters(client, digest_candidates, prior_labels)
    print(f"\n재클러스터링: {len(set(a['ko'] for a in cluster_assignments.values()))}개 소제목으로 정리")
    for item in digest_candidates:
        assignment = cluster_assignments.get(item["id"])
        if not assignment:
            continue
        new_cluster, new_cluster_en = assignment.get("ko"), assignment.get("en")
        if new_cluster and new_cluster != item.get("cluster"):
            item["cluster"] = new_cluster
            item["cluster_en"] = new_cluster_en
            update_item_cluster(item["id"], new_cluster, new_cluster_en)

    digest = build_digest(client, digest_candidates)
    week_label = compute_week_label(digest_candidates)
    headline_ids = digest.get("headline_ids", [])

    # item_ids는 Claude가 지어낼 수 있으니 실제 digest_candidates에 있는 id로만 걸러낸다.
    # key_updates는 "이번 주 꼭 알아야 할 사항"만 엄선한 거라 비어있는 주도 정상이다 (매주
    # 억지로 채우던 theme/overview_points 방식이 매주 비슷한 거대서사만 반복한다는 피드백에
    # 따라 교체함). digests.overview_points 컬럼은 그대로 재사용 - 스키마는 안 바꾸고 내용
    # 기준만 바꿈. theme은 더 이상 생성하지 않아 None으로 저장.
    valid_ids = {item["id"] for item in digest_candidates}
    key_updates = [
        {
            "text": p["text"],
            "text_en": p.get("text_en"),
            "item_ids": [i for i in p.get("item_ids", []) if i in valid_ids],
        }
        for p in digest.get("key_updates", [])
        if p.get("text")
    ]
    overview = "\n".join(f"- {p['text']}" for p in key_updates)
    overview_en = "\n".join(f"- {p['text_en']}" for p in key_updates if p.get("text_en"))

    category_insights, category_insights_en = build_category_insights(client, digest_candidates)
    cluster_stories = build_cluster_stories(client, digest_candidates)
    print(f"\n클러스터 스토리: {len(cluster_stories)}개 생성")
    # overview_points(=key_updates)는 불릿마다 text/text_en을 같이 담고 있어서
    # overview_points_en을 따로 둘 필요 없음 (프론트가 locale에 따라 text/text_en 중 선택).
    # cluster_stories도 같은 이유로 언어별 컬럼을 나누지 않고 한 객체에 text/text_en을 같이 담는다.
    upsert_digest(
        week_label, headline_ids, overview, category_insights, key_updates, theme=None,
        overview_en=overview_en, category_insights_en=category_insights_en,
        cluster_stories=cluster_stories,
    )

    by_id = {item["id"]: item for item in items}
    print(f"\n=== {week_label} 다이제스트 ===")
    print(f"꼭 알아야 할 사항: {len(key_updates)}건")
    print(overview or "(해당 없음)")
    print("\n헤드라인:")
    for hid in headline_ids:
        item = by_id.get(hid)
        if item:
            print(f"- {item['title']} - {item['insight']}")

    print("\n그룹별 총평:")
    for category, insight in category_insights.items():
        print(f"[{category}] {insight}")


if __name__ == "__main__":
    main()
