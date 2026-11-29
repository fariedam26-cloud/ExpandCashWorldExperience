import { useMemo, useState } from "react"
import {
  type Assumptions,
  H,
  PRESETS,
  isDiscretionary,
  isSupplier,
} from "../model/data"
import {
  A,
  SALES,
  amountOf,
  counts,
  dt,
  fmt,
  isActive,
  live,
  series,
  sh,
  shiftOf,
  statsX,
  wkn,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { CashChart, type Ev, type Line } from "../ui/CashChart"
import { Head, H4, Icon, KV, Kpi, Note, Pill } from "../ui/kit"

interface Def {
  k: string
  n: string
  icon: string
  min: number
  max: number
  step: number
  get: (o: Assumptions) => number | null
  set: (v: number | null) => Partial<Assumptions>
  fmt: (v: number | null) => string
  d: string
  only: (o: Assumptions) => Partial<Assumptions>
  toggle?: number
}
const DEFS: Def[] = [
  {
    k: "custDelay",
    n: "Customer payment delay",
    icon: "users",
    min: 0,
    max: 30,
    step: 1,
    get: (o) => o.custDelay,
    set: (v) => ({ custDelay: v ?? 0 }),
    fmt: (v) => (v ? "+" + v + " days" : "On time"),
    d: "Every money-in item arrives later by this many days. Likely money only matters on the Expected Path.",
    only: (o) => ({ custDelay: o.custDelay }),
  },
  {
    k: "supShift",
    n: "Supplier payment timing",
    icon: "truck",
    min: -14,
    max: 21,
    step: 1,
    get: (o) => o.supShift,
    set: (v) => ({ supShift: v ?? 0 }),
    fmt: (v) =>
      !v ? "As agreed" : v > 0 ? v + " days later" : -v + " days earlier",
    d: "Supplier payables move by this many days. A real change needs supplier agreement.",
    only: (o) => ({ supShift: o.supShift }),
  },
  {
    k: "revenue",
    n: "Revenue change",
    icon: "now",
    min: -40,
    max: 30,
    step: 5,
    get: (o) => Math.round((o.revenue - 1) * 100),
    set: (v) => ({ revenue: 1 + (v ?? 0) / 100 }),
    fmt: (v) => (v ? (v > 0 ? "+" : "") + v + "% daily sales" : "No change"),
    d: "Daily sales add more or less each day.",
    only: (o) => ({ revenue: o.revenue }),
  },
  {
    k: "costs",
    n: "Cost change",
    icon: "receipt",
    min: -10,
    max: 30,
    step: 5,
    get: (o) => Math.round((o.costs - 1) * 100),
    set: (v) => ({ costs: 1 + (v ?? 0) / 100 }),
    fmt: (v) => (v ? (v > 0 ? "+" : "") + v + "% on money out" : "No change"),
    d: "Every payment going out is larger or smaller by this share.",
    only: (o) => ({ costs: o.costs }),
  },
  {
    k: "discretionary",
    n: "Discretionary spending cut",
    icon: "sliders",
    min: 0,
    max: 100,
    step: 10,
    get: (o) => Math.round(o.discretionary * 100),
    set: (v) => ({ discretionary: (v ?? 0) / 100 }),
    fmt: (v) => (v ? "−" + v + "% marketing & subscriptions" : "No cut"),
    d: "Reduces marketing and subscriptions only. Payroll, rent and tax are never treated as discretionary.",
    only: (o) => ({ discretionary: o.discretionary }),
  },
  {
    k: "hireDay",
    n: "Hiring date",
    icon: "user",
    min: 0,
    max: H,
    step: 1,
    toggle: 28,
    get: (o) => o.hireDay,
    set: (v) => ({ hireDay: v }),
    fmt: (v) => (v == null ? "No new hire" : "Starts " + dt(v) + " · 18K/mo"),
    d: "A new monthly salary starts on this date and repeats every 30 days.",
    only: (o) => ({ hireDay: o.hireDay, hireCost: o.hireCost }),
  },
  {
    k: "fundingDay",
    n: "Funding timing",
    icon: "coins",
    min: 0,
    max: H,
    step: 1,
    toggle: 35,
    get: (o) => o.fundingDay,
    set: (v) => ({ fundingDay: v }),
    fmt: (v) => (v == null ? "No facility" : "50K drawn " + dt(v)),
    d: "A hypothetical facility drawdown. It is never counted in your real Cash Path, even if you adopt the scenario.",
    only: (o) => ({ fundingDay: o.fundingDay, fundingAmt: o.fundingAmt }),
  },
]
const below = (d: number[], buf: number) => d.filter((v) => v < buf).length
const isSet = (def: Def, o: Assumptions) => {
  const v = def.get(o)
  return def.toggle != null ? v != null : !!v
}

export function Scenarios() {
  const s = useApp(),
    D = derive(s),
    { c } = D,
    o = s.scn
  const [name, setName] = useState("")
  const base = statsX(c, s.mode),
    sc = statsX(c, s.mode, o)
  const bS = useMemo(() => series(c, s.mode), [c, s.mode]),
    sS = useMemo(() => series(c, s.mode, o), [c, s.mode, o])
  const weeks = useMemo(
    () =>
      Array.from({ length: 13 }, (_, i) => {
        const a = i * 7,
          L = live(c).filter((x) => {
            const d = x.d + shiftOf(x, o)
            return d >= a && d < a + 7
          })
        const hire =
          o.hireDay != null &&
          Array.from({ length: 4 }, (_, k) => o.hireDay! + k * 30).some(
            (h) => h >= a && h < a + 7,
          )
        return {
          inflow:
            L.filter((x) => x.t === "in" && counts(x, s.mode)).reduce(
              (q, x) => q + amountOf(c, x, o),
              0,
            ) +
            SALES(c) * o.revenue * 7 +
            (o.fundingDay != null && o.fundingDay >= a && o.fundingDay < a + 7
              ? o.fundingAmt * c.k
              : 0),
          outflow:
            L.filter((x) => x.t === "out").reduce(
              (q, x) => q + amountOf(c, x, o),
              0,
            ) + (hire ? o.hireCost * c.k : 0),
        }
      }),
    [c, o, s.mode],
  )
  const events: Ev[] = live(c).map((x) => ({
    id: x.id,
    d: Math.min(H, x.d + shiftOf(x, o)),
    t: x.t,
    a: amountOf(c, x, o),
    counted: counts(x, s.mode),
    label: `${x.r} · ${x.n}${
      shiftOf(x, o) ? " · moved " + shiftOf(x, o) + "d" : ""
    }`,
  }))
  const active = isActive(o),
    dp = (v: number) => (v >= 0 ? dt(v) : "none")
  const selDef = DEFS.find((d) => d.k === s.sel.scenarios)
  const preset = PRESETS.find((p) => p.id === s.scnPreset)
  const lines: Line[] = [
    { data: bS, color: "#2f7bff", label: "Baseline", width: 2.5, area: true },
  ]
  if (active)
    lines.push({
      data: sS,
      color: "#ff9a3c",
      dash: "6 4",
      label: "Scenario",
      width: 2.2,
    })
  const bb = below(bS, D.buf),
    sb = below(sS, D.buf)
  return (
    <Workspace
      id="scenarios"
      kpis={
        <>
          <Kpi
            icon="low"
            label="Minimum cash"
            value={fmt(sc.min)}
            delta={
              active
                ? (sc.min - base.min >= 0 ? "+" : "") + sh(sc.min - base.min)
                : undefined
            }
            deltaTone={sc.min >= base.min ? "ok" : "red"}
            sub={"baseline " + fmt(base.min)}
            tone={sc.min < D.buf ? "red" : "cyan"}
          />
          <Kpi
            icon="flag"
            label="Pressure date"
            value={dp(sc.dip)}
            sub={"baseline " + dp(base.dip)}
            tone={sc.dip >= 0 ? "orange" : "ok"}
          />
          <Kpi
            icon="alert"
            label="Days below buffer"
            value={sb}
            delta={active ? (sb - bb > 0 ? "+" : "") + (sb - bb) : undefined}
            deltaTone={sb <= bb ? "ok" : "red"}
            sub={"baseline " + bb + " of 92"}
            tone="orange"
          />
          <Kpi
            icon="outlook"
            label="Cash at week 13"
            value={sh(sS[H])}
            sub={"baseline " + sh(bS[H])}
            tone="violet"
          />
          <Kpi
            icon="shield"
            label="Safe to spend"
            value={fmt(sc.safe)}
            sub={"baseline " + fmt(base.safe)}
            tone="ok"
          />
          <Kpi
            icon="sliders"
            label="Active assumptions"
            value={
              DEFS.filter((d) => isSet(d, o)).length + Object.keys(o.sh).length
            }
            sub={
              preset ? preset.n : active ? "Custom scenario" : "Baseline only"
            }
            tone="blue"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="scenarios" size={15} className="text-cyan" />
          Baseline vs scenario
        </span>
      }
      toolbar={
        <>
          <div className="seg">
            <button
              className={s.mode === "safe" ? "on" : ""}
              onClick={() => act.setMode("safe")}
            >
              Safety
            </button>
            <button
              className={s.mode === "exp" ? "on" : ""}
              onClick={() => act.setMode("exp")}
            >
              Expected
            </button>
          </div>
          <button
            className="btn"
            onClick={() => {
              act.setWorldMode("simulate")
              act.nav("world")
            }}
            disabled={!active}
          >
            <Icon name="world" size={12} />
            Simulate in Cash World
          </button>
          <button
            className="btn btn-ghost"
            onClick={act.resetScenario}
            disabled={!active}
          >
            Reset
          </button>
        </>
      }
      rightTitle={selDef ? "Selected assumption" : "Scenario"}
      right={selDef ? <AssumptionDetail def={selDef} /> : <ScenarioSummary />}
      bottomTitle="Scenario history & comparison"
      bottomRight={
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            act.saveScenario(
              name.trim() ||
                preset?.n ||
                "Scenario " + (s.scnHistory.length + 1),
            )
            setName("")
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name this scenario"
            className="h-6 w-44 !py-0 text-[11.5px]"
            aria-label="Scenario name"
          />
          <button
            className="btn btn-primary !py-0.5"
            disabled={!active || s.RPL != null}
          >
            Save run
          </button>
        </form>
      }
      bottom={<History bS={bS} />}
      centerClass="flex flex-col"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
        <span className="label-xs mr-1">Presets</span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => act.applyPreset(p.id)}
            className={`btn !py-1 ${s.scnPreset === p.id ? "btn-primary" : ""}`}
          >
            {p.n}
          </button>
        ))}
      </div>
      <div className="relative min-h-[220px] flex-1">
        <CashChart
          lines={lines}
          buf={D.buf}
          day={0}
          weeks={weeks}
          events={events}
          selWeek={null}
          selItem={null}
          onWeek={() => {}}
          onEvent={(id) => act.nav("evidence", id)}
          low={{ d: sc.minDay, v: sc.min }}
          dip={sc.dip}
        />
      </div>
      <div className="grid shrink-0 grid-cols-1 gap-2 border-t border-line p-2.5 md:grid-cols-2 2xl:grid-cols-4">
        {DEFS.map((d) => (
          <AssumptionCard key={d.k} def={d} />
        ))}
        <ItemShifts />
      </div>
    </Workspace>
  )
}

function AssumptionCard({ def }: { def: Def }) {
  const s = useApp(),
    o = s.scn,
    v = def.get(o),
    on = s.sel.scenarios === def.k,
    set = isSet(def, o)
  return (
    <div
      onClick={() => act.select("scenarios", def.k)}
      className={`cursor-pointer rounded-lg border px-2.5 py-2 transition ${
        on
          ? "border-cyan bg-[#0c3f52]/30"
          : set
            ? "border-orange/60 bg-[#2a1a08]/40"
            : "border-line bg-tile/60 hover:border-line-2"
      }`}
    >
      <div className="flex items-center gap-1.5 text-[11.5px] font-bold">
        <Icon
          name={def.icon}
          size={13}
          className={set ? "text-orange" : "text-mut"}
        />
        {def.n}
        {def.toggle != null && (
          <input
            type="checkbox"
            className="ml-auto"
            checked={v != null}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              act.setScenario(def.set(e.target.checked ? def.toggle! : null))
            }
            aria-label={"Enable " + def.n}
          />
        )}
      </div>
      <div className={`num text-[11px] ${set ? "text-orange" : "text-mut"}`}>
        {def.fmt(v)}
      </div>
      <input
        type="range"
        min={def.min}
        max={def.max}
        step={def.step}
        value={v ?? def.toggle ?? 0}
        disabled={def.toggle != null && v == null}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => act.setScenario(def.set(+e.target.value))}
        className="mt-1 w-full"
        aria-label={def.n}
      />
    </div>
  )
}

function ItemShifts() {
  const s = useApp(),
    keys = Object.keys(s.scn.sh)
  return (
    <div
      onClick={() => act.select("scenarios", null)}
      className="cursor-pointer rounded-lg border border-line bg-tile/60 px-2.5 py-2 hover:border-line-2"
    >
      <div className="flex items-center gap-1.5 text-[11.5px] font-bold">
        <Icon
          name="ahead"
          size={13}
          className={keys.length ? "text-orange" : "text-mut"}
        />
        Item timing shifts
      </div>
      {keys.length ? (
        keys.map((k) => {
          const it = s.items.find((x) => x.id === k)
          return (
            <div
              key={k}
              className="flex items-center justify-between text-[11px]"
            >
              <span className="truncate">{it?.n ?? k}</span>
              <span className="flex items-center gap-1">
                <b className="num text-orange">
                  {s.scn.sh[k] > 0 ? "+" : ""}
                  {s.scn.sh[k]}d
                </b>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    act.shiftItemInScenario(k, -s.scn.sh[k])
                  }}
                  className="text-mut hover:text-ink"
                  aria-label="Remove shift"
                >
                  <Icon name="x" size={11} />
                </button>
              </span>
            </div>
          )
        })
      ) : (
        <div className="text-[11px] text-mut">
          Shift individual items from the Cash World inspector.
        </div>
      )}
    </div>
  )
}

function AssumptionDetail({ def }: { def: Def }) {
  const s = useApp(),
    { c } = derive(s),
    o = s.scn
  const base = statsX(c, s.mode),
    alone = statsX(c, s.mode, def.only(o)),
    all = statsX(c, s.mode, o)
  const affected = live(c).filter((x) =>
    def.k === "custDelay"
      ? x.t === "in"
      : def.k === "supShift"
        ? isSupplier(x)
        : def.k === "costs"
          ? x.t === "out"
          : def.k === "discretionary"
            ? isDiscretionary(x)
            : false,
  )
  return (
    <>
      <Head
        icon={def.icon}
        kicker="ASSUMPTION"
        title={def.n}
        color={isSet(def, o) ? "#ff9a3c" : "#22d3ee"}
        sub={def.fmt(def.get(o))}
        right={
          <button
            className="text-mut hover:text-ink"
            onClick={() => act.select("scenarios", null)}
            aria-label="Back to scenario"
          >
            <Icon name="x" size={14} />
          </button>
        }
      />
      <Note className="!text-ink">{def.d}</Note>
      <H4>Sensitivity · {s.mode === "safe" ? "Safety" : "Expected"} Path</H4>
      <KV k="Baseline minimum" v={fmt(base.min)} />
      <KV
        k="With this assumption alone"
        v={fmt(alone.min)}
        tone={
          alone.min < base.min
            ? "orange"
            : alone.min > base.min
              ? "ok"
              : undefined
        }
      />
      <KV k="With all assumptions" v={fmt(all.min)} />
      <KV
        k="Pressure date (alone)"
        v={alone.dip >= 0 ? dt(alone.dip) : "none"}
      />
      {affected.length > 0 && (
        <>
          <H4>Affected records · {affected.length}</H4>
          {affected.slice(0, 8).map((x) => (
            <div
              key={x.id}
              className="flex justify-between border-b border-line/70 py-1 text-[11.5px]"
            >
              <span className="truncate">
                {x.r} · {x.n}
              </span>
              <span className="num text-mut">
                {sh(A(c, x))} · {dt(x.d)}
              </span>
            </div>
          ))}
        </>
      )}
      {def.k === "fundingDay" && (
        <Pill tone="violet" className="mt-2">
          Hypothetical · never in the real Cash Path
        </Pill>
      )}
      <div className="mt-2.5 flex gap-1.5">
        <button
          className="btn"
          onClick={() =>
            act.setScenario(def.set(def.toggle != null ? null : 0))
          }
        >
          Reset this assumption
        </button>
      </div>
    </>
  )
}

function ScenarioSummary() {
  const s = useApp(),
    D = derive(s),
    { c } = D,
    o = s.scn,
    preset = PRESETS.find((p) => p.id === s.scnPreset)
  const base = statsX(c, s.mode),
    sc = statsX(c, s.mode, o),
    active = isActive(o)
  return (
    <>
      <Head
        icon="scenarios"
        kicker="SCENARIO HUB"
        title={
          preset ? preset.n : active ? "Custom scenario" : "Compare futures"
        }
        color="#ff9a3c"
      />
      <Note>
        Private what-ifs over the same calculation engine. Your real Cash Path
        never changes, and nothing here becomes an actual result.
      </Note>
      <H4>Impact</H4>
      <KV
        k="Safe to spend"
        v={fmt(base.safe) + (active ? " → " + fmt(sc.safe) : "")}
      />
      <KV
        k="Lowest cash"
        v={fmt(base.min) + (active ? " → " + fmt(sc.min) : "")}
        tone={active && sc.min < base.min ? "orange" : undefined}
      />
      <KV
        k="First dip below buffer"
        v={
          (base.dip >= 0 ? dt(base.dip) : "none") +
          (active ? " → " + (sc.dip >= 0 ? dt(sc.dip) : "none") : "")
        }
      />
      <KV
        k="Cash runs out"
        v={
          (base.neg >= 0 ? dt(base.neg) : "never") +
          (active ? " → " + (sc.neg >= 0 ? dt(sc.neg) : "never") : "")
        }
      />
      <KV k="Lowest week" v={"W" + wkn(sc.minDay)} />
      {active ? (
        <Note className="mt-2">
          <b className="text-ink">Why it differs:</b>{" "}
          {preset
            ? preset.w
            : "Your adjusted assumptions change the timing or size of the affected cash events; the engine recomputes every day of the 13 weeks."}
        </Note>
      ) : (
        <Note className="mt-2">
          Pick a preset or move an assumption to compare it with your baseline.
        </Note>
      )}
      <H4>Next steps</H4>
      <div className="flex flex-wrap gap-1.5">
        <button
          className="btn"
          onClick={() => {
            act.setWorldMode("simulate")
            act.nav("world")
          }}
          disabled={!active}
        >
          View in Cash World
        </button>
        <button className="btn" onClick={() => act.nav("recovery")}>
          Find recovery options
        </button>
        <button className="btn" onClick={() => act.nav("protection")}>
          Protection options
        </button>
      </div>
    </>
  )
}

function History({ bS }: { bS: number[] }) {
  const s = useApp(),
    { buf } = derive(s)
  if (!s.scnHistory.length)
    return (
      <Note className="px-3 py-3">
        No saved scenario runs yet. Save one to compare it later; each save is
        also recorded in Audit.
      </Note>
    )
  return (
    <table className="w-full text-[11.5px]">
      <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
        <tr>
          {[
            "Run",
            "Scenario",
            "Saved",
            "Minimum cash",
            "vs baseline",
            "Pressure date",
            "",
          ].map((h) => (
            <th key={h} className="px-3 py-1.5">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {s.scnHistory
          .slice()
          .reverse()
          .map((h) => {
            const d = h.min - Math.min(...bS)
            return (
              <tr key={h.id} className="border-t border-line/60">
                <td className="px-3 py-1.5 font-bold">#{h.id}</td>
                <td className="px-3">{h.n}</td>
                <td className="num px-3 text-mut">
                  {new Date(h.at).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </td>
                <td
                  className={`num px-3 font-bold ${
                    h.min < buf ? "text-red" : ""
                  }`}
                >
                  {fmt(h.min)}
                </td>
                <td className={`num px-3 ${d < 0 ? "text-orange" : "text-ok"}`}>
                  {d >= 0 ? "+" : ""}
                  {fmt(d)}
                </td>
                <td className="px-3">{h.dip >= 0 ? dt(h.dip) : "none"}</td>
                <td className="px-3">
                  <button
                    className="btn !py-0.5"
                    onClick={() => act.loadScenario(h.id)}
                  >
                    Load
                  </button>
                </td>
              </tr>
            )
          })}
      </tbody>
    </table>
  )
}
