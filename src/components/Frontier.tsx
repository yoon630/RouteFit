// Cost–Quality Frontier — 전략들을 비용(X) vs 품질(Y) 지도에 배치. Pareto 최적선 강조.
// docs/ux-spec.md §3. 라벨 자동 충돌 회피 + 축 설명은 여백으로 분리.
import type { StrategyResult } from '../types'

const VB_W = 340
const VB_H = 240
const PAD_L = 46
const PAD_R = 20
const PAD_T = 34
const PAD_B = 44

const CHAR_W = 6.8 // 실제 렌더(한글·★ 포함) 대비 넉넉한 폭 추정
const LABEL_H = 12
const LABEL_MARGIN = 2.5 // 라벨 사이 최소 여유
const FONT = 9

interface Pt {
  s: StrategyResult
  cost: number
  q: number
  x: number
  y: number
  label: string
}
interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
}
interface Placed {
  tx: number
  ty: number
  anchor: 'start' | 'middle' | 'end'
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

function overlaps(a: Box, b: Box): boolean {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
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
    label: (s.status === 'picked' ? '★ ' : '') + (SHORT[s.key] ?? s.key),
  }))

  // Pareto 최적: 더 싸면서 품질이 같거나 높은 다른 점이 없으면 최적
  const pareto = pts
    .filter((p) => !pts.some((o) => o !== p && o.cost <= p.cost && o.q >= p.q && (o.cost < p.cost || o.q > p.q)))
    .sort((a, b) => a.cost - b.cost)
  const paretoPath = pareto.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

  // 라벨 배치: 후보(위→아래→오른→왼) 중 다른 라벨/경계와 안 겹치는 첫 자리
  const placedBoxes: Box[] = []
  const inBounds = (b: Box) => b.x1 >= 1 && b.x2 <= VB_W - 1 && b.y1 >= 1 && b.y2 <= VB_H - 2
  // 그림 밀도상 라벨이 많이 몰리는 순서(품질 높은 것부터)로 먼저 자리잡게 정렬
  const order = [...pts].sort((a, b) => (b.s.status === 'picked' ? 1 : 0) - (a.s.status === 'picked' ? 1 : 0) || a.y - b.y)
  const placement = new Map<string, Placed>()

  for (const p of order) {
    const r = p.s.status === 'picked' ? 6.5 : 4.5
    const w = p.label.length * CHAR_W
    const candidates: { box: Box; placed: Placed }[] = [
      // above
      { box: { x1: p.x - w / 2, y1: p.y - r - 5 - LABEL_H, x2: p.x + w / 2, y2: p.y - r - 5 }, placed: { tx: p.x, ty: p.y - r - 7, anchor: 'middle' } },
      // below
      { box: { x1: p.x - w / 2, y1: p.y + r + 4, x2: p.x + w / 2, y2: p.y + r + 4 + LABEL_H }, placed: { tx: p.x, ty: p.y + r + 4 + LABEL_H * 0.8, anchor: 'middle' } },
      // right
      { box: { x1: p.x + r + 4, y1: p.y - LABEL_H / 2, x2: p.x + r + 4 + w, y2: p.y + LABEL_H / 2 }, placed: { tx: p.x + r + 4, ty: p.y + 3, anchor: 'start' } },
      // left
      { box: { x1: p.x - r - 4 - w, y1: p.y - LABEL_H / 2, x2: p.x - r - 4, y2: p.y + LABEL_H / 2 }, placed: { tx: p.x - r - 4, ty: p.y + 3, anchor: 'end' } },
    ]
    const inflate = (b: Box): Box => ({
      x1: b.x1 - LABEL_MARGIN,
      y1: b.y1 - LABEL_MARGIN,
      x2: b.x2 + LABEL_MARGIN,
      y2: b.y2 + LABEL_MARGIN,
    })
    let chosen = candidates[0]
    for (const c of candidates) {
      if (inBounds(c.box) && !placedBoxes.some((b) => overlaps(b, inflate(c.box)))) {
        chosen = c
        break
      }
    }
    placedBoxes.push(chosen.box)
    placement.set(p.s.key, chosen.placed)
  }

  return (
    <svg viewBox={`0 0 ${VB_W} ${VB_H}`} width="100%" role="img" aria-label="Cost-Quality Frontier">
      {/* axes */}
      <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={VB_H - PAD_B} stroke="#EDF1F5" strokeWidth={1.5} />
      <line x1={PAD_L} y1={VB_H - PAD_B} x2={VB_W - PAD_R} y2={VB_H - PAD_B} stroke="#EDF1F5" strokeWidth={1.5} />

      {/* axis titles (여백으로 분리) */}
      <text
        x={14}
        y={(PAD_T + VB_H - PAD_B) / 2}
        transform={`rotate(-90 14 ${(PAD_T + VB_H - PAD_B) / 2})`}
        textAnchor="middle"
        fontSize="9.5"
        fontWeight={700}
        fill="#A0A8B3"
      >
        품질 →
      </text>
      <text x={(PAD_L + VB_W - PAD_R) / 2} y={VB_H - 8} textAnchor="middle" fontSize="9.5" fontWeight={700} fill="#A0A8B3">
        월 비용 →
      </text>

      {/* pareto line */}
      {pareto.length >= 2 && (
        <path d={paretoPath} fill="none" stroke="#38BDF8" strokeWidth={1.6} strokeDasharray="4 4" opacity={0.85} />
      )}

      {/* points + labels */}
      {pts.map((p) => {
        const isPick = p.s.status === 'picked'
        const onFrontier = pareto.includes(p)
        const lp = placement.get(p.s.key)!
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
              x={lp.tx}
              y={lp.ty}
              textAnchor={lp.anchor}
              fontSize={FONT}
              fontWeight={isPick ? 800 : 600}
              fill={isPick ? '#0369A1' : '#6B7684'}
            >
              {p.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
