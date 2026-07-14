import type { RouteFitInput, MonthlyUsage, TaskProfile } from '../types'
import { TASK_PRESETS, OTHER_PROFILES, DEFAULT_ACTIVE_DAYS } from '../data/presets'

// §1 월 사용량 계산 (docs/methodology.md §1).
// 선택된 업무 프리셋을 평균내고, 전문가 override가 있으면 덮어씀.

const NEUTRAL_PROFILE: TaskProfile = {
  avgInputTokens: 1000,
  avgOutputTokens: 300,
  cacheHitRate: 0.15,
  batchRatio: 0.05,
  qualitySuccess: { light: 0.8, heavy: 0.93 },
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

/** 선택된 업무들(+기타)의 프로필을 평균낸 유효 프로필 */
export function effectiveProfile(input: RouteFitInput): {
  profile: TaskProfile
  usesEstimatedProfile: boolean
} {
  const profiles: TaskProfile[] = input.tasks.map((t) => TASK_PRESETS[t])
  let usesEstimated = false

  if (input.otherTask && input.otherTask.profile !== 'expert') {
    profiles.push(OTHER_PROFILES[input.otherTask.profile])
    usesEstimated = true
  } else if (input.otherTask && input.otherTask.profile === 'expert') {
    usesEstimated = true
  }

  const base = profiles.length > 0 ? profiles : [NEUTRAL_PROFILE]
  if (profiles.length === 0) usesEstimated = true

  return {
    profile: {
      avgInputTokens: Math.round(mean(base.map((p) => p.avgInputTokens))),
      avgOutputTokens: Math.round(mean(base.map((p) => p.avgOutputTokens))),
      cacheHitRate: mean(base.map((p) => p.cacheHitRate)),
      batchRatio: mean(base.map((p) => p.batchRatio)),
      qualitySuccess: {
        light: mean(base.map((p) => p.qualitySuccess.light)),
        heavy: mean(base.map((p) => p.qualitySuccess.heavy)),
      },
    },
    usesEstimatedProfile: usesEstimated,
  }
}

export function computeMonthlyUsage(input: RouteFitInput): MonthlyUsage {
  const { profile, usesEstimatedProfile } = effectiveProfile(input)
  const ex = input.expert

  const activeDays = (ex.enabled && ex.activeDaysPerMonth) || DEFAULT_ACTIVE_DAYS
  const avgInputTokens = (ex.enabled && ex.avgInputTokens) || profile.avgInputTokens
  const avgOutputTokens = (ex.enabled && ex.avgOutputTokens) || profile.avgOutputTokens
  const cacheHitRate = ex.enabled && ex.cacheHitRate != null ? ex.cacheHitRate : profile.cacheHitRate
  const batchRatio = ex.enabled && ex.batchRatio != null ? ex.batchRatio : profile.batchRatio

  const monthlyRequests = Math.round(input.users * input.requestsPerUserPerDay * activeDays)
  const monthlyInputTokens = monthlyRequests * avgInputTokens
  const monthlyOutputTokens = monthlyRequests * avgOutputTokens

  return {
    monthlyRequests,
    avgInputTokens,
    avgOutputTokens,
    monthlyInputTokens,
    monthlyOutputTokens,
    cacheHitRate,
    batchRatio,
    usesEstimatedProfile,
  }
}
