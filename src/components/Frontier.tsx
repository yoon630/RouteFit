// Cost–Quality Frontier — 전략들을 비용(X) vs 품질(Y) 지도에 배치. Pareto 최적선 강조.
// docs/ux-spec.md §3. "정답 하나가 아니라 지도" — 제품 철학의 핵심 시각화.
import type { StrategyResult } from '../types'

const VB_W = 300
const VB_H = 200
const PAD_L = 40
const PAD_R = 16
const PAD_T = 16
const PAD_B = 34

interface Pt {
  s: StrategyResult
  cost: number
  q: number
  x: number
  y: number
}

const SHORT: Record<string, string> = {
  single_high: '단일 고성능',
  single_light: '단일 경량',
  routing: 'Routing',
  learned: 'Learned',
  cascade: 'Cascade',
  hybrid: '하이브리드',
  managed: '관리형',
  hold: '보류',
}

export default function Frontier({ strategies }: { strategies: StrategyResult[] }) {
  const usable = strategies.filter((s) => s.costUSD && s.status !== 'rejected')
  if (usable.length < 2) {
    return <div className="py-8 text-center text-[12px] text-ink-soft">비교할 전략이 충분하지 않아요.</div>
  }

  const costs = usable.map((s) => s.costUSD!.base)
  const qs = usable.map((s) => s.qualityEst)
  const cMin = Math.min(...costs)
  const cMax = Math.max(...costs)
  const qMin = Math.min(...qs)
  const qMax = Math.max(...qs)

  const xOf = (c: number) => PAD_L + ((c - cMin) / (cMax - cMin || 1)) * (VB_W - PAD_L - PAD_R)
  const yOf = (q: number) => VB_H - PAD_B - ((q - qMin) / (qMax - qMin || 1)) * (VB_H - PAD_T - PAD_B)

  const pts: Pt[] = usable.map((s) => ({
    s,
    cost: s.costUSD!.base,
    q: s.qualityEst,
    x: xOf(s.costUSD!.base),
    y: yOf(s.qualityEst),
  }))

  // Pareto 최적: 더 싸면서 더(같거나) 좋은 다른 점이 없으면 최적 (비용 최소·품질 최대)
  const pareto = pts
    .filter((p) => !pts.some((o) => o !== p && o.cost <= p.cost && o.q >= p.q && (o.cost < p.cost || o.q > p.q)))
    .sort((a, b) => a.cost - b.cost)

  const paretoPath = pareto.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${VB_W} ${VB_H}`} width="100%" role="img" aria-label="Cost-Quality Frontier">
      {/* axes */}
      <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={VB_H - PAD_B} stroke="#EDF1F5" strokeWidth={1.5} />
      <line x1={PAD_L} y1={VB_H - PAD_B} x2={VB_W - PAD_R} y2={VB_H - PAD_B} stroke="#EDF1F5" strokeWidth={1.5} />
      <text x={PAD_L - 4} y={PAD_T + 4} textAnchor="end" fontSize="9" fill="#A0A8B3">
        품질↑
      </text>
      <text x={VB_W - PAD_R} y={VB_H - PAD_B + 22} textAnchor="end" fontSize="9" fill="#A0A8B3">
        월 비용 →
      </text>

      {/* pareto line */}
      {pareto.length >= 2 && (
        <path d={paretoPath} fill="none" stroke="#38BDF8" strokeWidth={1.6} strokeDasharray="4 4" opacity={0.8} />
      )}

      {/* points */}
      {pts.map((p) => {
        const isPick = p.s.status === 'picked'
        const onFrontier = pareto.includes(p)
        return (
          <g key={p.s.key}>
            <circle
              cx={p.x}
              cy={p.y}
              r={isPick ? 6.5 : 4.5}
              fill={isPick ? '#0EA5E9' : onFrontier ? '#7DD3FC' : '#CBD5E1'}
              stroke="#fff"
              strokeWidth={isPick ? 2 : 1}
            />
            <text
              x={p.x + (p.x > VB_W - 70 ? -9 : 9)}
              y={p.y + 3}
              textAnchor={p.x > VB_W - 70 ? 'end' : 'start'}
              fontSize="8.5"
              fontWeight={isPick ? 800 : 600}
              fill={isPick ? '#0369A1' : '#8B95A1'}
            >
              {isPick ? '★ ' : ''}
              {SHORT[p.s.key] ?? p.s.key}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
