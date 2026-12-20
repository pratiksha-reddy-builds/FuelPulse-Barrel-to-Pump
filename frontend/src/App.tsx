import { useCallback, useEffect, useState } from 'react'
import Sidebar, { type ViewKey } from './components/layout/Sidebar'
import Header from './components/layout/Header'
import AskPanel from './components/ask/AskPanel'
import { AppProvider } from './context/AppContext'
import ExplorerDashboard from './pages/ExplorerDashboard'
import Fuel101Page from './pages/Fuel101Page'
import OverviewPage from './pages/OverviewPage'
import PumpAnatomyPage from './pages/PumpAnatomyPage'
import TripSimulatorPage from './pages/TripSimulatorPage'

const VIEWS: ViewKey[] = ['overview', 'explorer', 'anatomy', 'trip', 'learn']
const viewFromHash = (): ViewKey => {
  const h = window.location.hash.slice(1) as ViewKey
  return VIEWS.includes(h) ? h : 'overview'
}

export default function App() {
  const [view, setView] = useState<ViewKey>(viewFromHash)
  const [askOpen, setAskOpen] = useState(false)

  // Keep the tab in the URL so views are linkable and survive refresh.
  useEffect(() => {
    const onHash = () => setView(viewFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const closeAsk = useCallback(() => setAskOpen(false), [])

  const changeView = (v: ViewKey) => {
    window.location.hash = v
    window.scrollTo({ top: 0 })
  }

  return (
    <AppProvider>
      <div className="min-h-screen bg-slate-50">
        <Sidebar active={view} onChange={changeView} />
        <div className="lg:pl-60">
          <Header view={view} onChange={changeView} onAsk={() => setAskOpen(true)} />
          <main className="mx-auto max-w-[1400px] p-6 lg:p-8">
            {view === 'overview' && <OverviewPage onNavigate={changeView} />}
            {view === 'explorer' && <ExplorerDashboard />}
            {view === 'anatomy' && <PumpAnatomyPage />}
            {view === 'trip' && <TripSimulatorPage />}
            {view === 'learn' && <Fuel101Page onNavigate={changeView} />}
          </main>
          <footer className="mx-auto max-w-[1400px] border-t border-slate-200/80 px-6 py-5 text-xs leading-5 text-slate-500 lg:px-8">
            Source: U.S. Energy Information Administration (Dec 2026). FuelPulse is an independent project, not affiliated with or
            endorsed by EIA.
          </footer>
        </div>
        <AskPanel open={askOpen} onClose={closeAsk} />
      </div>
    </AppProvider>
  )
}
