import { useState } from 'react'
import Landing from './screens/Landing'
import InputScreen from './screens/Input'
import Results from './screens/Results'
import type { RouteFitInput } from './types'

// 화면 전환은 순수 클라이언트 상태로 관리 (무백엔드 SPA).
type Screen = 'landing' | 'input' | 'results'

const DEFAULT_INPUT: RouteFitInput = {
  budgetKRW: 3_000_000,
  users: 1000,
  requestsPerUserPerDay: 5,
  operationMode: 'agnostic',
  modelVendors: [],
  tasks: ['enterprise_qa', 'doc_analysis'],
  qualityPriority: 'balanced',
  dataExport: 'limited',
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
        />
      )}

      {screen === 'results' && <Results input={input} onBack={() => setScreen('input')} />}
    </div>
  )
}
