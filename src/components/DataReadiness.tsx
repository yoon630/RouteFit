// Data Readiness — 보유 데이터 수준에 따라 실현 가능한 라우팅 방식이 달라짐 (docs/methodology.md §11).
// 신뢰도(특히 품질)와 직결. 무엇이 부족하고, 그게 무엇을 막는지 보여준다.
import type { RouteFitInput } from '../types'

interface Item {
  label: string
  ok: boolean
  unlocks: string
}

export default function DataReadiness({ input }: { input: RouteFitInput }) {
  const hasTasks = input.tasks.length > 0 || !!input.otherTask
  // 간편 입력에서 확보 가능한 신호는 hasEvalData(질문·모델별 답변·선호 묶음) 하나 → 정직하게 반영
  const hasEval = !!(input.expert.enabled && input.expert.hasEvalData)

  const items: Item[] = [
    { label: '업무 유형 정의', ok: hasTasks, unlocks: '규칙 기반 라우팅' },
    { label: '업무별 질문 예시셋', ok: hasEval, unlocks: '임베딩 Semantic Routing' },
    { label: '모델별 답변', ok: hasEval, unlocks: '모델 성능 비교·threshold' },
    { label: '사람의 선호 평가', ok: hasEval, unlocks: 'RouteLLM 학습형 라우터' },
    { label: '실패 라벨 · 운영 로그', ok: false, unlocks: 'Cascade Quality Gate 고도화' },
  ]
  const level = items.filter((i) => i.ok).length
  const total = items.length

  return (
    <div>
      {/* level meter */}
      <div className="mb-3 flex items-center gap-2.5">
        <span className="text-[22px] font-extrabold tracking-tight text-brand-600">
          Level {level}
          <span className="text-[14px] font-bold text-ink-soft">/{total}</span>
        </span>
        <div className="flex gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className={`h-2.5 w-6 rounded-pill ${i < level ? 'bg-brand' : 'bg-canvas border border-hairline'}`}
            />
          ))}
        </div>
      </div>

      {/* checklist */}
      <div className="flex flex-col gap-1.5">
        {items.map((it) => (
          <div key={it.label} className="flex items-center gap-2.5 text-[12.5px]">
            <span
              className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md text-[11px] font-black ${
                it.ok ? 'bg-[#E9F9EF] text-[#15803D]' : 'bg-[#FFF7E8] text-[#B7791F]'
              }`}
            >
              {it.ok ? '✓' : '△'}
            </span>
            <span className={it.ok ? 'font-semibold text-ink' : 'text-ink-muted'}>{it.label}</span>
            <span className="ml-auto text-[11px] text-ink-soft">→ {it.unlocks}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 text-[11px] leading-snug text-ink-soft">
        {hasEval
          ? '평가 데이터가 있어 학습형 라우터까지 검토 가능해요. 실패 라벨·운영 로그를 더하면 캐스케이드 기준을 정교화할 수 있어요.'
          : '평가 데이터가 없어 지금은 규칙·임베딩 라우팅 위주로 권장돼요. 자체 평가셋을 확보하면 학습형 라우터와 더 정확한 추천이 가능해져요.'}
      </div>
    </div>
  )
}
