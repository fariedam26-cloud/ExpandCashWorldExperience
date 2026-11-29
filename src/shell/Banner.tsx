import { isActive } from "../model/engine"
import { act, useApp } from "../model/store"
import { Icon } from "../ui/kit"
import { MODE_PAGES } from "./nav"

export function Banner() {
  const s = useApp()
  if (s.RPL != null) {
    const r = s.RUNS.find((x) => x.id === s.RPL)
    return (
      <div className="flex shrink-0 items-center gap-2 border-b border-[#4b3c99] bg-[#1b1540] px-3 py-1.5 text-[12px]">
        <Icon name="audit" size={14} className="text-violet" />
        <b className="text-violet">
          Replay · Run #{r?.id} ({r?.type})
        </b>
        <span className="truncate text-mut">
          This is what Thirvive believed then. Approvals and execution are
          paused; nothing here changes your live data.
        </span>
        <button
          className="btn btn-primary ml-auto !py-1"
          onClick={act.returnLive}
        >
          Return to live
        </button>
      </div>
    )
  }
  if (s.worldMode === "simulate" && MODE_PAGES.includes(s.page)) {
    return (
      <div className="flex shrink-0 items-center gap-2 border-b border-[#7a4a14] bg-[#2a1a08] px-3 py-1.5 text-[12px]">
        <Icon name="scenarios" size={14} className="text-orange" />
        <b className="text-orange">Simulation</b>
        <span className="truncate text-mut">
          {isActive(s.scn)
            ? "Figures include your scenario assumptions. They are hypothetical and never change your real Cash Path."
            : "No assumptions set. Adjust them in Scenarios to see a simulated future."}
        </span>
        <button
          className="btn ml-auto !py-1"
          onClick={() => act.nav("scenarios")}
        >
          Edit assumptions
        </button>
        <button className="btn !py-1" onClick={() => act.setWorldMode("live")}>
          Back to live
        </button>
      </div>
    )
  }
  return null
}
