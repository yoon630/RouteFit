// Landing (① 화면) — docs/ux-spec.md §1. 목업: routefit_landing_screen_mockup.
// LinkedIn 첫인상 + 대표 시각화(LLM Routing Decision Map).
import type { ReactNode } from 'react'

type LandingProps = {
  onStart: () => void
}

const REPO_URL = 'https://github.com/yoon630/RouteFit'

const conditionChips = ['예산', '트래픽', '품질 목표', '응답 지연', '데이터 반출', '클라우드']
const recChips = ['아키텍처', '추천 모델', '월 비용 범위', '필요 데이터', 'PoC 계획']

const valueProps = [
  {
    icon: '🔒',
    title: '무백엔드 · 프라이버시',
    desc: '입력한 예산·사용량이 브라우저 밖으로 나가지 않아요. 서버도, 비용도 없어요.',
  },
  {
    icon: '$',
    title: '공식 가격 기반',
    desc: 'OpenAI·Anthropic·Google 공식 가격으로 계산. "최신"이 아니라 확인 시점을 명시해요.',
  },
  {
    icon: '?',
    title: '설명 가능한 추천',
    desc: '왜 이 전략이고 뭐가 왜 탈락했는지, 신뢰도까지 전부 보여줘요.',
  },
]

export default function Landing({ onStart }: LandingProps) {
  return (
    <div className="mx-auto max-w-content px-5 py-6">
      {/* nav */}
      <nav className="mb-9 flex items-center justify-between">
        <div className="text-xl font-extrabold tracking-tight">
          Route<span className="text-brand-600">Fit</span>
        </div>
        <div className="flex items-center gap-3.5 text-[12.5px] font-semibold text-ink-muted">
          <span className="rounded-pill border border-[#DCF0FB] bg-brand-tint px-2.5 py-[5px] text-[11px] font-extrabold text-brand-700">
            Open Source · 무료
          </span>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink-muted no-underline hover:text-brand-600"
          >
            GitHub ↗
          </a>
        </div>
      </nav>

      {/* hero */}
      <div className="px-2.5 pb-1 pt-1.5 text-center">
        <div className="mb-4 text-xs font-extrabold tracking-[0.04em] text-brand-600">
          LLM ROUTING STRATEGY STUDIO
        </div>
        <h1 className="mx-auto max-w-[600px] text-[34px] font-extrabold leading-[1.25] tracking-[-0.03em]">
          가장 좋은 모델을 <span className="text-brand-600">고르는</span> 시대에서,
          <br />
          모델을 <span className="text-brand-600">운영하는</span> 시대로
        </h1>
        <p className="mx-auto mt-4 max-w-[660px] text-[15px] leading-relaxed text-ink-muted">
          예산·사용량·업무·품질·보안 조건을 입력하면, 조건에 맞는 라우팅 전략과 예상 비용, 구현 방식을
          추천해요. 관리형이냐 직접 구축이냐 — 정답 하나가 아니라 비용·품질 지도로 보여줘요.
        </p>
        <div className="mt-6 flex justify-center gap-2.5">
          <button
            onClick={onStart}
            className="inline-flex items-center gap-1.5 rounded-[13px] bg-[linear-gradient(90deg,#38BDF8,#0EA5E9)] px-6 py-3.5 text-[14.5px] font-extrabold text-white shadow-cta"
          >
            전략 설계 시작 →
          </button>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[13px] border border-[#E3E8EE] bg-white px-6 py-3.5 text-[14.5px] font-extrabold text-ink no-underline hover:border-brand"
          >
            GitHub에서 보기
          </a>
        </div>
        <p className="mt-[22px] text-[13px] italic leading-relaxed text-ink-soft">
          "Routing is not just choosing a model.
          <br />
          <b className="font-bold not-italic text-ink-muted">
            It is designing how quality, cost and risk are allocated."
          </b>
        </p>
      </div>

      {/* decision map */}
      <div className="mt-9">
        <div className="mb-3.5 text-center text-[11.5px] font-extrabold tracking-[0.06em] text-ink-soft">
          LLM ROUTING DECISION MAP
        </div>

        <Band tone="top" k="1" title="기업 조건" sub="Company Conditions">
          <div className="flex flex-wrap gap-[7px]">
            {conditionChips.map((c) => (
              <span
                key={c}
                className="rounded-[9px] border border-[#D9E7F0] bg-white px-2.5 py-1.5 text-xs font-bold text-ink-muted"
              >
                {c}
              </span>
            ))}
          </div>
        </Band>

        <Arrow />

        <Band tone="eng" k="2" title="라우팅 결정 엔진" sub="Routing Decision Engine">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <EngineCol title="생성 前 · Before" lines={['Rule', 'Semantic', 'Classifier / Learned']} />
            <EngineCol
              title="생성 中 · During"
              amber
              lines={['Speculative', 'Cascade', '(자체 서빙)']}
            />
            <EngineCol
              title="생성 後 · After"
              lines={['Quality Cascade', 'Escalation', 'Quality Gate']}
            />
          </div>
          <div className="mt-[11px] text-center text-[10.5px] text-ink-soft">
            ＊ 인프라 라우팅(load balancing · capacity)은 별도 층위로 구분
          </div>
        </Band>

        <Arrow />

        <Band tone="rec" k="3" title="추천 운영 모델" sub="Recommended Operating Model">
          <div className="flex flex-wrap justify-center gap-2">
            {recChips.map((r) => (
              <span
                key={r}
                className="rounded-[10px] border border-[#CFEBFB] bg-white px-3 py-2 text-xs font-extrabold text-brand-700"
              >
                {r}
              </span>
            ))}
          </div>
        </Band>
      </div>

      {/* value props */}
      <div className="mt-[22px] grid grid-cols-1 gap-3 sm:grid-cols-3">
        {valueProps.map((vp) => (
          <div key={vp.title} className="rounded-2xl border border-hairline bg-white p-4">
            <div className="mb-[9px] flex h-[26px] w-[26px] items-center justify-center rounded-[9px] bg-brand-tint text-sm text-brand-600">
              {vp.icon}
            </div>
            <div className="mb-1 text-[13px] font-extrabold">{vp.title}</div>
            <div className="text-[11.5px] leading-snug text-ink-soft">{vp.desc}</div>
          </div>
        ))}
      </div>

      <footer className="mt-8 pb-6 text-center text-[11px] text-ink-soft">
        입력 조건·가정 하의 권장안 — 절대적 최적 아님 · Pricing verified 2026-07-13
      </footer>
    </div>
  )
}

/* --- 하위 프리미티브 --- */

function Band({
  tone,
  k,
  title,
  sub,
  children,
}: {
  tone: 'top' | 'eng' | 'rec'
  k: string
  title: string
  sub: string
  children: ReactNode
}) {
  const toneClass =
    tone === 'top'
      ? 'bg-brand-tint2 border-[#DCF0FB]'
      : tone === 'eng'
        ? 'border-[#BEE6FA] border-[1.5px]'
        : 'bg-[linear-gradient(120deg,#EAF7FE,#F3FBFF)] border-[#CFEBFB]'

  return (
    <div className={`rounded-[18px] border bg-white p-[16px_18px] shadow-card ${toneClass}`}>
      <div className="mb-2.5 flex items-center gap-[7px] text-xs font-extrabold tracking-[0.02em]">
        <span className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-[6px] bg-brand text-[11px] font-black text-white">
          {k}
        </span>
        {title} <span className="font-semibold text-ink-soft">{sub}</span>
      </div>
      {children}
    </div>
  )
}

function Arrow() {
  return <div className="my-[7px] text-center text-base font-black leading-none text-brand">↓</div>
}

function EngineCol({ title, lines, amber }: { title: string; lines: string[]; amber?: boolean }) {
  return (
    <div className="rounded-panel border border-[#E7F1F8] bg-[#F9FCFE] p-3">
      <div className={`mb-2 text-[11px] font-extrabold ${amber ? 'text-warn' : 'text-brand-700'}`}>
        {title}
      </div>
      <div className="text-[11.5px] font-semibold leading-[1.75] text-ink-muted">
        {lines.map((l, i) => (
          <div key={i} className={l.startsWith('(') ? 'text-ink-soft' : ''}>
            {l}
          </div>
        ))}
      </div>
    </div>
  )
}
