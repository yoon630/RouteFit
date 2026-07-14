// RouteFit 도메인 타입 — docs/ux-spec.md §2 (입력 스키마) 기준.

export type OperationMode = 'managed' | 'self' | 'agnostic'
export type ManagedProvider = 'aws' | 'google' | 'azure'
/** 모델 공급자 선호 — 이미 계약/결제 중이거나 선호하는 회사 (운영 방식과 별개 축) */
export type ModelVendor = 'anthropic' | 'openai' | 'google'
export type QualityPriority = 'cost' | 'balanced' | 'quality'
export type DataExport = 'allowed' | 'limited' | 'forbidden'

export type TaskKey =
  | 'enterprise_qa'
  | 'customer_support'
  | 'doc_analysis'
  | 'coding'
  | 'translation'
  | 'classification'
  | 'content'
  | 'agent'

/** 기타 업무가 빌려오는 입출력 길이 프로필 (docs/ux-spec.md §2.1 기타 규칙) */
export type OtherProfileKey = 'short_short' | 'long_short' | 'short_long' | 'long_long' | 'expert'

/** 업무별 토큰·캐시·batch·품질 프리셋 */
export interface TaskProfile {
  avgInputTokens: number
  avgOutputTokens: number
  cacheHitRate: number // 0..1
  batchRatio: number // 0..1
  qualitySuccess: { light: number; heavy: number } // 0..1
}

/** 전문가 모드 override (프리셋을 덮어씀). enabled=false면 무시 */
export interface ExpertOverrides {
  enabled: boolean
  activeDaysPerMonth?: number
  avgInputTokens?: number
  avgOutputTokens?: number
  cacheHitRate?: number // 0..1
  batchRatio?: number // 0..1
  hasEvalData?: boolean
  maxLatencyMs?: number
  lockedCloud?: ManagedProvider
}

export interface RouteFitInput {
  budgetKRW: number
  users: number
  requestsPerUserPerDay: number
  /** 미선택 허용 (사용자가 직접 골라야 진행) */
  operationMode?: OperationMode
  managedProvider?: ManagedProvider
  /** 선호 모델 공급자 (복수). 비어 있으면 무관 = 전체 비교 */
  modelVendors: ModelVendor[]
  /** 역할별 선호 모델 (선택). undefined면 공급자 기준 자동 선택 */
  preferredLightModelId?: string
  preferredHighModelId?: string
  tasks: TaskKey[]
  otherTask?: { name: string; profile: OtherProfileKey }
  qualityPriority?: QualityPriority
  dataExport?: DataExport
  expert: ExpertOverrides
}

// --- 추천 결과 (docs/strategy-mapping.md) ---

export type StrategyKey =
  | 'single_high'
  | 'single_light'
  | 'routing'
  | 'learned'
  | 'cascade'
  | 'hybrid'
  | 'managed'
  | 'hold'

export type StrategyStatus = 'picked' | 'alternative' | 'rejected' | 'baseline'

/** 근거 (출처 태그 포함) — 결과 화면 "왜 이 전략" / Decision Trace로 직결 */
export interface Reason {
  text: string
  source: string // 예: 'input:data_export' | '§6' | '§10' | '§1-9'
}

export interface ModelPlan {
  lightModelId?: string
  heavyModelId?: string
  lightShare?: number
  heavyShare?: number
  directHeavyShare?: number
  escalationRate?: number
}

export interface CostScenarios {
  conservative: number
  base: number
  aggressive: number
}

export interface StrategyResult {
  key: StrategyKey
  name: string
  layer: string
  status: StrategyStatus
  costUSD: CostScenarios | null
  qualityEst: number // 0..1
  plan: ModelPlan
  reasons: Reason[]
  rejectReason?: string
  score: number
}

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export interface Confidence {
  price: ConfidenceLevel
  usage: ConfidenceLevel
  quality: ConfidenceLevel
  overall: ConfidenceLevel
}

export interface Recommendation {
  usage: MonthlyUsage
  baselineHighUSD: number | null
  lightModelId: string
  heavyModelId: string
  lightModelName: string
  heavyModelName: string
  strategies: StrategyResult[]
  picked: StrategyResult
  confidence: Confidence
}

/** §1 월 사용량 파생값 */
export interface MonthlyUsage {
  monthlyRequests: number
  avgInputTokens: number
  avgOutputTokens: number
  monthlyInputTokens: number
  monthlyOutputTokens: number
  cacheHitRate: number
  batchRatio: number
  /** 프리셋 없이 추정된 값이 섞였는지 → 신뢰도 하향 신호 */
  usesEstimatedProfile: boolean
}
