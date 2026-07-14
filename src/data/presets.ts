import type { TaskKey, TaskProfile, OtherProfileKey } from '../types'

// 업무별 프리셋 8종 (docs/ux-spec.md §2.1). 라우팅·비용 관점에서 토큰 프로필이 실제로 다른 것들.
// 값은 대표 추정치 — 전문가 모드에서 덮어쓸 수 있음.
export const TASK_PRESETS: Record<TaskKey, { label: string } & TaskProfile> = {
  enterprise_qa: {
    label: '사내 QA / 지식검색',
    avgInputTokens: 1200,
    avgOutputTokens: 300,
    cacheHitRate: 0.4,
    batchRatio: 0.05,
    qualitySuccess: { light: 0.9, heavy: 0.96 },
  },
  customer_support: {
    label: '고객 상담 챗봇',
    avgInputTokens: 500,
    avgOutputTokens: 250,
    cacheHitRate: 0.3,
    batchRatio: 0.02,
    qualitySuccess: { light: 0.88, heavy: 0.95 },
  },
  doc_analysis: {
    label: '문서 분석 / 요약',
    avgInputTokens: 4000,
    avgOutputTokens: 600,
    cacheHitRate: 0.2,
    batchRatio: 0.3,
    qualitySuccess: { light: 0.85, heavy: 0.95 },
  },
  coding: {
    label: '코드 생성',
    avgInputTokens: 1500,
    avgOutputTokens: 900,
    cacheHitRate: 0.15,
    batchRatio: 0.05,
    qualitySuccess: { light: 0.72, heavy: 0.93 },
  },
  translation: {
    label: '번역',
    avgInputTokens: 800,
    avgOutputTokens: 800,
    cacheHitRate: 0.1,
    batchRatio: 0.2,
    qualitySuccess: { light: 0.9, heavy: 0.96 },
  },
  classification: {
    label: '분류 / 태깅',
    avgInputTokens: 400,
    avgOutputTokens: 20,
    cacheHitRate: 0.25,
    batchRatio: 0.6,
    qualitySuccess: { light: 0.93, heavy: 0.97 },
  },
  content: {
    label: '콘텐츠 / 카피 작성',
    avgInputTokens: 400,
    avgOutputTokens: 700,
    cacheHitRate: 0.1,
    batchRatio: 0.1,
    qualitySuccess: { light: 0.8, heavy: 0.94 },
  },
  agent: {
    label: '검색·도구 에이전트',
    avgInputTokens: 2000,
    avgOutputTokens: 500,
    cacheHitRate: 0.2,
    batchRatio: 0.05,
    qualitySuccess: { light: 0.7, heavy: 0.9 },
  },
}

export const TASK_ORDER: TaskKey[] = [
  'enterprise_qa',
  'customer_support',
  'doc_analysis',
  'coding',
  'translation',
  'classification',
  'content',
  'agent',
]

// 기타 업무가 빌려오는 입출력 길이 프로필. 프리셋 없는 추정이므로 품질은 보수적.
export const OTHER_PROFILES: Record<Exclude<OtherProfileKey, 'expert'>, { label: string } & TaskProfile> = {
  short_short: {
    label: '짧은 입력·짧은 출력',
    avgInputTokens: 400,
    avgOutputTokens: 100,
    cacheHitRate: 0.15,
    batchRatio: 0.05,
    qualitySuccess: { light: 0.82, heavy: 0.94 },
  },
  long_short: {
    label: '긴 입력·짧은 출력',
    avgInputTokens: 3000,
    avgOutputTokens: 200,
    cacheHitRate: 0.15,
    batchRatio: 0.1,
    qualitySuccess: { light: 0.8, heavy: 0.93 },
  },
  short_long: {
    label: '짧은 입력·긴 출력',
    avgInputTokens: 400,
    avgOutputTokens: 800,
    cacheHitRate: 0.1,
    batchRatio: 0.05,
    qualitySuccess: { light: 0.78, heavy: 0.92 },
  },
  long_long: {
    label: '긴 입력·긴 출력',
    avgInputTokens: 3000,
    avgOutputTokens: 1200,
    cacheHitRate: 0.1,
    batchRatio: 0.05,
    qualitySuccess: { light: 0.75, heavy: 0.92 },
  },
}

export const DEFAULT_ACTIVE_DAYS = 22
