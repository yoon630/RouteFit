import { useState } from 'react'
import Landing from './screens/Landing'
import InputScreen from './screens/Input'
import Results from './screens/Results'
import type { RouteFitInput } from './types'

// 화면 전환은 순수 클라이언트 상태로 관리 (무백엔드 SPA).
type Screen = 'landing' | 'input' | 'results'

// 디폴트는 전부 비움 — 사용자가 직접 입력/선택해야 진행 가능 (Input에서 검증)
const DEFAULT_INPUT: RouteFitInput = {
  budgetKRW: 0,
  users: 0,
  requestsPerUserPerDay: 0,
  operationMode: undefined,
  modelVendors: [],
  tasks: [],
  qualityPriority: undefined,
  dataExport: undefined,
  expert: { enabled: false },
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('landing')
  const [input, setInput] = useState<RouteFitInput>(DEFAULT_INPUT)

  return (
    <div className="min-h-screen bg-canvas">
      {screen === 'landing' && <Landing onStart={() => setScreen('input')} />}

      {screen === 'input' && (
        <InputScreen
          value={input}
          onChange={setInput}
          onSubmit={() => setScreen('results')}
          onBack={() => setScreen('landing')}
          onHome={() => setScreen('landing')}
        />
      )}

      {screen === 'results' && (
        <Results input={input} onBack={() => setScreen('input')} onHome={() => setScreen('landing')} />
      )}
    </div>
  )
}
