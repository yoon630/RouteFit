# RouteFit — UX Spec

> 화면 흐름·입력 스키마·결과 요건·디자인 토큰의 SSOT.
> 관련: [`methodology.md`](./methodology.md)(계산) · [`strategy-mapping.md`](./strategy-mapping.md)(전략 결정 로직) · [`assumptions.md`](./assumptions.md)(외부 사실)
> 원칙 3개: ① 정답 하나가 아니라 **Pareto Frontier** ② 모든 결과는 **왜/왜 탈락**을 설명 ③ 근거 약하면 **신뢰도 정직하게 하향**.

---

## 1. 화면 흐름 (3 화면)

```
① LANDING ── Hero + "Routing is not just choosing a model.
              It is designing how quality, cost and risk are allocated."
              + LLM Routing Decision Map 시각화  →  [전략 설계 시작]
② INPUT ──── 간편 모드(기본) ⇄ 전문가 모드(펼치기) + 우측 실시간 미리보기
              [전략 설계하기] → 브라우저 안에서 엔진 실행(무백엔드)
③ RESULTS ── 추천카드 · 왜 이 전략 · Decision Trace · 라우팅 흐름
              · 비용 비교 · Cost-Quality Frontier · 신뢰도 근거
              · Data Readiness · 산출물 다운로드 · 신뢰도 푸터
```

내부 엔진 6단계(Constraint Filter → Baseline → Strategy Builder → Simulation → Scoring → Result)는 ② 버튼 클릭 시 클라이언트에서 실행된다.

---

## 2. 입력 스키마

### 2.1 간편 모드 (필수 — 처음 방문자는 이것만)
| 필드 | 타입 | 엔진 사용처 |
| --- | --- | --- |
| 월 운영 예산 | number (KRW/USD) | 예산 대비 색칠, 참고 제약 |
| 예상 사용자 수 | number | §1 월 요청 수 |
| 1인당 일평균 요청 | number | §1 월 요청 수 |
| **운영 방식 선호** | 관리형 / 직접 구축 / 무관(기본) | 전략 후보 **soft 신호** ([strategy-mapping](./strategy-mapping.md)) |
| └ 관리형 선택 시 토글 | AWS Bedrock / Google / Azure | 관리형 라우터 후보 + 가격 채널 |
| **모델 공급자 선호** (다중) | Anthropic / OpenAI / Google · 비면 무관 | 후보 모델 필터 + baseline·비용 계산 대상. 이미 계약/결제 중인 공급자 반영 (운영 방식과 별개 축) |
| └ **선호 모델 (역할별, 선택)** | 경량 모델 / 추론(고성능) 모델 드롭다운 · 비면 자동 | 지정 시 baseline·라우팅 후보로 직접 사용. 공급자 필터로 옵션 좁힘 |
| **주요 업무** (다중) | 8 프리셋 + 기타 | 프리셋(토큰·캐시·batch·품질) 자동 적용 |
| 품질 우선순위 | 비용 / 균형 / 품질 | §10 목적함수 가중 |
| 데이터 반출 | 가능 / 제한적 / 불가능 | **Hard constraint** (불가 → 클라우드 관리형 탈락) |

**주요 업무 프리셋 8종** (`catalog/presets/*.json`): 사내 QA/지식검색 · 고객 상담 챗봇 · 문서 분석/요약 · 코드 생성 · 번역 · 분류/태깅 · 콘텐츠/카피 작성 · 검색·도구 에이전트.
각 프리셋 = `{ avg_input_tokens, avg_output_tokens, cache_hit_rate, batch_ratio, quality_success:{light, heavy} }`.

**기타(직접 입력) 규칙** — "아무거나 받는 칸"이 아니라 "프리셋 빌리고 신뢰도 낮추는 칸":
1. 업무 이름 자유 입력
2. 가까운 프로필 선택(짧/긴 입력 × 짧/긴 출력) → 일반값 프리셋을 빌려옴, 또는 전문가 모드 직접 입력
3. **품질 신뢰도를 '보통'으로 하향** 표시 (프리셋 없는 추정이므로)

### 2.2 전문가 모드 (선택 — 프리셋을 덮어씀)
요청당 평균 입력/출력 토큰 · 업무별 요청 비율 · 최대 허용 응답시간(P95) · 최대 컨텍스트 길이 · 멀티모달/tool calling 필요 · 캐시 예상 적중률 · Batch 가능 비율 · 보안·리전 제한 · 자체 GPU/로컬 모델 보유 · 현재 사용 중인 모델 · **평가 데이터 보유 여부**(신뢰도·Learned Router 게이트) · 허용 품질저하 범위 · **이미 락인된 클라우드**(선택).

### 2.3 실시간 미리보기 (② 우측 고정)
입력 즉시 §1 파생값 표시: `월 요청 수 = 사용자 × 요청 × 월일수`, 월 입력/출력 토큰, 단일 고성능 baseline($). "사용자 수만으론 비용을 모른다"를 눈으로 납득시키는 장치.

---

## 3. 결과 화면 요건 (설명가능성 = 하드 요구)

모든 결과는 **왜 뽑혔고 뭐가 왜 탈락했는지**를 화면에 노출한다. 필수 섹션:

| 섹션 | 내용 |
| --- | --- |
| **추천 카드** | 전략명 · 신뢰도 뱃지 · 조건 칩 · 월 비용 · 절감률 |
| **왜 이 전략인가** | 입력→결론 사슬. 각 근거에 **출처 태그**(`입력·필드`/`§6`/`§10`/`§1–§9`) |
| **Decision Trace** | 후보 7개 **전부**의 상태(채택/차선/탈락/기준선) + 한 줄 사유. 탈락 사유 필수 노출 |
| **라우팅 흐름** | `routing-plan.json` → 노드/엣지. 앱=React Flow(인터랙티브), 다운로드=mermaid 동봉 |
| **비용 비교** | 단일 고성능/경량 · 라우팅 · 캐스케이드 · 하이브리드. 보수·기준·공격 시나리오 |
| **Cost-Quality Frontier** | X:월비용 Y:품질, 전략 점 + Pareto 라인. 추천점 강조 |
| **신뢰도 근거** | 가격(공식)·사용량(입력)·품질(벤치마크추정) 분해 → 종합 등급 |
| **Data Readiness** | Level n/5, 보유 ✓ / 부족 △ |
| **산출물 다운로드** | routing-plan.json · litellm-config.yaml · model-catalog.yaml · PoC 계획 · 데이터셋 템플릿.csv |
| **신뢰도 푸터** | Pricing source · Last verified · "입력 조건·가정 하의 권장안 — 절대적 최적 아님" |

---

## 4. 디자인 토큰

**컨셉:** 토스풍 클린 라이트. **다크모드 없음.** 강조색은 **밝은 하늘색**(토스 블루 회피 — 타사 브랜드).

```css
/* color */
--sky:#38BDF8; --sky-600:#0EA5E9; --sky-700:#0369A1;
--sky-tint:#EAF7FE; --sky-tint2:#F3FBFF;      /* 강조 배경 틴트 */
--ink:#191F28; --ink-2:#4E5968; --ink-3:#8B95A1;  /* 텍스트 3단 */
--line:#EDF1F5; --surface:#FFFFFF; --bg:#F7F9FB;
--green:#22C55E;  /* 신뢰도 높음 */
--amber:#F59E0B;  /* 신뢰도 보통 / 경고 / 에스컬레이션 */

/* shape */
radius: card 20px · inner 12px · panel 14px · pill 999px
shadow: 0 1px 2px rgba(20,30,50,.03)   /* 아주 옅게 */
font: Pretendard / system sans · 강조 700–800

/* components */
- 세그먼트 컨트롤: 선택 시 sky 테두리 + sky-tint 배경 + sky-600 텍스트
- 칩(다중선택): 선택 시 ✓ + sky-tint. 기타 칩은 점선→선택 시 실선
- 강조색은 "포인트 하나"로만: 주 경로·추천점·CTA. 나머지는 회색 톤
- 라우팅 흐름: 주 경로 sky, 부 경로 회색, 에스컬레이션 amber 점선
```

**반응형:** 좁아지면 2열 → 1열. 폼과 미리보기도 스택.

---

## 갱신 로그
- 2026-07-13: 최초 작성. 3화면·입력스키마(운영방식 토글, 업무 8+기타)·결과 설명가능성 요건·하늘색 라이트 토큰 확정.
