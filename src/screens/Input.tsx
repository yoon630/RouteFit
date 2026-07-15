// Input (② 화면) — docs/ux-spec.md §2. 목업: routefit_input_screen_mockup.
// 간편/전문가 모드 + 운영방식 토글 + 업무 8+기타 + 실시간 미리보기(§1).
import { useMemo, useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import type {
  RouteFitInput,
  OperationMode,
  ManagedProvider,
  ModelVendor,
  QualityPriority,
  DataExport,
  TaskKey,
  OtherProfileKey,
} from '../types'
import { TASK_PRESETS, TASK_ORDER } from '../data/presets'
import { computeMonthlyUsage } from '../engine/usage'
import { baselineHighPerfCostUSD } from '../engine/cost'
import {
  PRICING_VERIFIED_AT,
  pickBaselineModelIds,
  getModel,
  modelOptions,
  modelsForVendors,
} from '../data/catalog'
import type { ModelOption } from '../data/catalog'

type InputProps = {
  value: RouteFitInput
  onChange: (next: RouteFitInput) => void
  onSubmit: () => void
  onBack: () => void
  onHome: () => void
}

const OP_MODES: { key: OperationMode; label: string }[] = [
  { key: 'managed', label: '관리형' },
  { key: 'self', label: '직접 구축' },
  { key: 'agnostic', label: '무관' },
]
const PROVIDERS: { key: ManagedProvider; label: string }[] = [
  { key: 'aws', label: 'AWS Bedrock' },
  { key: 'google', label: 'Google' },
  { key: 'azure', label: 'Azure' },
]
const VENDORS: { key: ModelVendor; label: string }[] = [
  { key: 'anthropic', label: 'Anthropic' },
  { key: 'openai', label: 'OpenAI' },
  { key: 'google', label: 'Google' },
]
const QUALITY: { key: QualityPriority; label: string }[] = [
  { key: 'cost', label: '비용 우선' },
  { key: 'balanced', label: '균형' },
  { key: 'quality', label: '품질 우선' },
]
const DATA_EXPORT: { key: DataExport; label: string }[] = [
  { key: 'allowed', label: '가능' },
  { key: 'limited', label: '제한적' },
  { key: 'forbidden', label: '불가능' },
]
const OTHER_PROFILE_OPTS: { key: OtherProfileKey; label: string }[] = [
  { key: 'short_short', label: '짧은 입력·짧은 출력' },
  { key: 'long_short', label: '긴 입력·짧은 출력' },
  { key: 'short_long', label: '짧은 입력·긴 출력' },
  { key: 'long_long', label: '긴 입력·긴 출력' },
  { key: 'expert', label: '직접 입력(전문가)' },
]

// 필수 입력 검증 — 사용자가 직접 채워야 진행 가능
function validateInput(v: RouteFitInput): string[] {
  const m: string[] = []
  if (!(v.budgetKRW > 0)) m.push('월 운영 예산')
  if (!(v.users > 0)) m.push('예상 사용자 수')
  if (!(v.requestsPerUserPerDay > 0)) m.push('1인당 일평균 요청')
  if (!v.operationMode) m.push('운영 방식')
  else if (v.operationMode === 'managed' && !v.managedProvider) m.push('관리형 클라우드')
  const hasTask = v.tasks.length > 0 || !!(v.otherTask && v.otherTask.name.trim())
  if (!hasTask) m.push('주요 업무')
  if (!v.qualityPriority) m.push('품질 우선순위')
  if (!v.dataExport) m.push('데이터 반출')
  return m
}

export default function Input({ value, onChange, onSubmit, onBack, onHome }: InputProps) {
  const set = <K extends keyof RouteFitInput>(key: K, v: RouteFitInput[K]) =>
    onChange({ ...value, [key]: v })

  const usage = useMemo(() => computeMonthlyUsage(value), [value])
  const modelOpts = useMemo(() => modelOptions(value.modelVendors), [value.modelVendors])
  // 선호 추론 모델을 지정했으면 그것, 아니면 공급자 기준 자동
  const baselineModelId =
    value.preferredHighModelId ?? pickBaselineModelIds(value.modelVendors).highPerfId
  const baseline = useMemo(
    () => baselineHighPerfCostUSD(usage, baselineModelId),
    [usage, baselineModelId],
  )
  const baselineModelName = getModel(baselineModelId)?.display_name ?? baselineModelId

  const toggleTask = (t: TaskKey) => {
    const has = value.tasks.includes(t)
    set('tasks', has ? value.tasks.filter((x) => x !== t) : [...value.tasks, t])
  }

  const toggleVendor = (v: ModelVendor) => {
    const has = value.modelVendors.includes(v)
    const nextVendors = has
      ? value.modelVendors.filter((x) => x !== v)
      : [...value.modelVendors, v]
    // 공급자를 좁혀서 후보에서 빠진 선호 모델은 자동으로 해제
    const allowed = new Set(modelsForVendors(nextVendors).map((m) => m.model_id))
    const keep = (id?: string) => (id && allowed.has(id) ? id : undefined)
    onChange({
      ...value,
      modelVendors: nextVendors,
      preferredLightModelId: keep(value.preferredLightModelId),
      preferredHighModelId: keep(value.preferredHighModelId),
    })
  }

  const otherOn = value.otherTask != null
  const toggleOther = () =>
    set('otherTask', otherOn ? undefined : { name: '', profile: 'long_short' })

  const missing = validateInput(value)
  const valid = missing.length === 0

  return (
    <div className="mx-auto max-w-content px-5 py-6">
      {/* header */}
      <div className="mb-4 flex items-center justify-between">
        <button
          onClick={onHome}
          aria-label="홈으로"
          className="text-lg font-extrabold tracking-tight transition hover:opacity-70"
        >
          Route<span className="text-brand-600">Fit</span>
        </button>
        <button onClick={onBack} className="text-xs font-semibold text-ink-soft hover:text-ink-muted">
          ← 랜딩
        </button>
      </div>
      <Steps />

      <h2 className="mb-1 text-[22px] font-extrabold tracking-tight">기업 조건을 입력하세요</h2>
      <p className="mb-[18px] text-[13px] text-ink-soft">
        사용자 수만으로는 비용을 알 수 없어요. 요청 빈도·업무 유형까지 받아야 진짜 라우팅 전략이 나와요.
      </p>

      <div className="grid grid-cols-1 items-start gap-3.5 md:grid-cols-[1.5fr_1fr]">
        {/* FORM */}
        <div className="rounded-card border border-hairline bg-white p-5 shadow-card">
          {/* mode toggle */}
          <div className="mb-[18px] inline-flex rounded-panel border border-hairline bg-canvas p-[3px]">
            {(['simple', 'expert'] as const).map((m) => {
              const on = (m === 'expert') === value.expert.enabled
              return (
                <button
                  key={m}
                  onClick={() => set('expert', { ...value.expert, enabled: m === 'expert' })}
                  className={`rounded-[9px] px-[15px] py-[7px] text-[12.5px] font-bold ${
                    on ? 'bg-white text-brand-600 shadow-sm' : 'text-ink-soft'
                  }`}
                >
                  {m === 'simple' ? '간편 모드' : '전문가 모드'}
                </button>
              )
            })}
          </div>

          <Field label="월 운영 예산" hint="결과를 예산 대비로 색칠해요">
            <NumberInput
              value={value.budgetKRW}
              onChange={(v) => set('budgetKRW', v)}
              unit="KRW / 월"
              placeholder="예: 3,000,000"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="예상 사용자 수">
              <NumberInput value={value.users} onChange={(v) => set('users', v)} unit="명" placeholder="예: 1,000" />
            </Field>
            <Field label="1인당 일평균 요청">
              <NumberInput
                value={value.requestsPerUserPerDay}
                onChange={(v) => set('requestsPerUserPerDay', v)}
                unit="회"
                placeholder="예: 5"
              />
            </Field>
          </div>

          {/* operation mode + managed sub-toggle */}
          <Field label="운영 방식 선호" hint="선호일 뿐, 제약이 이기면 결과에서 뒤집혀요">
            <Segmented
              options={OP_MODES}
              value={value.operationMode}
              onChange={(v) => set('operationMode', v)}
            />
            {value.operationMode === 'managed' && (
              <div className="mt-2.5 rounded-panel border border-[#DCF0FB] bg-brand-tint2 p-2.5">
                <div className="mb-2 text-[11.5px] font-bold text-brand-700">어느 클라우드?</div>
                <Segmented
                  options={PROVIDERS}
                  value={value.managedProvider}
                  onChange={(v) => set('managedProvider', v)}
                />
              </div>
            )}
          </Field>

          {/* model vendor preference */}
          <Field label="모델 공급자 선호" hint="이미 결제 중이거나 선호하는 회사 · 복수 선택 · 없으면 무관(전체 비교)">
            <div className="flex flex-wrap gap-[7px]">
              {VENDORS.map((v) => (
                <Chip key={v.key} on={value.modelVendors.includes(v.key)} onClick={() => toggleVendor(v.key)}>
                  {v.label}
                </Chip>
              ))}
              {value.modelVendors.length === 0 && (
                <span className="self-center text-[11.5px] font-semibold text-ink-soft">= 무관 (전체 비교)</span>
              )}
            </div>
          </Field>

          {/* preferred models by role */}
          <Field label="선호 모델 (선택)" hint="역할별로 콕 집어 지정 · 비우면 공급자 기준 자동">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <ModelSelect
                roleLabel="경량 모델"
                value={value.preferredLightModelId}
                options={modelOpts}
                onChange={(v) => set('preferredLightModelId', v)}
              />
              <ModelSelect
                roleLabel="추론(고성능) 모델"
                value={value.preferredHighModelId}
                options={modelOpts}
                onChange={(v) => set('preferredHighModelId', v)}
              />
            </div>
          </Field>

          {/* tasks */}
          <Field label="주요 업무" hint="여러 개 선택 가능 · 토큰·품질 프리셋 자동 적용">
            <div className="flex flex-wrap gap-[7px]">
              {TASK_ORDER.map((t) => (
                <Chip key={t} on={value.tasks.includes(t)} onClick={() => toggleTask(t)}>
                  {TASK_PRESETS[t].label}
                </Chip>
              ))}
              <Chip on={otherOn} dashed onClick={toggleOther}>
                ＋ 기타 (직접 입력)
              </Chip>
            </div>

            {otherOn && value.otherTask && (
              <div className="mt-3.5 rounded-panel border border-[#DCF0FB] bg-brand-tint2 p-[15px]">
                <div className="mb-2.5 text-xs font-extrabold text-brand-700">✎ 기타 업무 입력</div>
                <input
                  value={value.otherTask.name}
                  onChange={(e) => set('otherTask', { ...value.otherTask!, name: e.target.value })}
                  placeholder="예: 계약서 리스크 검토, 의료 상담 요약 …"
                  className="mb-3 w-full rounded-[11px] border border-[#CFE9F8] bg-white px-3 py-2.5 text-[13.5px] outline-none placeholder:text-ink-soft focus:border-brand focus:ring-2 focus:ring-brand-tint"
                />
                <div className="mb-2 text-[11.5px] font-bold text-ink-muted">
                  이 업무는 어느 프로필에 가장 가깝나요?{' '}
                  <span className="font-medium text-ink-soft">(토큰·품질 프리셋을 빌려와요)</span>
                </div>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {OTHER_PROFILE_OPTS.map((o) => {
                    const on = value.otherTask!.profile === o.key
                    return (
                      <button
                        key={o.key}
                        onClick={() => set('otherTask', { ...value.otherTask!, profile: o.key })}
                        className={`rounded-[9px] border px-2.5 py-1.5 text-[11.5px] font-semibold ${
                          on
                            ? 'border-brand bg-brand font-extrabold text-white'
                            : 'border-[#D6E6F0] bg-white text-ink-muted'
                        }`}
                      >
                        {o.label}
                      </button>
                    )
                  })}
                </div>
                <div className="flex gap-2 rounded-[10px] border border-dashed border-[#CFE0EC] bg-white p-[10px] text-[11px] leading-snug text-ink-muted">
                  <span className="font-black text-warn">⚠</span>
                  <div>
                    프리셋이 없는 업무라{' '}
                    {value.otherTask.profile === 'expert' ? '전문가 모드에서 직접' : '위 프로필의 일반값으로'}{' '}
                    추정돼요. 이 선택은 <b className="text-warn">결과의 품질 신뢰도를 '보통'으로 낮춰</b> 표시돼요.
                  </div>
                </div>
              </div>
            )}
          </Field>

          <Field label="품질 우선순위">
            <Segmented options={QUALITY} value={value.qualityPriority} onChange={(v) => set('qualityPriority', v)} />
          </Field>

          <Field label="데이터 반출" last={!value.expert.enabled}>
            <Segmented options={DATA_EXPORT} value={value.dataExport} onChange={(v) => set('dataExport', v)} />
          </Field>

          {/* expert section */}
          {value.expert.enabled && <ExpertSection value={value} onChange={onChange} />}

          {!valid && (
            <div className="mt-[18px] rounded-panel border border-[#F6D98A] bg-[#FFF7E8] px-3.5 py-2.5 text-[12px] font-semibold text-[#B7791F]">
              입력이 필요해요 · {missing.join(' · ')}
            </div>
          )}
          <button
            onClick={onSubmit}
            disabled={!valid}
            className={`mt-3 w-full rounded-[14px] py-[15px] text-[15px] font-extrabold text-white transition ${
              valid
                ? 'bg-[linear-gradient(90deg,#38BDF8,#0EA5E9)] shadow-cta'
                : 'cursor-not-allowed bg-[#CBD5E1]'
            }`}
          >
            전략 설계하기 →
          </button>
        </div>

        {/* LIVE PREVIEW */}
        <div className="sticky top-2.5 rounded-card border border-hairline bg-white p-5 shadow-card">
          <div className="mb-3.5 flex items-center gap-1.5 text-xs font-extrabold text-brand-600">
            <span className="h-[7px] w-[7px] rounded-full bg-brand" />
            실시간 미리보기
          </div>
          <div className="text-xs leading-relaxed text-ink-soft">
            <span className="text-ink-muted">월 요청 수</span>
            <br />
            {value.users.toLocaleString()}명 × {value.requestsPerUserPerDay}회 ×{' '}
            {(value.expert.enabled && value.expert.activeDaysPerMonth) || 22}일
          </div>
          <div className="mt-3.5 border-t border-hairline pt-3.5">
            <Metric k="월 요청 수" v={usage.monthlyRequests.toLocaleString()} unit="건" />
            <Metric k="월 입력 토큰" v={fmtM(usage.monthlyInputTokens)} />
            <Metric k="월 출력 토큰" v={fmtM(usage.monthlyOutputTokens)} />
            <Metric
              k="단일 고성능 기준"
              v={baseline != null ? `≈ $${Math.round(baseline).toLocaleString()}` : '—'}
              unit={baseline != null ? '/mo' : ''}
              sky
            />
          </div>
          <div className="mt-3 text-[10.5px] leading-snug text-ink-soft">
            ※ 선택 업무 프리셋 평균 입력 {usage.avgInputTokens.toLocaleString()} / 출력{' '}
            {usage.avgOutputTokens.toLocaleString()} 토큰 기준. 전문가 모드에서 덮어쓸 수 있어요.
            {usage.usesEstimatedProfile && (
              <span className="text-warn"> · 기타 업무 포함 → 신뢰도 하향 예정</span>
            )}
            <br />
            가격 기준: {PRICING_VERIFIED_AT} · {baselineModelName} (참조)
          </div>
        </div>
      </div>
    </div>
  )
}

/* --- 하위 프리미티브 --- */

function Steps() {
  return (
    <div className="mb-3.5 flex items-center gap-1.5 text-[11.5px] text-ink-soft">
      <span>①&nbsp;시작</span>
      <span className="h-1.5 w-1.5 rounded-full bg-[#DCE3EA]" />
      <b className="text-brand-600">②&nbsp;조건 입력</b>
      <span className="h-1.5 w-1.5 rounded-full bg-brand" />
      <span>③&nbsp;추천 결과</span>
    </div>
  )
}

function Field({
  label,
  hint,
  last,
  children,
}: {
  label: string
  hint?: string
  last?: boolean
  children: ReactNode
}) {
  return (
    <div className={last ? '' : 'mb-4'}>
      <div className="mb-[7px] flex items-center gap-1.5 text-[12.5px] font-bold text-ink-muted">
        {label}
        {hint && <span className="text-[11px] font-medium text-ink-soft">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function NumberInput({
  value,
  onChange,
  unit,
  placeholder,
}: {
  value: number
  onChange: (v: number) => void
  unit?: string
  placeholder?: string
}) {
  // 숫자만 저장(text=digits), 표시는 천단위 콤마. 빈 칸 허용 + 앞자리 0 정리.
  const [text, setText] = useState(() => (value > 0 ? String(value) : ''))

  useEffect(() => {
    if (Number(text || '0') !== value) setText(value > 0 ? String(value) : '')
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps

  const handle = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '')
    setText(digits)
    onChange(digits === '' ? 0 : Number(digits))
  }

  const display = text === '' ? '' : Number(text).toLocaleString('en-US')

  return (
    <div className="flex items-center justify-between rounded-[12px] border border-[#E3E8EE] bg-white px-3.5 py-2.5 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand-tint">
      <input
        type="text"
        inputMode="numeric"
        value={display}
        placeholder={placeholder}
        onChange={(e) => handle(e.target.value)}
        className="w-full bg-transparent text-sm outline-none placeholder:text-ink-soft"
      />
      {unit && <span className="ml-2 shrink-0 text-[12.5px] text-ink-soft">{unit}</span>}
    </div>
  )
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[]
  value: T | undefined
  onChange: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.key === value
        return (
          <button
            key={o.key}
            onClick={() => onChange(o.key)}
            className={`min-w-[60px] flex-1 rounded-[11px] border px-1.5 py-2.5 text-center text-[12.5px] font-semibold ${
              on
                ? 'border-brand bg-brand-tint font-extrabold text-brand-600'
                : 'border-[#E3E8EE] bg-white text-ink-muted'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function Chip({
  on,
  dashed,
  onClick,
  children,
}: {
  on: boolean
  dashed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-pill border px-[13px] py-2 text-[12.5px] font-semibold ${
        on
          ? 'border-brand bg-brand-tint font-extrabold text-brand-600'
          : `${dashed ? 'border-dashed border-[#C6D0DA]' : 'border-[#E3E8EE]'} bg-white text-ink-muted`
      }`}
    >
      {on && !dashed ? '✓ ' : ''}
      {children}
    </button>
  )
}

function ModelSelect({
  roleLabel,
  value,
  options,
  onChange,
}: {
  roleLabel: string
  value?: string
  options: ModelOption[]
  onChange: (v: string | undefined) => void
}) {
  return (
    <label className="block">
      <div className="mb-1.5 text-[11.5px] font-bold text-ink-muted">{roleLabel}</div>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
        className="w-full rounded-[11px] border border-[#E3E8EE] bg-white px-3 py-2.5 text-[12.5px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand-tint"
      >
        <option value="">자동 (공급자 기준)</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function ExpertSection({
  value,
  onChange,
}: {
  value: RouteFitInput
  onChange: (next: RouteFitInput) => void
}) {
  const ex = value.expert
  const setEx = (patch: Partial<typeof ex>) => onChange({ ...value, expert: { ...ex, ...patch } })

  return (
    <div className="mt-4 rounded-panel border border-[#DCF0FB] bg-brand-tint2 p-[15px]">
      <div className="mb-3 text-xs font-extrabold text-brand-700">전문가 입력 (프리셋을 덮어씀)</div>
      <div className="grid grid-cols-2 gap-3">
        <MiniNum label="월 사용일수" value={ex.activeDaysPerMonth} onChange={(v) => setEx({ activeDaysPerMonth: v })} placeholder="22" />
        <MiniNum label="평균 입력 토큰" value={ex.avgInputTokens} onChange={(v) => setEx({ avgInputTokens: v })} placeholder="자동" />
        <MiniNum label="평균 출력 토큰" value={ex.avgOutputTokens} onChange={(v) => setEx({ avgOutputTokens: v })} placeholder="자동" />
        <MiniNum label="최대 허용 지연(ms)" value={ex.maxLatencyMs} onChange={(v) => setEx({ maxLatencyMs: v })} placeholder="예: 3000" />
        <MiniPct label="캐시 적중률" value={ex.cacheHitRate} onChange={(v) => setEx({ cacheHitRate: v })} />
        <MiniPct label="Batch 가능 비율" value={ex.batchRatio} onChange={(v) => setEx({ batchRatio: v })} />
      </div>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-ink-muted">
        <input
          type="checkbox"
          checked={!!ex.hasEvalData}
          onChange={(e) => setEx({ hasEvalData: e.target.checked })}
          className="h-4 w-4 accent-brand-600"
        />
        평가 데이터(질문·모델별 답변·선호) 보유 — 학습형 라우터 후보 + 품질 신뢰도 상향
      </label>
    </div>
  )
}

function MiniNum({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value?: number
  onChange: (v: number | undefined) => void
  placeholder?: string
}) {
  return (
    <label className="block">
      <div className="mb-1 text-[11px] font-bold text-ink-muted">{label}</div>
      <input
        type="number"
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
        className="w-full rounded-[10px] border border-[#CFE9F8] bg-white px-2.5 py-2 text-[13px] outline-none placeholder:text-ink-soft focus:border-brand"
      />
    </label>
  )
}

function MiniPct({
  label,
  value,
  onChange,
}: {
  label: string
  value?: number
  onChange: (v: number | undefined) => void
}) {
  // 0..1 저장, % 표시
  return (
    <label className="block">
      <div className="mb-1 text-[11px] font-bold text-ink-muted">{label} (%)</div>
      <input
        type="number"
        value={value != null ? Math.round(value * 100) : ''}
        placeholder="0"
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value) / 100)}
        className="w-full rounded-[10px] border border-[#CFE9F8] bg-white px-2.5 py-2 text-[13px] outline-none placeholder:text-ink-soft focus:border-brand"
      />
    </label>
  )
}

function Metric({ k, v, unit, sky }: { k: string; v: string; unit?: string; sky?: boolean }) {
  return (
    <div className="mb-[9px] flex items-baseline justify-between">
      <span className="text-xs text-ink-soft">{k}</span>
      <span className={`text-base font-extrabold tracking-tight ${sky ? 'text-brand-600' : ''}`}>
        {v}
        {unit && <span className="text-[11px] font-semibold text-ink-soft"> {unit}</span>}
      </span>
    </div>
  )
}

function fmtM(tokens: number): string {
  return `${(tokens / 1_000_000).toFixed(1)}M`
}
