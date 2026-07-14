// 추천 라우팅 흐름 시각화 — 공용 layout(engine/flow) → 데이터 기반 SVG.
// docs/ux-spec.md §3. 측정 의존 없는 SVG라 모든 브라우저에서 안정적.
import type { StrategyResult } from '../types'
import { layout, type FlowNode, type Variant, type Side } from '../engine/flow'

const W = 158
const H = 48

const NODE_FILL: Record<Variant, { fill: string; stroke: string; sw: number; title: string }> = {
  start: { fill: '#F3FBFF', stroke: '#D6EFFB', sw: 1, title: '#191F28' },
  router: { fill: '#EAF7FE', stroke: '#BEE6FA', sw: 1, title: '#0369A1' },
  light: { fill: '#FFFFFF', stroke: '#38BDF8', sw: 1.6, title: '#191F28' },
  heavy: { fill: '#FFFFFF', stroke: '#CBD5E1', sw: 1.4, title: '#191F28' },
}
const EDGE_COLOR = { main: '#0EA5E9', muted: '#B6C2CE', escalate: '#F59E0B' }

function sidePoint(n: FlowNode, side: Side): { x: number; y: number } {
  switch (side) {
    case 'left':
      return { x: n.x, y: n.y + H / 2 }
    case 'right':
      return { x: n.x + W, y: n.y + H / 2 }
    case 'top':
      return { x: n.x + W / 2, y: n.y }
    case 'bottom':
      return { x: n.x + W / 2, y: n.y + H }
  }
}

function edgePath(a: { x: number; y: number }, b: { x: number; y: number }, horiz: boolean): string {
  if (horiz) {
    const dx = Math.max(28, Math.abs(b.x - a.x) / 2)
    return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`
  }
  const dy = Math.max(20, Math.abs(b.y - a.y) / 2)
  return `M${a.x},${a.y} C${a.x},${a.y + dy} ${b.x},${b.y - dy} ${b.x},${b.y}`
}

export default function RoutingFlow({
  strategy,
  lightName,
  heavyName,
}: {
  strategy: StrategyResult
  lightName: string
  heavyName: string
}) {
  const { nodes, edges } = layout(strategy, lightName, heavyName)
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))

  return (
    <div className="overflow-hidden rounded-panel border border-hairline bg-canvas">
      <svg viewBox="0 0 720 236" width="100%" role="img" aria-label="추천 라우팅 흐름">
        <defs>
          {(['main', 'muted', 'escalate'] as const).map((k) => (
            <marker key={k} id={`arw-${k}`} markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">
              <path d="M0,0 L7,3 L0,6 Z" fill={EDGE_COLOR[k]} />
            </marker>
          ))}
        </defs>

        {/* edges */}
        {edges.map((e, i) => {
          const a = sidePoint(byId[e.from], e.fromSide)
          const b = sidePoint(byId[e.to], e.toSide)
          const horiz = e.fromSide === 'left' || e.fromSide === 'right'
          const color = EDGE_COLOR[e.kind]
          const midX = (a.x + b.x) / 2
          const midY = (a.y + b.y) / 2 - 7
          return (
            <g key={i}>
              <path
                d={edgePath(a, b, horiz)}
                fill="none"
                stroke={color}
                strokeWidth={2.1}
                strokeDasharray={e.kind === 'escalate' ? '5 4' : undefined}
                markerEnd={`url(#arw-${e.kind})`}
              />
              {e.label && (
                <text x={midX} y={midY} textAnchor="middle" fontSize="11" fontWeight="700" fill={color}>
                  {e.label}
                </text>
              )}
            </g>
          )
        })}

        {/* nodes */}
        {nodes.map((n) => {
          const c = NODE_FILL[n.variant]
          const cx = n.x + W / 2
          return (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={W} height={H} rx={13} fill={c.fill} stroke={c.stroke} strokeWidth={c.sw} />
              {n.sub ? (
                <>
                  <text x={cx} y={n.y + 21} textAnchor="middle" fontSize="12.5" fontWeight="800" fill={c.title}>
                    {n.title}
                  </text>
                  <text x={cx} y={n.y + 37} textAnchor="middle" fontSize="11" fill="#4E5968">
                    {n.sub}
                  </text>
                </>
              ) : (
                <text x={cx} y={n.y + H / 2 + 4} textAnchor="middle" fontSize="13" fontWeight="800" fill={c.title}>
                  {n.title}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
