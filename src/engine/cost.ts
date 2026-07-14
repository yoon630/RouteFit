import type { MonthlyUsage } from '../types'
import {
  getModel,
  resolveStandardPrice,
  DEFAULT_HIGH_PERF_MODEL_ID,
  type ResolvedPrice,
} from '../data/catalog'

const BATCH_DISCOUNT = 0.5 // Batch ≈ 50% (docs/methodology.md §8)

/** 모델 id → 표준 단가 해석 (요청당 평균 입력 토큰 기준 구간 반영) */
export function resolveModelPrice(modelId: string, avgInputTokens: number): ResolvedPrice | null {
  const model = getModel(modelId)
  if (!model) return null
  return resolveStandardPrice(model, avgInputTokens)
}

/**
 * 한 모델이 처리하는 (입력·출력 토큰) 구간의 월 비용 (USD).
 * §7 캐시: 입력 토큰을 적중률로 분리. §8 Batch: batch 비율만 0.5x.
 */
export function segmentCostUSD(
  inputTokens: number,
  outputTokens: number,
  price: ResolvedPrice,
  cacheHitRate: number,
  batchRatio: number,
): number {
  const inputCost =
    (inputTokens / 1_000_000) *
    ((1 - cacheHitRate) * price.input + cacheHitRate * price.cachedInput)
  const outputCost = (outputTokens / 1_000_000) * price.output
  const gross = inputCost + outputCost
  // batch 가능 비율에만 할인 적용 (전체 일괄 금지)
  return gross * (1 - batchRatio * (1 - BATCH_DISCOUNT))
}

// §2 단일 모델 비용 (docs/methodology.md §2). 캐시 미적용 순수 baseline.
// (라우팅/캐스케이드/하이브리드·캐시·batch는 다음 증분에서 확장)

export function singleModelMonthlyCostUSD(
  usage: MonthlyUsage,
  price: { input: number; output: number },
): number {
  return (
    (usage.monthlyInputTokens / 1_000_000) * price.input +
    (usage.monthlyOutputTokens / 1_000_000) * price.output
  )
}

/** 단일 고성능 모델 baseline 비용 (USD/월). 모델·가격 미해석 시 null */
export function baselineHighPerfCostUSD(
  usage: MonthlyUsage,
  modelId: string = DEFAULT_HIGH_PERF_MODEL_ID,
): number | null {
  const model = getModel(modelId)
  if (!model) return null
  const price = resolveStandardPrice(model, usage.avgInputTokens)
  if (!price) return null
  return singleModelMonthlyCostUSD(usage, price)
}
