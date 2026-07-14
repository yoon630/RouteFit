import type {
  RouteFitInput,
  MonthlyUsage,
  StrategyKey,
  StrategyResult,
  StrategyStatus,
  Reason,
  CostScenarios,
  Confidence,
  ConfidenceLevel,
  Recommendation,
  ModelPlan,
} from '../types'
import { computeMonthlyUsage, effectiveProfile } from './usage'
import { segmentCostUSD, resolveModelPrice } from './cost'
import { pickBaselineModelIds, getModel } from '../data/catalog'

// 전략 결정·설명 생성 (docs/strategy-mapping.md). 선호는 신호일 뿐, 제약이 이긴다.

// 라우팅/캐스케이드/하이브리드 기본 파라미터
const ROUTING = { lightShare: 0.8, heavyShare: 0.2 }
const LEARNED = { lightShare: 0.85, heavyShare: 0.15 }
const HYBRID = { directHeavy: 0.2, escalationOfLight: 0.1 }
const LATENCY_CASCADE_MIN_MS = 1500 // 이보다 낮으면 캐스케이드 2회 호출 위험
const HOLD_REQUEST_THRESHOLD = 20_000 // 월 요청 이보다 적으면 라우팅 보류 후보 강화

const SCENARIO = { conservative: 0.9, base: 1.0, aggressive: 1.15 }

function scenarios(base: number): CostScenarios {
  return {
    conservative: base * SCENARIO.conservative,
    base,
    aggressive: base * SCENARIO.aggressive,
  }
}

export function buildRecommendation(input: RouteFitInput): Recommendation {
  const usage = computeMonthlyUsage(input)
  const { profile } = effectiveProfile(input)
  const auto = pickBaselineModelIds(input.modelVendors)
  const lightModelId = input.preferredLightModelId ?? auto.lightId
  const heavyModelId = input.preferredHighModelId ?? auto.highPerfId

  const lp = resolveModelPrice(lightModelId, usage.avgInputTokens)
  const hp = resolveModelPrice(heavyModelId, usage.avgInputTokens)

  const I = usage.monthlyInputTokens
  const O = usage.monthlyOutputTokens
  const c = usage.cacheHitRate
  const b = usage.batchRatio

  // --- 전략별 비용 (§2–§9) ---
  const seg = (frac: number, price: typeof lp) =>
    price ? segmentCostUSD(I * frac, O * frac, price, c, b) : 0

  const lightQ = profile.qualitySuccess.light
  const heavyQ = profile.qualitySuccess.heavy
  const cascadeEsc = clamp(1 - lightQ, 0.05, 0.4) // 경량 실패분이 에스컬레이션

  const costSingleHigh = seg(1, hp)
  const costSingleLight = seg(1, lp)
  const costRouting = seg(ROUTING.lightShare, lp) + seg(ROUTING.heavyShare, hp)
  const costLearned = seg(LEARNED.lightShare, lp) + seg(LEARNED.heavyShare, hp)
  const costCascade = seg(1, lp) + seg(cascadeEsc, hp)
  const hybridHeavyEff = HYBRID.directHeavy + (1 - HYBRID.directHeavy) * HYBRID.escalationOfLight
  const costHybrid =
    seg(HYBRID.directHeavy, hp) +
    seg(1 - HYBRID.directHeavy, lp) +
    seg((1 - HYBRID.directHeavy) * HYBRID.escalationOfLight, hp)
  const costManaged = costRouting // 관리형도 경량/고성능 분배 (MVP 근사)

  // 단일 고성능(캐시·batch 적용)을 비교 기준선으로 사용 — 비용비교 바와 동일 기준
  const baselineHighUSD = costSingleHigh > 0 ? costSingleHigh : null

  // --- 품질 추정 (§11). 캐스케이드/하이브리드는 항상 고성능(heavy) 품질을 넘을 수 없음 → 상한 ---
  const qRouting = ROUTING.lightShare * lightQ + ROUTING.heavyShare * heavyQ
  const qLearned = LEARNED.lightShare * lightQ + LEARNED.heavyShare * heavyQ
  const qCascade = Math.min(lightQ + (1 - lightQ) * heavyQ, heavyQ)
  const qHybrid = Math.min(
    HYBRID.directHeavy * heavyQ + (1 - HYBRID.directHeavy) * (lightQ + (1 - lightQ) * heavyQ),
    heavyQ,
  )

  const lightName = getModel(lightModelId)?.display_name ?? lightModelId
  const heavyName = getModel(heavyModelId)?.display_name ?? heavyModelId

  // --- 후보 정의 ---
  const managedRejected = (input.dataExport ?? 'allowed') !== 'allowed' || input.operationMode === 'self'
  const cascadeLatencyBad =
    input.expert.enabled && input.expert.maxLatencyMs != null && input.expert.maxLatencyMs < LATENCY_CASCADE_MIN_MS
  const hasEval = !!(input.expert.enabled && input.expert.hasEvalData)
  const lowTraffic = usage.monthlyRequests < HOLD_REQUEST_THRESHOLD

  const candidates: StrategyResult[] = [
    mk('single_high', '단일 고성능', '—', scenarios(costSingleHigh), heavyQ, { heavyModelId }, [
      { text: `${heavyName} 하나로 모든 요청 처리 — 품질 상한, 비용 기준선`, source: '§2' },
    ]),
    mk('single_light', '단일 경량', '—', scenarios(costSingleLight), lightQ, { lightModelId }, [
      { text: `${lightName} 하나로 처리 — 비용 하한, 복잡 요청 품질 위험`, source: '§2' },
    ]),
    mk(
      'routing',
      'Rule + Semantic Routing',
      '생성 前',
      scenarios(costRouting),
      qRouting,
      { lightModelId, heavyModelId, lightShare: ROUTING.lightShare, heavyShare: ROUTING.heavyShare },
      [
        { text: `업무 분류로 쉬운 ${pct(ROUTING.lightShare)}는 경량, 나머지는 고성능`, source: '§3' },
        { text: '규칙·임베딩 기반이라 라우터 비용 거의 없음', source: '§4' },
      ],
    ),
    mk(
      'learned',
      'Learned Router (RouteLLM 계열)',
      '생성 前',
      scenarios(costLearned),
      qLearned,
      { lightModelId, heavyModelId, lightShare: LEARNED.lightShare, heavyShare: LEARNED.heavyShare },
      [{ text: '선호 데이터로 학습한 라우터가 더 정확히 분배', source: '§3' }],
    ),
    mk(
      'cascade',
      'Quality Cascade (FrugalGPT형)',
      '생성 後',
      scenarios(costCascade),
      qCascade,
      { lightModelId, heavyModelId, escalationRate: cascadeEsc },
      [
        { text: `전체를 경량으로 처리 후 품질 미달 ${pct(cascadeEsc)}만 고성능 에스컬레이션`, source: '§5' },
      ],
    ),
    mk(
      'hybrid',
      'Semantic Routing + Quality Cascade',
      '생성 前+後',
      scenarios(costHybrid),
      qHybrid,
      {
        lightModelId,
        heavyModelId,
        directHeavyShare: HYBRID.directHeavy,
        escalationRate: HYBRID.escalationOfLight,
      },
      [
        { text: `어려운 ${pct(HYBRID.directHeavy)}는 바로 고성능, 나머지는 경량+품질 안전망`, source: '§6' },
        { text: `실호출 고성능 ${pct(hybridHeavyEff)} — 품질 유지하며 비용 절감`, source: '§1-9' },
      ],
    ),
    mk('managed', '관리형 라우터', '벤더', scenarios(costManaged), qRouting, { lightModelId, heavyModelId }, [
      { text: '단일 엔드포인트로 빠른 도입 — 클라우드 관리 편의', source: '§6' },
    ]),
    mk('hold', '라우팅 도입 보류', '—', scenarios(Math.min(costSingleLight, costSingleHigh)), heavyQ, {}, [
      { text: '트래픽·모델비가 작으면 라우터 비용·지연·복잡도가 이득보다 큼', source: '§12' },
    ]),
  ]

  // --- Hard Constraint Filter (§10) ---
  for (const s of candidates) {
    if (s.key === 'managed' && managedRejected) {
      s.status = 'rejected'
      s.rejectReason =
        input.operationMode === 'self'
          ? '직접 구축을 선호하여 관리형 제외'
          : '데이터 반출 제한과 충돌 — 클라우드 관리형 탈락'
      s.reasons.push({
        text: s.rejectReason,
        source: input.operationMode === 'self' ? 'input:operation_mode' : 'input:data_export',
      })
    }
    if (s.key === 'cascade' && cascadeLatencyBad) {
      s.status = 'rejected'
      s.rejectReason = `허용 지연 ${input.expert.maxLatencyMs}ms — 캐스케이드 2회 호출 위험`
      s.reasons.push({ text: s.rejectReason, source: 'input:latency' })
    }
    if (s.key === 'learned' && !hasEval) {
      // 탈락은 아니고 차선으로 강등
      s.status = 'alternative'
      s.reasons.push({ text: '평가 데이터 부족 — 학습형 강점 못 살림 (자체 평가셋 확보 시 재검토)', source: '§11' })
    }
  }

  // --- 점수화 (§10) ---
  const weights = qualityWeights(input.qualityPriority ?? 'balanced')
  const eligible = candidates.filter((s) => s.status !== 'rejected')
  const maxCost = Math.max(...eligible.map((s) => s.costUSD?.base ?? 0), 1)
  const qs = eligible.map((s) => s.qualityEst)
  const minQ = Math.min(...qs)
  const maxQ = Math.max(...qs)

  for (const s of candidates) {
    if (s.status === 'rejected') {
      s.score = -1
      continue
    }
    const costNorm = (s.costUSD?.base ?? 0) / maxCost
    const qNorm = maxQ > minQ ? (s.qualityEst - minQ) / (maxQ - minQ) : 1
    let score = weights.cost * (1 - costNorm) + weights.quality * qNorm
    // 선호 가점 (제약을 못 이김)
    if (input.operationMode === 'managed' && s.key === 'managed') score += 0.08
    if (input.operationMode === 'self' && (s.key === 'routing' || s.key === 'learned' || s.key === 'cascade' || s.key === 'hybrid')) score += 0.04
    if (hasEval && s.key === 'learned') score += 0.06
    if (lowTraffic && s.key === 'hold') score += 0.25
    if (!lowTraffic && s.key === 'hold') score -= 0.3
    // 운영 복잡도 소폭 감점
    if (s.key === 'learned') score -= 0.04
    if (s.key === 'hybrid') score -= 0.02
    s.score = score
  }

  // --- 채택/차선/기준선 지정 ---
  const rank = [...candidates].filter((s) => s.status !== 'rejected').sort((a, b) => b.score - a.score)
  const picked = rank[0]
  for (const s of candidates) {
    if (s.status === 'rejected') continue
    if (s === picked) {
      s.status = 'picked'
    } else if (s.key === 'single_high' || s.key === 'single_light') {
      s.status = 'baseline'
    } else {
      s.status = 'alternative'
    }
  }

  // 채택 전략에 예산·절감 근거 추가
  if (picked.costUSD && baselineHighUSD) {
    const saving = Math.round((1 - picked.costUSD.base / baselineHighUSD) * 100)
    if (saving > 0) {
      picked.reasons.unshift({
        text: `단일 고성능 대비 약 ${saving}% 절감하며 제약(품질·지연·반출)을 만족`,
        source: '§1-9',
      })
    }
  }

  const confidence = deriveConfidence(usage, hasEval)

  return {
    usage,
    baselineHighUSD,
    lightModelId,
    heavyModelId,
    lightModelName: lightName,
    heavyModelName: heavyName,
    strategies: candidates,
    picked,
    confidence,
  }
}

// --- helpers ---

function mk(
  key: StrategyKey,
  name: string,
  layer: string,
  costUSD: CostScenarios,
  qualityEst: number,
  plan: ModelPlan,
  reasons: Reason[],
): StrategyResult {
  const status: StrategyStatus = 'alternative'
  return { key, name, layer, status, costUSD, qualityEst, plan, reasons, score: 0 }
}

function qualityWeights(p: RouteFitInput['qualityPriority']): { cost: number; quality: number } {
  if (p === 'cost') return { cost: 0.75, quality: 0.25 }
  if (p === 'quality') return { cost: 0.25, quality: 0.75 }
  return { cost: 0.5, quality: 0.5 }
}

function deriveConfidence(usage: MonthlyUsage, hasEval: boolean): Confidence {
  const price: ConfidenceLevel = 'high' // 공식 가격 기반 (manual seed)
  const usageLvl: ConfidenceLevel = usage.usesEstimatedProfile ? 'medium' : 'high'
  const quality: ConfidenceLevel = hasEval ? 'high' : 'medium'
  const overall = lowestLevel([price, usageLvl, quality])
  return { price, usage: usageLvl, quality, overall }
}

const LEVEL_RANK: Record<ConfidenceLevel, number> = { high: 3, medium: 2, low: 1 }
function lowestLevel(levels: ConfidenceLevel[]): ConfidenceLevel {
  return levels.reduce((lo, l) => (LEVEL_RANK[l] < LEVEL_RANK[lo] ? l : lo), 'high' as ConfidenceLevel)
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function pct(frac: number): string {
  return `${Math.round(frac * 100)}%`
}
