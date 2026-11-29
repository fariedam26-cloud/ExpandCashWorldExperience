import { type ComponentType, useEffect, useState } from "react"
import { type Page, act, useApp } from "./model/store"
import { Banner } from "./shell/Banner"
import { Sidebar } from "./shell/Sidebar"
import { TopBar } from "./shell/TopBar"
import { PAGE } from "./shell/nav"
import { CashWorldScreen } from "./screens/CashWorldScreen"
import { CashNow } from "./screens/CashNow"
import { CashAhead } from "./screens/CashAhead"
import { Outlook } from "./screens/Outlook"
import { Evidence } from "./screens/Evidence"
import { DataHealth } from "./screens/DataHealth"
import { Audit } from "./screens/Audit"
import { Scenarios } from "./screens/Scenarios"
import { Recovery } from "./screens/Recovery"
import { Protection } from "./screens/Protection"
import { Actions } from "./screens/Actions"
import { Outcomes } from "./screens/Outcomes"
import { Connections } from "./screens/Connections"
import { AiMcp } from "./screens/AiMcp"

const SCREENS: Record<Page, ComponentType> = {
  world: CashWorldScreen,
  now: CashNow,
  ahead: CashAhead,
  outlook: Outlook,
  evidence: Evidence,
  health: DataHealth,
  audit: Audit,
  scenarios: Scenarios,
  recovery: Recovery,
  protection: Protection,
  actions: Actions,
  outcomes: Outcomes,
  connections: Connections,
  ai: AiMcp,
}

export default function App() {
  const s = useApp()
  const [collapsed, setCollapsed] = useState(() => innerWidth < 1366)
  const [mobileNav, setMobileNav] = useState(false)
  const Screen = SCREENS[s.page]
  useEffect(() => {
    document.title = "Thirvive · " + PAGE[s.page].l
  }, [s.page])
  useEffect(() => setMobileNav(false), [s.page])
  useEffect(() => {
    // deep link: ?p=<page>
    const p = new URLSearchParams(location.search).get("p") as Page | null
    if (p && p in SCREENS) act.nav(p)
  }, [])
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !(e.target as HTMLElement).closest("input,textarea,select")
      ) {
        e.preventDefault()
        document
          .querySelector<HTMLInputElement>('header input[aria-label="Search"]')
          ?.focus()
      }
    }
    addEventListener("keydown", h)
    return () => removeEventListener("keydown", h)
  }, [])
  return (
    <div className="flex h-dvh min-h-[560px] w-full overflow-hidden bg-ground">
      <div
        className={`${
          mobileNav ? "fixed inset-y-0 left-0 z-40 flex" : "hidden"
        } lg:static lg:flex`}
      >
        <Sidebar
          collapsed={collapsed && !mobileNav}
          onToggle={() => setCollapsed(!collapsed)}
        />
      </div>
      {mobileNav && (
        <button
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileNav(false)}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setMobileNav(!mobileNav)} />
        <Banner />
        <main className="relative min-h-0 flex-1" key={s.page}>
          <Screen />
        </main>
      </div>
    </div>
  )
}
