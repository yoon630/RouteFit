// 라우팅 흐름 그래프 — SVG 렌더(RoutingFlow)와 mermaid 출력(export)이 공유하는 단일 소스.
import type { StrategyResult } from '../types'

export type Variant = 'start' | 'router' | 'light' | 'heavy'
export type Side = 'left' | 'right' | 'top' | 'bottom'

export interface FlowNode {
  id: string
  x: number
  y: number
  variant: Variant
  title: string
  sub?: string
}
export interface FlowEdge {
  from: string
  fromSide: Side
  to: string
  toSide: Side
  label?: string
  kind: 'main' | 'muted' | 'escalate'
}

const pct = (f?: number) => `${Math.round((f ?? 0) * 100)}%`

/** 전략 key + plan(+모델명) → 노드/엣지 그래프 (좌표 포함) */
export function layout(
  s: StrategyResult,
  lightName: string,
  heavyName: string,
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const p = s.plan
  const start: FlowNode = { id: 'start', x: 8, y: 96, variant: 'start', title: '모든 요청' }

  switch (s.key) {
    case 'single_high':
      return {
        nodes: [start, { id: 'm', x: 320, y: 96, variant: 'heavy', title: '고성능 모델', sub: heavyName }],
        edges: [{ from: 'start', fromSide: 'right', to: 'm', toSide: 'left', label: '100%', kind: 'main' }],
      }
    case 'single_light':
    case 'hold':
      return {
        nodes: [
          start,
          { id: 'm', x: 320, y: 96, variant: 'light', title: s.key === 'hold' ? '단일 모델 유지' : '경량 모델', sub: lightName },
        ],
        edges: [{ from: 'start', fromSide: 'right', to: 'm', toSide: 'left', label: '100%', kind: 'main' }],
      }
    case 'routing':
    case 'learned':
    case 'managed': {
      const title = s.key === 'learned' ? 'Learned Router' : s.key === 'managed' ? '관리형 라우터' : '요청 분류'
      const sub = s.key === 'routing' ? 'Rule + Embedding' : s.key === 'managed' ? '단일 엔드포인트' : '선호 데이터 학습'
      return {
        nodes: [
          start,
          { id: 'router', x: 236, y: 96, variant: 'router', title, sub },
          { id: 'light', x: 500, y: 28, variant: 'light', title: '경량 모델', sub: lightName },
          { id: 'heavy', x: 500, y: 164, variant: 'heavy', title: '고성능 모델', sub: heavyName },
        ],
        edges: [
          { from: 'start', fromSide: 'right', to: 'router', toSide: 'left', kind: 'main' },
          { from: 'router', fromSide: 'right', to: 'light', toSide: 'left', label: `쉬움 ${pct(p.lightShare)}`, kind: 'main' },
          { from: 'router', fromSide: 'right', to: 'heavy', toSide: 'left', label: `어려움 ${pct(p.heavyShare)}`, kind: 'muted' },
        ],
      }
    }
    case 'cascade':
      return {
        nodes: [
          start,
          { id: 'light', x: 280, y: 96, variant: 'light', title: '경량 모델', sub: lightName },
          { id: 'heavy', x: 560, y: 96, variant: 'heavy', title: '고성능 모델', sub: heavyName },
        ],
        edges: [
          { from: 'start', fromSide: 'right', to: 'light', toSide: 'left', label: '전체 100%', kind: 'main' },
          { from: 'light', fromSide: 'right', to: 'heavy', toSide: 'left', label: `품질 미달 ${pct(p.escalationRate)}`, kind: 'escalate' },
        ],
      }
    case 'hybrid':
      return {
        nodes: [
          start,
          { id: 'router', x: 210, y: 96, variant: 'router', title: '요청 분류', sub: 'Rule + Embedding' },
          { id: 'light', x: 470, y: 22, variant: 'light', title: '경량 모델', sub: lightName },
          { id: 'heavy', x: 470, y: 170, variant: 'heavy', title: '고성능 모델', sub: heavyName },
        ],
        edges: [
          { from: 'start', fromSide: 'right', to: 'router', toSide: 'left', kind: 'main' },
          { from: 'router', fromSide: 'right', to: 'light', toSide: 'left', label: `쉬움/애매 ${pct(1 - (p.directHeavyShare ?? 0))}`, kind: 'main' },
          { from: 'router', fromSide: 'right', to: 'heavy', toSide: 'left', label: `어려움 ${pct(p.directHeavyShare)}`, kind: 'muted' },
          { from: 'light', fromSide: 'bottom', to: 'heavy', toSide: 'top', label: `품질 미달 ${pct(p.escalationRate)}`, kind: 'escalate' },
        ],
      }
    default:
      return { nodes: [start], edges: [] }
  }
}

/** 동일 그래프를 mermaid flowchart로 (README·다운로드 산출물용) */
export function toMermaid(s: StrategyResult, lightName: string, heavyName: string): string {
  const { nodes, edges } = layout(s, lightName, heavyName)
  const lines: string[] = ['flowchart LR']
  for (const n of nodes) {
    const label = n.sub ? `${n.title}<br/>${n.sub}` : n.title
    lines.push(`  ${n.id}["${label}"]`)
  }
  for (const e of edges) {
    if (e.kind === 'escalate') {
      lines.push(e.label ? `  ${e.from} -. "${e.label}" .-> ${e.to}` : `  ${e.from} -.-> ${e.to}`)
    } else {
      lines.push(e.label ? `  ${e.from} -->|"${e.label}"| ${e.to}` : `  ${e.from} --> ${e.to}`)
    }
  }
  // 노드 스타일 (하늘색 테마)
  lines.push('  classDef light fill:#ffffff,stroke:#38BDF8,stroke-width:2px;')
  lines.push('  classDef heavy fill:#ffffff,stroke:#CBD5E1,stroke-width:1.5px;')
  lines.push('  classDef router fill:#EAF7FE,stroke:#BEE6FA;')
  lines.push('  classDef start fill:#F3FBFF,stroke:#D6EFFB;')
  for (const n of nodes) lines.push(`  class ${n.id} ${n.variant};`)
  return lines.join('\n')
}
