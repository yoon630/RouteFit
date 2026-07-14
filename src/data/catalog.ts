import rawCatalog from '../../catalog/pricing.seed.json'

// 가격 카탈로그 로딩 + 가격 규칙 해석 (docs/pricing-catalog.md).
// 현재는 manual seed. 이후 빌드타임 동기화가 catalog.json으로 대체.

export interface PriceRule {
  channel: string
  mode: string // standard | batch | flex | priority
  condition?: { input_tokens_lte?: number; input_tokens_gt?: number }
  effective_from?: string
  effective_to?: string
  input?: number
  output?: number
  cached_input?: number | null
  cache_read?: number | null
  cache_write?: number | null
}

export interface ModelEntry {
  provider: string
  model_id: string
  display_name: string
  generation: string
  status: string
  modalities: { text_in: boolean | null; image_in: boolean | null; audio_in: boolean | null }
  context_window: number | null
  max_output_tokens: number | null
  official_pricing_url: string
  pricing_rules: PriceRule[]
  source: { type: string; collection?: string; fetched_at: string }
  notes?: string
}

interface Catalog {
  meta: { schema_version: string; unit: string; currency: string; collected_at: string; provenance: string }
  models: ModelEntry[]
}

export const catalog = rawCatalog as unknown as Catalog
export const MODELS: ModelEntry[] = catalog.models
export const PRICING_VERIFIED_AT = catalog.meta.collected_at

export function getModel(modelId: string): ModelEntry | undefined {
  return MODELS.find((m) => m.model_id === modelId)
}

/** 단가 (USD / 1M tokens) 해석 결과 */
export interface ResolvedPrice {
  input: number
  output: number
  cachedInput: number // cached_input 또는 cache_read
}

/**
 * standard 모드 단가를 요청당 평균 입력 토큰 기준으로 해석.
 * 컨텍스트 구간 조건(input_tokens_lte/gt)을 반영해 적절한 규칙 선택.
 */
export function resolveStandardPrice(model: ModelEntry, avgInputTokens: number): ResolvedPrice | null {
  const standardRules = model.pricing_rules.filter((r) => r.mode === 'standard')
  if (standardRules.length === 0) return null

  const matched =
    standardRules.find((r) => conditionMatches(r.condition, avgInputTokens)) ?? standardRules[0]

  const cached = matched.cached_input ?? matched.cache_read ?? 0
  return {
    input: matched.input ?? 0,
    output: matched.output ?? 0,
    cachedInput: cached ?? 0,
  }
}

function conditionMatches(
  condition: PriceRule['condition'],
  avgInputTokens: number,
): boolean {
  if (!condition) return true
  if (condition.input_tokens_lte != null && avgInputTokens > condition.input_tokens_lte) return false
  if (condition.input_tokens_gt != null && avgInputTokens <= condition.input_tokens_gt) return false
  return true
}

// MVP 기본 참조 모델 — 단일 고성능 baseline 및 경량 대비군.
export const DEFAULT_HIGH_PERF_MODEL_ID = 'gemini-3.1-pro-preview'
export const DEFAULT_LIGHT_MODEL_ID = 'gemini-3.1-flash-lite'

// 공급자별 대표 고성능/경량 모델. 모델 공급자 선호가 baseline·후보군에 반영됨.
export const VENDOR_BASELINE: Record<string, { highPerf: string; light: string }> = {
  anthropic: { highPerf: 'claude-opus-4-8', light: 'claude-haiku-4-5' },
  openai: { highPerf: 'gpt-5.6-sol', light: 'gpt-5.6-luna' },
  google: { highPerf: 'gemini-3.1-pro-preview', light: 'gemini-3.1-flash-lite' },
}

/** 선호 공급자 기준 baseline 모델 선택. 없으면(무관) 기본값 */
export function pickBaselineModelIds(vendors: string[]): { highPerfId: string; lightId: string } {
  const v = vendors.find((x) => VENDOR_BASELINE[x])
  if (v) return { highPerfId: VENDOR_BASELINE[v].highPerf, lightId: VENDOR_BASELINE[v].light }
  return { highPerfId: DEFAULT_HIGH_PERF_MODEL_ID, lightId: DEFAULT_LIGHT_MODEL_ID }
}

/** 선호 공급자로 필터된 후보 모델. 비어 있으면 전체 */
export function modelsForVendors(vendors: string[]): ModelEntry[] {
  if (vendors.length === 0) return MODELS
  return MODELS.filter((m) => vendors.includes(m.provider))
}

const PROVIDER_LABEL: Record<string, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
}

export interface ModelOption {
  id: string
  label: string
  provider: string
}

/** 역할별 선호 모델 드롭다운 옵션 (공급자 필터 반영, 표준 단가 힌트 포함) */
export function modelOptions(vendors: string[]): ModelOption[] {
  return modelsForVendors(vendors).map((m) => {
    const p = resolveStandardPrice(m, 1000)
    const priceHint = p ? ` · $${p.input}/$${p.output}` : ''
    const vendor = PROVIDER_LABEL[m.provider] ?? m.provider
    return { id: m.model_id, label: `${m.display_name} (${vendor})${priceHint}`, provider: m.provider }
  })
}
