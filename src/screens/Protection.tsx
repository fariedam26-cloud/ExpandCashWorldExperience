import {
  type Item,
  PP,
  type Protect,
  isDiscretionary,
  isRequired,
  isSupplier,
} from "../model/data"
import {
  A,
  cashX,
  dt,
  fmt,
  live,
  series,
  sh,
  statsX,
  wkn,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import {
  Head,
  H4,
  Icon,
  KV,
  Kpi,
  Note,
  Pill,
  type Tone,
  useSize,
} from "../ui/kit"
import { LIFECYCLE, lifeStage } from "./Recovery"

type Cls = { l: string, tone: Tone, icon: string, d: string }
const classOf = (x: Item): Cls =>
  isRequired(x)
    ? {
        l: "Required",
        tone: "red",
        icon: "lock",
        d: "Legal or contractual obligation with no legitimate change path. Never treated as optional.",
      }
    : /lease|equipment/i.test(x.n)
      ? {
          l: "Contractual",
          tone: "orange",
          icon: "receipt",
          d: "Signed contract. Changing it means renegotiating terms, which is outside this plan.",
        }
      : isSupplier(x)
        ? {
            l: "Changeable · needs agreement",
            tone: "warn",
            icon: "users",
            d: "Timing can move only if the supplier agrees. Thirvive prepares the request; you decide.",
          }
        : isDiscretionary(x)
          ? {
              l: "Discretionary",
              tone: "ok",
              icon: "sliders",
              d: "Within your control to defer or reduce.",
            }
          : {
              l: "Committed",
              tone: "blue",
              icon: "check",
              d: "Committed outflow.",
            }

export function Protection() {
  const s = useApp(),
    D = derive(s),
    { c } = D
  const outs = live(c)
    .filter((x) => x.t === "out" && x.d >= s.day)
    .sort((a, b) => a.d - b.d)
  const st = D.baseSafe,
    win = pressureWindow(series(c, "safe"), D.buf)
  const req = outs.filter((x) => isRequired(x) || /lease/i.test(x.n)),
    chg = outs.filter((x) => !isRequired(x) && !/lease/i.test(x.n))
  const selPP = PP.find((p) => p.id === s.sel.protection),
    selItem = !selPP
      ? s.items.find((x) => x.id === s.sel.protection)
      : undefined
  const P: Record<string, boolean> = {}
  PP.forEach((p) => {
    if (s.PL[p.id]) P[p.id] = true
  })
  const relief = PP.filter((p) => s.PL[p.id]).reduce((a, p) => a + p.v * c.k, 0)
  return (
    <Workspace
      id="protection"
      kpis={
        <>
          <Kpi
            icon="out"
            label="Obligations · 13 weeks"
            value={sh(outs.reduce((a, x) => a + A(c, x), 0))}
            sub={outs.length + " payments"}
            tone="orange"
          />
          <Kpi
            icon="lock"
            label="Required & contractual"
            value={sh(req.reduce((a, x) => a + A(c, x), 0))}
            sub="payroll · rent · tax · lease"
            tone="red"
          />
          <Kpi
            icon="sliders"
            label="Potentially changeable"
            value={sh(chg.reduce((a, x) => a + A(c, x), 0))}
            sub="suppliers · discretionary"
            tone="ok"
          />
          <Kpi
            icon="flag"
            label="Pressure window"
            value={win ? dt(win[0]) : "None"}
            sub={
              win
                ? "to " + dt(win[1]) + " · " + (win[1] - win[0] + 1) + " days"
                : "13 weeks above buffer"
            }
            tone={win ? "orange" : "ok"}
          />
          <Kpi
            icon="shield"
            label="Relief available"
            value={sh(PP.reduce((a, p) => a + p.v * c.k, 0))}
            sub={PP.length + " legitimate options"}
            tone="cyan"
          />
          <Kpi
            icon="check"
            label="Selected relief"
            value={sh(relief)}
            sub={relief ? "in your plan · not yet real" : "nothing selected"}
            tone="violet"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="protection" size={15} className="text-cyan" />
          Obligations & liquidity pressure
        </span>
      }
      toolbar={
        <span className="flex gap-1.5">
          {[
            ["Required", "red"],
            ["Contractual", "orange"],
            ["Needs agreement", "warn"],
            ["Discretionary", "ok"],
          ].map(([l, t]) => (
            <Pill key={l} tone={t as Tone}>
              {l}
            </Pill>
          ))}
        </span>
      }
      rightTitle={selItem ? "Obligation" : "Intervention"}
      right={
        selItem ? (
          <ObligationDetail x={selItem} />
        ) : (
          <InterventionDetail p={selPP ?? PP[0]} />
        )
      }
      bottomTitle="Legitimate interventions · compared"
      bottomRight={
        <button
          className="btn btn-primary !py-0.5"
          onClick={act.handoff}
          disabled={!Object.keys(P).length || s.RPL != null}
        >
          Ready for action
        </button>
      }
      bottom={<Interventions />}
      centerClass="flex flex-col"
    >
      <div className="h-[118px] shrink-0 border-b border-line p-2">
        <PressureStrip win={win} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full whitespace-nowrap text-[11.5px]">
          <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
            <tr>
              {[
                "Due",
                "Obligation",
                "Class",
                "Amount",
                "Balance after",
                "Window",
                "Intervention",
              ].map((h) => (
                <th key={h} className="px-3 py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {outs.map((x) => {
              const k = classOf(x),
                bal = cashX(c, x.d, "safe"),
                inWin = win && x.d >= win[0] - 7 && x.d <= win[1],
                pp = PP.find((p) => p.x[x.id])
              return (
                <tr
                  key={x.id}
                  onClick={() => act.select("protection", x.id)}
                  className={`cursor-pointer border-t border-line/60 row-hover ${
                    s.sel.protection === x.id ? "row-sel" : ""
                  }`}
                >
                  <td className="num px-3 py-2 text-mut">{dt(x.d)}</td>
                  <td className="px-3">
                    <span className="flex items-center gap-1.5">
                      <Icon name={k.icon} size={12} className="text-mut" />
                      <b>{x.n}</b>
                    </span>
                    <span className="text-[10.5px] text-mut">{x.r}</span>
                  </td>
                  <td className="px-3">
                    <Pill tone={k.tone}>{k.l}</Pill>
                  </td>
                  <td className="num px-3 font-bold text-orange">
                    −{fmt(A(c, x))}
                  </td>
                  <td
                    className={`num px-3 ${
                      bal < D.buf ? "font-bold text-red" : ""
                    }`}
                  >
                    {fmt(bal)}
                  </td>
                  <td className="px-3">
                    {inWin ? (
                      <Pill tone="orange">Pressure</Pill>
                    ) : (
                      <span className="text-dim">—</span>
                    )}
                  </td>
                  <td className="px-3" onClick={(e) => e.stopPropagation()}>
                    {pp ? (
                      <button
                        className={`btn !py-0.5 ${
                          s.PL[pp.id] ? "btn-primary" : ""
                        }`}
                        onClick={() => act.select("protection", pp.id)}
                      >
                        {s.PL[pp.id] ? "Selected" : "Option available"}
                      </button>
                    ) : (
                      <span className="text-[10.5px] text-dim">
                        {isRequired(x) ? "Protected · no change path" : "None"}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {st.dip < 0 && (
        <Note className="border-t border-line px-3 py-2">
          No pressure in the Safety Path. Protection options stay available but
          are not needed now.
        </Note>
      )}
    </Workspace>
  )
}

function pressureWindow(d: number[], buf: number): [number, number] | null {
  const a = d.findIndex((v) => v < buf)
  if (a < 0) return null
  let b = a
  while (b + 1 < d.length && d[b + 1] < buf) b++
  return [a, b]
}

function PressureStrip({ win }: { win: [number, number] | null }) {
  const s = useApp(),
    D = derive(s),
    { c } = D
  const [ref, { w, h }] = useSize<HTMLDivElement>()
  const base = series(c, "safe"),
    po: Record<string, number> = Object.assign(
      {},
      ...PP.filter((p) => s.PL[p.id]).map((p) => p.x),
    ),
    withP = series(c, "safe", { sh: po })
  if (!w) return <div ref={ref} className="h-full" />
  const mn = Math.min(...base, ...withP, 0),
    mx = Math.max(...base, ...withP),
    X = (i: number) => 40 + (i / 91) * (w - 50),
    Y = (v: number) => 8 + (h - 20) - ((v - mn) / (mx - mn || 1)) * (h - 20)
  const p = (d: number[]) =>
    d.map((v, i) => (i ? "L" : "M") + X(i) + "," + Y(v)).join("")
  return (
    <div ref={ref} className="relative h-full">
      <svg
        width={w}
        height={h}
        role="img"
        aria-label="Safety Path with pressure window"
      >
        {win && (
          <rect
            x={X(win[0])}
            y={4}
            width={X(win[1]) - X(win[0])}
            height={h - 12}
            fill="rgba(255,154,60,.12)"
            stroke="#ff9a3c"
            strokeOpacity=".4"
            strokeDasharray="3 3"
          />
        )}
        <line
          x1={40}
          x2={w - 10}
          y1={Y(D.buf)}
          y2={Y(D.buf)}
          stroke="#f5b02e"
          strokeDasharray="5 4"
        />
        <path d={p(base)} fill="none" stroke="#2f7bff" strokeWidth="2" />
        {Object.keys(po).length > 0 && (
          <path
            d={p(withP)}
            fill="none"
            stroke="#38f0a8"
            strokeWidth="1.8"
            strokeDasharray="5 3"
          />
        )}
        <text x={4} y={Y(D.buf) + 3} fontSize="9.5" fill="#f5b02e">
          buffer
        </text>
        {win && (
          <text
            x={X(win[0]) + 4}
            y={16}
            fontSize="9.5"
            fontWeight="800"
            fill="#ff9a3c"
          >
            Pressure window · {dt(win[0])}–{dt(win[1])}
          </text>
        )}
      </svg>
      <div className="absolute right-2 top-0 flex gap-3 text-[10px] font-bold text-mut">
        <span className="flex items-center gap-1">
          <span className="h-0.5 w-3 bg-[#2f7bff]" />
          Safety Path
        </span>
        <span className="flex items-center gap-1">
          <span className="h-0.5 w-3 bg-[#38f0a8]" />
          With selected protection
        </span>
      </div>
    </div>
  )
}

function InterventionDetail({ p }: { p: Protect }) {
  const s = useApp(),
    { c } = derive(s),
    b = statsX(c, "safe"),
    a = statsX(c, "safe", { sh: p.x }),
    st = lifeStage(s, p.id)
  const it = s.items.find((x) => x.id === Object.keys(p.x)[0])
  return (
    <>
      <Head
        icon="shield"
        kicker={"INTERVENTION · " + LIFECYCLE[st].toUpperCase()}
        title={p.n}
        color="#22d3ee"
      />
      <Note className="!text-ink">{p.s}</Note>
      <H4>Effect</H4>
      <KV k="Cash relief" v={sh(p.v * c.k) + " moved"} tone="cyan" />
      <KV
        k="Timing"
        v={it ? dt(it.d) + " → " + dt(it.d + Object.values(p.x)[0]) : "—"}
      />
      <KV
        k="Projected low"
        v={fmt(b.min) + " → " + fmt(a.min)}
        tone={a.min > b.min ? "ok" : undefined}
      />
      <KV
        k="First pressure"
        v={
          (b.dip >= 0 ? "Wk " + wkn(b.dip) : "none") +
          " → " +
          (a.dip >= 0 ? "Wk " + wkn(a.dip) : "none")
        }
      />
      <H4>Relief</H4>
      <Note className="!text-ink">{p.relief}</Note>
      <H4>Cost</H4>
      <Note className="!text-ink">{p.cost}</Note>
      <H4>Operational trade-off</H4>
      <Note className="!text-ink">{p.tradeoff}</Note>
      <H4>Risk</H4>
      <Note className="!text-ink">{p.risk}</Note>
      <div className="mt-2.5 flex gap-1.5">
        <button
          className={`btn ${s.PL[p.id] ? "" : "btn-primary"}`}
          onClick={() => act.planToggle(p.id)}
          disabled={st >= 2}
        >
          {s.PL[p.id] ? "Remove from plan" : "Select for my plan"}
        </button>
        {st >= 2 && (
          <button
            className="btn"
            onClick={() => act.nav("actions", "h" + p.id)}
          >
            Open action
          </button>
        )}
      </div>
      <Note className="mt-2">
        Moving a payment only shifts timing. The obligation remains and is still
        paid in full.
      </Note>
    </>
  )
}

function ObligationDetail({ x }: { x: Item }) {
  const s = useApp(),
    { c } = derive(s),
    k = classOf(x),
    pp = PP.find((p) => p.x[x.id])
  return (
    <>
      <Head
        icon={k.icon}
        kicker={"OBLIGATION · " + k.l.toUpperCase()}
        title={x.n}
        color="#ff8a45"
      />
      <Pill tone={k.tone}>{k.l}</Pill>
      <Note className="mt-2 !text-ink">{k.d}</Note>
      <H4>Details</H4>
      <KV k="Amount" v={"−" + fmt(A(c, x))} />
      <KV k="Due" v={dt(x.d) + " · week " + wkn(x.d)} />
      <KV k="Reference" v={x.r} />
      <KV k="Evidence" v={(x.ev ?? "") + " · " + (x.fr ?? "Current")} />
      <KV k="Balance after · Safety" v={fmt(cashX(c, x.d, "safe"))} />
      <div className="mt-2.5 flex gap-1.5">
        {pp ? (
          <button
            className="btn btn-primary"
            onClick={() => act.select("protection", pp.id)}
          >
            View intervention
          </button>
        ) : (
          <Note>
            {isRequired(x)
              ? "No intervention: required obligations are protected and always counted."
              : "No legitimate intervention identified."}
          </Note>
        )}
      </div>
    </>
  )
}

function Interventions() {
  const s = useApp(),
    { c } = derive(s),
    b = statsX(c, "safe")
  return (
    <table className="w-full text-[11.5px]">
      <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
        <tr>
          {[
            "Intervention",
            "Relief",
            "Cost",
            "Trade-off",
            "Risk",
            "Low after",
            "Stage",
            "",
          ].map((h) => (
            <th key={h} className="px-3 py-1.5">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {PP.map((p) => {
          const a = statsX(c, "safe", { sh: p.x }),
            st = lifeStage(s, p.id)
          return (
            <tr
              key={p.id}
              onClick={() => act.select("protection", p.id)}
              className={`cursor-pointer border-t border-line/60 row-hover ${
                s.sel.protection === p.id ? "row-sel" : ""
              }`}
            >
              <td className="px-3 py-1.5 font-bold">{p.n}</td>
              <td className="num px-3 text-cyan">{sh(p.v * c.k)}</td>
              <td className="px-3 text-mut">{p.cost}</td>
              <td className="px-3 text-mut">{p.tradeoff}</td>
              <td className="px-3">{p.risk}</td>
              <td className={`num px-3 ${a.min > b.min ? "text-ok" : ""}`}>
                {fmt(a.min)}
              </td>
              <td className="px-3">
                <Pill tone={st ? "violet" : "mute"}>{LIFECYCLE[st]}</Pill>
              </td>
              <td className="px-3" onClick={(e) => e.stopPropagation()}>
                <button
                  className={`btn !py-0.5 ${s.PL[p.id] ? "btn-primary" : ""}`}
                  onClick={() => act.planToggle(p.id)}
                  disabled={st >= 2}
                >
                  {s.PL[p.id] ? "Selected" : "Select"}
                </button>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
