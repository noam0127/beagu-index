# 초등교사 전보 급지(transfer tiers) 데이터·표시 스키마 v1 (2027-01-01)

석담님 2027-01-01 22:49~54 지시로 만든 **전보 급지** 표시 자료와 병합 스크립트, 서버 게이트 설계다.
승진가산점(법정 도서·벽지·접적, 연구학교, 교육실습학교, 추가 지역가산점)과는 **다른 제도**이므로
데이터·배지·권한을 모두 분리한다.

## 1. 파일

| 파일 | 역할 |
|---|---|
| `data/transfer-tiers-v1.json` | 표시용 공개 데이터(스크립트가 생성). 승진 확정 추가 자료 JSON과 같은 자리의 정적 자료. |
| `supabase/functions/_shared/transfer-tiers-v1.mjs` | 같은 데이터를 Edge 번들에 넣는 `TRANSFER_TIERS_V1` + 투영 함수. 스크립트가 함께 생성한다. |
| `scripts/merge-transfer-tiers.py` | 원천(DB 덤프·닷 전달 JSON·규정 메타)을 병합해 위 두 파일을 다시 만든다. |
| `js/transfer-tier-v1.js` | Lv.1+ 클라이언트 모듈(`window.BeaguTransferTier`). 서버 게이트 action `transfer_tiers` 로 받아 배지를 붙인다. |

## 2. `data/transfer-tiers-v1.json` 스키마

```jsonc
{
  "schema": "beagu.transfer-tiers.v1",
  "generated_at": "2027-01-01",
  "title": "초등교사 전보 급지 — 시·도교육청 공식 인사관리기준 별표",
  "visibility": "Lv.1 이상 회원부터 열람 — 비회원·Lv.0 비공개",
  "basis": "…모든 값은 항목의 school_year 학년도 기준이며 2027학년도 현행 값이 아니다…",
  "years": [2025],
  "count": 297,
  "coverage": {
    "부산": {
      "2025": { "school_year": 2025, "matched": 297, "grade_count": {"가": 53, "나": 103, "다": 99, "라": 42}, "sources": ["2025학년도 유·초등교원 인사관리세부기준"], "unmatched": 1 }
    }
  },
  "regulations": {
    "부산": {
      "transfer": {
        "title": "2025학년도 유·초등교원 인사관리세부기준",
        "url": "https://www.pen.go.kr/…pdf#page=43",
        "max_years_by_tier": {"가": 4, "나": 4, "다": 3, "라": 3},
        "effective_year": 2025,
        "source_url": "https://www.pen.go.kr/…pdf#page=43",
        "note": "…"
      },
      "promotion": null
    }
  },
  "schools": {
    "7181012": {
      "name": "가야초등학교",
      "region": "부산",
      "office": "부산광역시남부교육지원청",
      "entries": [
        {
          "tier": "가", "school_year": 2025, "effective_date": "2025-03-01",
          "source_title": "2025학년도 유·초등교원 인사관리세부기준",
          "source_section": "제7조·별표3",
          "source_url": "https://www.pen.go.kr/…pdf#page=43",
          "source_pdf_page": 43, "source_print_page": 28,
          "record_id": "…", "source_region": "부산"
        }
      ]
    }
  },
  "unmatched": [
    { "name": "가산초등학교", "region": "부산", "office": "…", "tier": "라", "school_year": 2025,
      "mapping_status": "unmatched", "note": "현 명부 school_id 미연결 — 공개 배지 미표시", "record_id": "…" }
  ]
}
```

### 필드 규칙

- **`schools[<school_id>]`** — 공개 학교 명부(`data/public-compare-school-directory-v1.json`)와 `school_id`·학교명이 **정확히 일치**하는 학교만 들어간다. 못 맞춘 행은 `unmatched` 에 남기고 배지로 표시하지 않는다(억지 매칭 금지).
- **`entries[]`** — 급지 1건＝`(source_region, school_year)` 로 식별한다. 같은 학교에 다른 학년도·다른 시도 자료가 생기면 배열에 함께 쌓이고, 표시는 가장 최신 `school_year` 를 쓴다.
  - `tier`: 시도 규정의 급지 라벨(부산 2025는 `가`·`나`·`다`·`라`). 화면에는 `📍 가급지 · 2025` 로 보인다.
  - `source_url`·`source_title`·`source_section`·`source_pdf_page`·`source_print_page`: 근거(툴팁에 표시).
  - `record_id`: `beagu_private.research_archive_v1.record_id` 추적용.
- **`regulations[<시도>]`** — 선택 필드. 없는 시도는 빈 객체이거나 키가 없다. **절대 url 을 지어내지 않는다.**
  - `transfer`: 전보 규정. `{ title, url, max_years_by_tier, effective_year, source_url, note }`
  - `promotion`: 승진 규정. `{ title, url, effective_year, source_url }`
  - 같은 문서라면 두 `url` 이 같은 주소의 앵커(`#transfer`, `#promotion`)를 가리켜도 된다.
  - UI 는 각 갈래에 **`url` 이 http(s) 문자열로 실제 있을 때만** 링크(`전보 규정 →` / `승진 규정 →`)를 그린다. 없으면 링크 자체를 만들지 않는다(깨진 404 링크 금지).
- **`coverage[시도][연도]`** — 매칭 집계. `grade_count` 는 공개 명부에 연결된 학교 수 기준이고, 시도 규정 원문의 급지별 수(`grade_count_source`)와 다를 수 있다(부산 2025: 원문 라급지 43 중 1교가 명부 미연결 → 연결 기준 라 42).

## 3. 권한(3단계, 2027-01-01 22:50 지시)

| 레벨 | 전보 급지 | 승진가산점(법정 도서·벽지·접적 + 연구·실습·추가 지역) |
|---|---|---|
| 비회원 / Lv.0 | 열람 불가 · 추천피드 미노출 | 열람 불가 · 추천피드 미노출 |
| Lv.1 | **보임** | 열람 불가 · 추천피드 미노출 (기본카드엔 🔒 LV.2 잠금만) |
| Lv.2 이상 | **보임** | **보임** |

서버 게이트(Edge `beagu-level-api`, 배포는 별도 승인):

- `transfer_tiers` (신규): `access_level >= 1` 인 검증 세션에만 `projectTransferTiersV1()` 반환. 미만이면 403, 세션 없으면 401.
- `promotion_extended`: 최소 레벨을 `1 → 2` 로 올린다(응답은 `projectPromotionExtendedV1(2)`).
- `percentiles` 의 `remoteSchoolDesignations2026`: `projectRemoteSchoolDesignations2026(ids, tier)` 가 `[2,3]` 에서만 반환.
- `ranked_schools`/전국 정렬의 `promotion_designation` 정렬: 기존에도 `tier===2` 에서만 허용(변경 없음).

Edge 패치 초안은 `/workspace/work/tiers-20270101/edge_patch/` 에 있다
(`beagu-level-api.index.v133.patch`, `README.md`). 저장소의 `supabase/functions/beagu-level-api/index.ts` 는
v121 핀(구판)이라 적용 대상이 아니고, **실배포 v133 소스에 적용**한다.

## 4. 병합 스크립트

```bash
# 부산 2025 research_archive_v1 덤프에서 다시 만들기(멱등)
python3 scripts/merge-transfer-tiers.py --archive /path/raw_rows.json

# 닷이 새로 전달한 시도 급지 행 합치기(간단 JSON)
python3 scripts/merge-transfer-tiers.py --rows /path/new_rows.json

# 시도 규정 메타(전보/승진) 합치기
python3 scripts/merge-transfer-tiers.py --regulations /path/regulations.json

# 한 번에
python3 scripts/merge-transfer-tiers.py --rows new_rows.json --regulations regs.json --dry-run
```

`--rows` 항목 예:

```json
[
  {"school_id":"7181012","region":"부산","tier":"가","school_year":2027,
   "effective_date":"2027-03-01","source_title":"2027학년도 유·초등교원 인사관리세부기준",
   "source_section":"제7조·별표3","source_url":"https://…pdf#page=43","source_pdf_page":43,"source_print_page":28}
]
```

- `school_id` 가 없으면 `(region, school_name)` 정확 일치가 **유일할 때만** 연결하고, 없거나 동명이교면 `unmatched` 에 남긴다.
- `--regulations` 예: `{"부산":{"transfer":{"title":"…","url":"https://…","max_years_by_tier":{"가":4,…},"effective_year":2027,"source_url":"https://…"},"promotion":{"title":"…","url":"https://…","effective_year":2027,"source_url":"https://…"}}}`
- 스크립트는 `data/transfer-tiers-v1.json` 과 `supabase/functions/_shared/transfer-tiers-v1.mjs` 를 **함께** 다시 쓴다. Edge 배포 시 이 mjs 도 같이 올려야 한다.

## 5. 화면 표시 자리

| 자리 | 파일 | 표시 |
|---|---|---|
| 기본카드 | `js/school-search-card-v1.js` → `BeaguTransferTier.decorateCard` | `.glory-context` 안에 **「전보 급지」** 행(버튼 칩 `📍 가급지 · 2025`) — 「행정동 공시가격」 바로 아래(하단)에 「승진 가산점」과 나란히(`order:6`). 인라인 「전보 규정 →」 링크 없음 |
| 압축 피드 카드 | `js/beagu-home-feed-card-v1.js` + `BeaguTransferTier.decorateCard` | 소속 줄에 `📍 가급지 · 2025` 버튼 칩 |
| 추천·주제 행 | `js/beagu-home-topic-rows-v1.js` | `school-transfer-tier` 「전보급지별 학교」 + `school-transfer-tier-<급지>` 행 (Lv.1+) |
| 모바일 추천 목록 | `js/personal-discovery-ui-v1.js` (`mixTransferRows`) | Lv.1+ 일반 추천 목록에 조용히 섞음 |
| 상세조회 | `school-report.html` (`#reportReferenceFacts`) | **「전보 급지」** 항목(버튼 값) — 「행정동 공시가격」 아래 줄에 「승진 가산점 참고」와 나란히(2열 고정). 인라인 규정 링크 없음 |
| 지역(교육지원청) 피드·상세 | `js/region-personal-feed-v1.js` (카드는 공용 `createCard`) | 기본카드와 동일하게 배지 표시(카드 생성 시 자동) |
| 급지 정보 팝오버 | `js/transfer-tier-v1.js` (`openPopover`) | 급지 버튼 클릭/탭 → 시도·기준학년도·등급·`2027학년도 현행 값 아님`·도서·벽지/승진가산점과 별개 제도·근거·`regulations[sido].transfer` 의 `title`·`max_years_by_tier`·공식 URL 링크(실제 URL 있을 때만). Esc·바깥 클릭·닫기 버튼으로 닫힘, 로그아웃·권한 하락 시 닫고 DOM 제거 |

승진가산점 표시는 같은 자리에서 모두 **Lv.2 이상만**으로 잠갔다(`school-promotion-*` 주제 행, `mixPromotion`, 기본카드 승진 가산점 행/태그, 상세조회 승진 가산점 참고, 승진 가산점 정렬).

## 6. 해석 주의 문구

- 배지 툴팁: `2025학년도 부산 초등교사 전보 급지 — 가급지 · 2025학년도 유·초등교원 인사관리세부기준 제7조·별표3 · PDF 43쪽 · 2025학년도 기준이며 2027학년도 현행 값이 아님 · 도서·벽지·승진가산점과 별개의 전보 제도`
- 주제 행 설명·상세 항목에도 `2025학년도 기준 · 2027 현행 값 아님` 을 넣는다.
- 전보 급지는 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않는다.
- v2.02.45b: 🔬/🎓 확정 배지가 1개라도 있으면 승진 가산점 행의 도서·벽지용 「해당 없음」을 표시하지 않는다(배지도 법정 지정도 없는 학교만 「해당 없음」). 승진 가산점 아래 개인별 인정 문구는 삭제했고, 기본카드·상세카드 가장 하단에 「내용이 잘못되었을 수도 있으니 정확한 내용은 해당 교육청에서 확인하세요.」 공통 안내문을 작게 둔다.
