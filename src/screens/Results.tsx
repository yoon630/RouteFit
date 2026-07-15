// Results (③ 화면) — docs/ux-spec.md §3. 목업: routefit_result_screen_v2_explainable.
// 모든 추천은 왜 채택/왜 탈락을 노출한다 (설명가능성 = 하드 요구).
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type {
  RouteFitInput,
  StrategyResult,
  StrategyStatus,
  ConfidenceLevel,
  DataExport,
  OperationMode,
  QualityPriority,
  Reason,
} from '../types'
import { buildRecommendation } from '../engine/strategy'
import { PRICING_VERIFIED_AT } from '../data/catalog'
import RoutingFlow from '../components/RoutingFlow'
import Frontier from '../components/Frontier'
import DataReadiness from '../components/DataReadiness'
import {
  buildRoutingPlan,
  toLiteLLMConfigYaml,
  toModelCatalogYaml,
  toPocPlanMarkdown,
  toDatasetTemplateCsv,
  downloadFile,
} from '../engine/export'

type ResultsProps = {
  input: RouteFitInput
  onBack: () => void
  onHome: () => void
}

const OP_LABEL: Record<OperationMode, string> = {
  managed: '관리형 선호',
  self: '직접 구축',
  agnostic: '운영방식 무관',
}
const EXPORT_LABEL: Record<DataExport, string> = {
  allowed: '데이터 반출 가능',
  limited: '데이터 반출 제한',
  forbidden: '데이터 반출 불가',
}
const QUALITY_LABEL: Record<QualityPriority, string> = {
  cost: '비용 우선',
  balanced: '균형',
  quality: '품질 우선',
}
const CONF_LABEL: Record<ConfidenceLevel, string> = { high: '높음', medium: '보통', low: '낮음' }

// 근거 출처 태그 → 사람이 이해하는 원리 설명 (토글로 펼침)
const SOURCE_EXPLAIN: Record<string, { label: string; why: string }> = {
  '§1-9': {
    label: '비용 계산 방식',
    why: '월 요청 수 → 토큰 → 각 모델 경로별 비용을 실제 공식 가격으로 합산합니다. 캐시는 적중분만 별도 단가로, Batch는 가능한 요청에만 할인을 적용해 — 단순 할인율이 아니라 실제 청구 구조에 가깝게 계산합니다.',
  },
  '§2': {
    label: '단일 모델 비용 (기준선)',
    why: '모든 요청을 한 모델로 처리했을 때의 비용입니다. 라우팅의 효과를 비교하는 출발점이 됩니다.',
  },
  '§3': {
    label: '사전 라우팅 (생성 前)',
    why: '요청을 만들기 전에 난이도·업무로 경량/고성능을 선택합니다. "모든 요청에 가장 비싼 모델이 필요하지는 않다"는 RouteLLM의 원리에 기반합니다.',
  },
  '§4': {
    label: '라우터 자체 비용',
    why: '규칙·임베딩 라우터는 API 호출이 거의 없어 비용이 미미합니다. LLM 분류기를 쓰면 요청마다 소량의 판단 비용이 추가됩니다.',
  },
  '§5': {
    label: '품질 캐스케이드 (생성 後)',
    why: 'FrugalGPT의 LLM Cascade — 저렴한 모델을 먼저 호출하고, 품질이 부족할 때만 고성능으로 올립니다. 실패한 요청은 두 모델을 모두 호출하므로 에스컬레이션 비율이 비용을 좌우합니다.',
  },
  '§6': {
    label: '전략 선택 규칙',
    why: '연구(RouteLLM·FrugalGPT)와 AWS·Azure·Google 관리형 라우터의 설계 원리를 종합한 규칙으로, 입력 조건에 맞는 전략을 우선합니다.',
  },
  '§10': {
    label: '제약 최적화',
    why: '가장 싼 조합이 아니라 "품질·지연·보안 제약을 만족하면서 비용 최소"인 지점을 찾습니다. 선호보다 제약이 우선합니다.',
  },
  '§11': {
    label: '품질 예측과 평가 데이터',
    why: '가격은 공식값이 있지만 품질은 기업의 평가 데이터로만 확정됩니다. 데이터가 없으면 일반 벤치마크 기반 추정이라 신뢰도를 낮춰 표시합니다.',
  },
  '§12': {
    label: '라우팅 보류 판단',
    why: '트래픽·모델비가 작으면 라우터의 호출 비용·지연·운영 복잡도가 이득보다 큽니다. 이때는 라우팅 도입 보류가 정답입니다.',
  },
  'input:data_export': {
    label: '입력 조건 · 데이터 반출',
    why: '데이터 반출이 제한/불가면 외부 클라우드 관리형 라우터가 이 제약과 충돌해 후보에서 제외됩니다.',
  },
  'input:operation_mode': {
    label: '입력 조건 · 운영 방식',
    why: '직접 구축을 선호하면 관리형 라우터를 제외하고 자체 구축 전략을 우선합니다.',
  },
  'input:latency': {
    label: '입력 조건 · 응답 지연',
    why: '허용 지연이 낮으면 2회 호출이 필요한 캐스케이드가 위험해 후보에서 제외될 수 있습니다.',
  },
}

const usd = (n: number) => `$${Math.round(n).toLocaleString()}`

export default function Results({ input, onBack, onHome }: ResultsProps) {
  const rec = useMemo(() => buildRecommendation(input), [input])
  const { picked, strategies, confidence, baselineHighUSD } = rec
  const download = downloadFile

  // 흐름도에 표시할 전략 (기본 = 추천, Decision Trace 클릭으로 전환)
  const [selectedKey, setSelectedKey] = useState(picked.key)
  const selectedStrategy = strategies.find((s) => s.key === selectedKey) ?? picked

  const saving =
    picked.costUSD && baselineHighUSD
      ? Math.round((1 - picked.costUSD.base / baselineHighUSD) * 100)
      : null

  // Decision Trace 정렬: 채택 → 차선(점수순) → 기준선 → 탈락
  const order: Record<StrategyStatus, number> = { picked: 0, alternative: 1, baseline: 2, rejected: 3 }
  const traced = [...strategies].sort(
    (a, b) => order[a.status] - order[b.status] || b.score - a.score,
  )

  // 비용 비교 바: hold 제외, 비용 있는 것. 최대값 기준 정규화
  const bars = strategies.filter((s) => s.costUSD && s.key !== 'hold' && s.status !== 'rejected')
  const maxCost = Math.max(...bars.map((s) => s.costUSD!.base), 1)
  bars.sort((a, b) => b.costUSD!.base - a.costUSD!.base)

  return (
    <div className="mx-auto max-w-content px-5 py-6">
      {/* header */}
      <div className="mb-4 flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-panel border border-brand bg-brand-tint px-3.5 py-2 text-[13px] font-extrabold text-brand-600 transition hover:bg-brand-tint2"
        >
          ← 입력 수정
        </button>
        <button
          onClick={onHome}
          aria-label="홈으로"
          className="text-lg font-extrabold tracking-tight transition hover:opacity-70"
        >
          Route<span className="text-brand-600">Fit</span>
        </button>
      </div>

      {/* recommendation hero */}
      <Card>
        <div className="mb-2 text-xs font-extrabold text-brand-600">추천 전략</div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[24px] font-extrabold tracking-tight">{picked.name}</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <ConfidenceBadge level={confidence.overall} />
              <Chip>{OP_LABEL[input.operationMode ?? 'agnostic']}</Chip>
              <Chip>{EXPORT_LABEL[input.dataExport ?? 'allowed']}</Chip>
              <Chip>{QUALITY_LABEL[input.qualityPriority ?? 'balanced']}</Chip>
            </div>
          </div>
          <div className="min-w-[150px] text-right">
            <div className="text-[32px] font-extrabold tracking-tight">
              {picked.costUSD ? usd(picked.costUSD.base) : '—'}
              <span className="text-[15px] font-bold text-ink-soft">/mo</span>
            </div>
            <div className="mt-0.5 text-[13px] text-ink-soft">예상 월 비용 (기준 시나리오)</div>
            {saving != null && saving > 0 && (
              <span className="mt-2 inline-flex rounded-pill bg-brand-tint px-2.5 py-1 text-xs font-bold text-brand-600">
                ▼ 단일 고성능 대비 −{saving}%
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* WHY */}
      <Card>
        <SecTitle icon="?">왜 이 전략인가</SecTitle>
        <p className="-mt-2 mb-4 text-[12px] text-ink-soft">
          입력한 조건 하나하나가 어떻게 이 결론으로 이어졌는지
        </p>
        <div className="flex flex-col gap-2.5">
          {picked.reasons.map((r, i) => (
            <ReasonItem key={i} index={i} reason={r} />
          ))}
        </div>
      </Card>

      {/* DECISION TRACE */}
      <Card>
        <SecTitle icon="≡">
          검토된 전략{' '}
          <span className="text-[12px] font-semibold text-ink-soft">{strategies.length}개 후보</span>
        </SecTitle>
        <p className="-mt-2 mb-4 text-[12px] text-ink-soft">
          채택된 것뿐 아니라 <b className="text-ink-muted">탈락한 전략과 그 이유</b>까지 모두 공개합니다 ·{' '}
          <b className="text-brand-600">전략을 클릭하면 아래 흐름도가 바뀝니다</b>
        </p>
        <div>
          {traced.map((s) => (
            <TraceRow
              key={s.key}
              s={s}
              selected={s.key === selectedKey}
              onClick={() => setSelectedKey(s.key)}
            />
          ))}
        </div>
      </Card>

      {/* routing flow (선택된 전략) */}
      <Card>
        <SecTitle icon="→">
          라우팅 흐름{' '}
          <span className="text-[12px] font-semibold text-ink-soft">· {selectedStrategy.name}</span>
          {selectedStrategy.key === picked.key && (
            <span className="rounded-pill bg-brand-tint px-2 py-0.5 text-[11px] font-bold text-brand-600">추천</span>
          )}
        </SecTitle>
        <RoutingFlow strategy={selectedStrategy} lightName={rec.lightModelName} heavyName={rec.heavyModelName} />
        <div className="mt-2 text-center text-[11px] text-ink-soft">
          {selectedStrategy.key === picked.key ? (
            'Decision Trace에서 다른 전략을 눌러 흐름을 비교해보세요 · 다운로드 산출물엔 동일 그래프의 mermaid 동봉'
          ) : (
            <>
              추천이 아닌 <b className="text-ink-muted">비교용</b> 흐름 ·{' '}
              <button onClick={() => setSelectedKey(picked.key)} className="font-bold text-brand-600 hover:text-brand-700">
                추천 전략으로 돌아가기
              </button>
            </>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {/* cost comparison */}
        <Card className="mb-0">
          <SecTitle icon="$">비용 비교</SecTitle>
          <div className="mt-1">
            {bars.map((s) => {
              const w = Math.max(4, Math.round((s.costUSD!.base / maxCost) * 100))
              const isPick = s.status === 'picked'
              return (
                <div key={s.key} className="mb-2.5 grid grid-cols-[128px_1fr_58px] items-center gap-2.5 text-[12.5px]">
                  <div className={`truncate ${isPick ? 'font-bold text-ink' : 'text-ink-muted'}`}>
                    {isPick ? '★ ' : ''}
                    {shortName(s)}
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-pill bg-canvas">
                    <div
                      className={`h-full rounded-pill ${isPick ? 'bg-[linear-gradient(90deg,#38BDF8,#0EA5E9)]' : 'bg-[#DCE3EA]'}`}
                      style={{ width: `${w}%` }}
                    />
                  </div>
                  <div className={`text-right font-bold ${isPick ? 'text-brand-600' : 'text-ink'}`}>
                    {usd(s.costUSD!.base)}
                  </div>
                </div>
              )
            })}
          </div>
          {picked.costUSD && (
            <div className="mt-2.5 text-[11px] text-ink-soft">
              추천 시나리오 — 보수 {usd(picked.costUSD.conservative)} · 기준 {usd(picked.costUSD.base)} · 공격{' '}
              {usd(picked.costUSD.aggressive)}
            </div>
          )}
        </Card>

        {/* confidence breakdown */}
        <Card className="mb-0">
          <SecTitle icon="✓">추천 신뢰도 근거</SecTitle>
          <div className="mt-1">
            <ConfRow k="가격 계산" sub="공식 API 가격 기반" level={confidence.price} />
            <ConfRow k="사용량 계산" sub={rec.usage.usesEstimatedProfile ? '프리셋·기타 추정 포함' : '사용자 입력 기반'} level={confidence.usage} />
            <ConfRow k="품질 예측" sub={confidence.quality === 'high' ? '자체 평가셋 반영' : '일반 벤치마크 추정'} level={confidence.quality} />
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-dashed border-[#D4DDE6] pt-3.5">
            <span className="text-[13px] font-extrabold">종합 신뢰도</span>
            <ConfidenceBadge level={confidence.overall} />
          </div>
          {confidence.quality !== 'high' && (
            <div className="mt-2.5 text-[11px] text-ink-soft">
              품질 신뢰도를 올리려면 자체 평가 데이터(질문·모델별 답변·선호)가 필요해요.
            </div>
          )}
        </Card>
      </div>

      {/* frontier + data readiness */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <Card className="mb-0">
          <SecTitle icon="◇">Cost–Quality Frontier</SecTitle>
          <Frontier strategies={strategies} />
          <div className="mt-1 text-[11px] text-ink-soft">
            하나의 정답이 아니라, 비용·품질 지도 위 여러 전략을 보여줘요 (점선 = Pareto 최적선).
          </div>
        </Card>
        <Card className="mb-0">
          <SecTitle icon="▤">Data Readiness</SecTitle>
          <DataReadiness input={input} />
        </Card>
      </div>

      {/* downloads */}
      <Card className="mt-3.5">
        <SecTitle icon="↓">구현 산출물</SecTitle>
        <div className="mt-1 flex flex-wrap gap-2">
          {[
            { label: 'routing-plan.json', fn: () => download('routing-plan.json', JSON.stringify(buildRoutingPlan(input, rec), null, 2), 'application/json') },
            { label: 'litellm-config.yaml', fn: () => download('litellm-config.yaml', toLiteLLMConfigYaml(rec), 'text/yaml') },
            { label: 'model-catalog.yaml', fn: () => download('model-catalog.yaml', toModelCatalogYaml(rec), 'text/yaml') },
            { label: 'PoC 평가 계획서', fn: () => download('poc-plan.md', toPocPlanMarkdown(input, rec), 'text/markdown') },
            { label: '데이터셋 템플릿.csv', fn: () => download('dataset-template.csv', toDatasetTemplateCsv(input), 'text/csv') },
          ].map((d) => (
            <button
              key={d.label}
              onClick={d.fn}
              className="rounded-panel border border-[#DCF0FB] bg-brand-tint2 px-3 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-tint"
            >
              ↓ {d.label}
            </button>
          ))}
        </div>
        <div className="mt-2 text-[11px] text-ink-soft">
          ※ routing-plan.json 안에 라우팅 흐름 mermaid가 포함돼요 (README에 그대로 렌더)
        </div>
      </Card>

      {/* trust footer */}
      <Card className="mb-6 mt-3.5 border-[#DCF0FB] bg-brand-tint2">
        <div className="flex flex-wrap gap-4 text-[11.5px] text-ink-soft">
          <span>
            <b className="font-semibold text-ink-muted">Models</b> · 경량 {rec.lightModelName} / 고성능{' '}
            {rec.heavyModelName}
          </span>
          <span>
            <b className="font-semibold text-ink-muted">Pricing verified</b> · {PRICING_VERIFIED_AT}
          </span>
          <span className="font-bold text-brand-600">입력 조건·가정 하의 권장안 — 절대적 최적 아님</span>
        </div>
      </Card>
    </div>
  )
}

/* --- primitives --- */

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`mb-3.5 rounded-card border border-hairline bg-white p-[22px] shadow-card ${className}`}>
      {children}
    </div>
  )
}

function SecTitle({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <p className="mb-4 flex items-center gap-2 text-[14px] font-extrabold tracking-tight">
      <span className="flex h-5 w-5 items-center justify-center rounded-[7px] bg-brand-tint text-[12px] font-black text-brand-600">
        {icon}
      </span>
      {children}
    </p>
  )
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-[10px] border border-hairline bg-canvas px-2.5 py-1.5 text-xs text-ink-muted">
      {children}
    </span>
  )
}

function ReasonItem({ index, reason }: { index: number; reason: Reason }) {
  const [open, setOpen] = useState(false)
  const ex = SOURCE_EXPLAIN[reason.source] ?? { label: reason.source, why: '' }
  return (
    <div className="grid grid-cols-[22px_1fr] items-start gap-3">
      <div className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-tint text-[11px] font-black text-brand-600">
        {index + 1}
      </div>
      <div>
        <div className="text-[13.5px] leading-relaxed">{reason.text}</div>
        <button
          onClick={() => setOpen((o) => !o)}
          className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-bold text-brand-600 hover:text-brand-700"
        >
          {open ? '근거 원리 접기 ▴' : '근거가 된 원리 보기 ▾'}
        </button>
        {open && ex.why && (
          <div className="mt-2 rounded-panel border border-[#DCF0FB] bg-brand-tint2 p-3 text-[12.5px] leading-relaxed text-ink-muted">
            <div className="mb-1 font-extrabold text-brand-700">
              {ex.label}
              <span className="ml-1.5 font-semibold text-ink-soft">· {reason.source}</span>
            </div>
            {ex.why}
          </div>
        )}
      </div>
    </div>
  )
}

const STATUS_STYLE: Record<StrategyStatus, { label: string; cls: string }> = {
  picked: { label: '채택', cls: 'bg-brand text-white' },
  alternative: { label: '차선', cls: 'bg-[#EEF2F6] text-ink-muted' },
  baseline: { label: '기준선', cls: 'bg-[#F5F7F9] text-ink-soft' },
  rejected: { label: '탈락', cls: 'bg-[#F5F7F9] text-ink-soft' },
}

function TraceRow({
  s,
  selected,
  onClick,
}: {
  s: StrategyResult
  selected: boolean
  onClick: () => void
}) {
  const st = STATUS_STYLE[s.status]
  const isOut = s.status === 'rejected'
  const detail = s.rejectReason ?? s.reasons[0]?.text ?? ''
  return (
    <button
      onClick={onClick}
      className={`grid w-full grid-cols-[74px_1fr] items-start gap-3 border-t border-hairline py-3 text-left transition first:border-t-0 ${
        selected ? 'rounded-panel bg-brand-tint2 ring-1 ring-brand' : 'hover:bg-canvas'
      }`}
    >
      <div className={`ml-1 rounded-[8px] py-1 text-center text-[11px] font-extrabold ${st.cls}`}>{st.label}</div>
      <div>
        <div className={`text-[13.5px] font-bold ${isOut ? 'text-ink-soft line-through decoration-[#D4DDE6]' : 'text-ink'}`}>
          {s.name}
          {s.costUSD && !isOut && (
            <span className="ml-2 text-[12px] font-semibold text-ink-soft">{usd(s.costUSD.base)}/mo</span>
          )}
          {selected && <span className="ml-2 text-[11px] font-bold text-brand-600">▼ 흐름 표시 중</span>}
        </div>
        {detail && <div className="mt-0.5 text-[12.5px] leading-snug text-ink-muted">{detail}</div>}
      </div>
    </button>
  )
}

function ConfRow({ k, sub, level }: { k: string; sub: string; level: ConfidenceLevel }) {
  const cls =
    level === 'high'
      ? 'bg-[#E9F9EF] text-[#15803D]'
      : level === 'medium'
        ? 'bg-[#FFF7E8] text-[#B7791F]'
        : 'bg-[#FDECEC] text-[#C0392B]'
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-2.5 border-t border-hairline py-2.5 text-[13px] first:border-t-0">
      <div>
        <b className="font-bold">{k}</b>
        <br />
        <span className="text-[12px] text-ink-soft">{sub}</span>
      </div>
      <span className={`rounded-pill px-2.5 py-1 text-[11px] font-extrabold ${cls}`}>{CONF_LABEL[level]}</span>
    </div>
  )
}

function ConfidenceBadge({ level }: { level: ConfidenceLevel }) {
  const cls =
    level === 'high'
      ? 'bg-[#E9F9EF] text-[#15803D]'
      : level === 'medium'
        ? 'bg-[#FFF7E8] text-[#B7791F]'
        : 'bg-[#FDECEC] text-[#C0392B]'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-pill px-[11px] py-[5px] text-xs font-bold ${cls}`}>
      ● 신뢰도 {CONF_LABEL[level]}
    </span>
  )
}

function shortName(s: StrategyResult): string {
  const map: Record<string, string> = {
    single_high: '단일 고성능',
    single_light: '단일 경량',
    routing: 'Rule+Semantic',
    learned: 'Learned Router',
    cascade: 'Quality Cascade',
    hybrid: '하이브리드',
    managed: '관리형 라우터',
  }
  return map[s.key] ?? s.name
}
