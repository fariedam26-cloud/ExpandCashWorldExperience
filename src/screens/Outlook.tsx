import { useMemo } from "react"
import { MONTHS } from "../model/data"
import { FUNDING, type OutlookPlan, fmt, outlook, sh } from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { H4, Icon, KV, Kpi, Note, Pill, useSize } from "../ui/kit"

const SCEN = [
  { k: "cons", n: "Conservative", f: 0.35, c: "#ff9a3c" },
  { k: "base", n: "Base", f: 1, c: "#22d3ee" },
  { k: "amb", n: "Ambitious", f: 1.7, c: "#38f0a8" },
] as const
const mLabel = (m: number) =>
  MONTHS[m % 12] + " '" + (26 + Math.floor((m + 9) / 12))

export function Outlook() {
  const s = useApp(),
    D = derive(s),
    { c } = D,
    p = s.plan
  const runs = useMemo(
    () => SCEN.map((x) => ({ ...x, pts: outlook(c, p, x.f) })),
    [c, p],
  )
  const base = runs[1].pts,
    low = base.reduce((a, q) => (q.v < a.v ? q : a), base[0])
  const need = Math.max(
    0,
    ...runs.map((r) => Math.max(0, ...r.pts.map((q) => D.buf - q.v))),
  )
  const alt = (Object.keys(FUNDING) as OutlookPlan["funding"][]).map((f) => {
    const q = outlook(c, { ...p, funding: f }, 1)
    return { f, min: Math.min(...q.map((x) => x.v)), end: q[q.length - 1].v }
  })
  return (
    <Workspace
      id="outlook"
      kpis={
        <>
          <Kpi
            icon="outlook"
            label={`Cash at month ${p.horizon} · base`}
            value={sh(base[base.length - 1].v)}
            sub={mLabel(p.horizon - 1)}
            tone="cyan"
          />
          <Kpi
            icon="low"
            label="Lowest point · base"
            value={sh(low.v)}
            sub={mLabel(low.m)}
            tone={low.v < D.buf ? "red" : "ok"}
          />
          <Kpi
            icon="flag"
            label="Funding need (worst case)"
            value={need ? sh(need) : "None"}
            sub="to stay above buffer"
            tone={need ? "orange" : "ok"}
          />
          <Kpi
            icon="sparkle"
            label="Growth assumption"
            value={Math.round(p.growth * 100) + "% / yr"}
            sub="Base scenario"
            tone="violet"
          />
          <Kpi
            icon="building"
            label="Expansion capex"
            value={
              p.expansionMonth != null ? sh(p.expansionCost * c.k) : "None"
            }
            sub={
              p.expansionMonth != null
                ? mLabel(p.expansionMonth)
                : "not planned"
            }
            tone="gold"
          />
          <Kpi
            icon="users"
            label="Planned hires"
            value={p.hires}
            sub={"from " + mLabel(p.hireMonth)}
            tone="blue"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="outlook" size={15} className="text-cyan" />
          Strategic planning timeline
        </span>
      }
      toolbar={
        <>
          <span className="flex items-center gap-3 text-[10.5px] font-bold text-mut">
            {SCEN.map((x) => (
              <span key={x.k} className="flex items-center gap-1.5">
                <span className="h-0.5 w-4" style={{ background: x.c }} />
                {x.n}
              </span>
            ))}
          </span>
          <div className="seg">
            <button
              className={p.horizon === 24 ? "on" : ""}
              onClick={() => act.setPlan({ horizon: 24 })}
            >
              24 months
            </button>
            <button
              className={p.horizon === 36 ? "on" : ""}
              onClick={() => act.setPlan({ horizon: 36 })}
            >
              36 months
            </button>
          </div>
        </>
      }
      rightTitle="Planning assumptions"
      right={<Assumptions alt={alt} />}
      bottomTitle="Yearly summary by revenue scenario"
      bottom={<YearTable runs={runs} />}
      centerClass="flex flex-col"
    >
      <div className="relative min-h-[220px] flex-1">
        <OutlookChart runs={runs} buf={D.buf} p={p} />
      </div>
      <Lanes p={p} k={c.k} />
    </Workspace>
  )
}

function OutlookChart({
  runs,
  buf,
  p,
}: {
  runs: { k: string, n: string, c: string, pts: { m: number, v: number }[] }[]
  buf: number
  p: OutlookPlan
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>()
  if (!w) return <div ref={ref} className="absolute inset-2" />
  const ml = 58,
    mr = 12,
    mt = 22,
    mb = 22,
    N = p.horizon
  const all = runs.flatMap((r) => r.pts.map((q) => q.v)),
    mx = Math.max(...all, buf * 1.4),
    mn = Math.min(0, ...all)
  const X = (m: number) => ml + (m / (N - 1)) * (w - ml - mr),
    Y = (v: number) =>
      mt + (h - mt - mb) - ((v - mn) / (mx - mn || 1)) * (h - mt - mb)
  const path = (pts: { m: number, v: number }[]) =>
    pts
      .map(
        (q, i) => (i ? "L" : "M") + X(q.m).toFixed(1) + "," + Y(q.v).toFixed(1),
      )
      .join("")
  const cons = runs[0].pts,
    amb = runs[2].pts
  const band =
    amb
      .slice(11)
      .map((q) => `${X(q.m)},${Y(q.v)}`)
      .join(" ") +
    " " +
    cons
      .slice(11)
      .reverse()
      .map((q) => `${X(q.m)},${Y(q.v)}`)
      .join(" ")
  const marks: { m: number, l: string, c: string }[] = []
  if (p.expansionMonth != null && p.expansionMonth < N)
    marks.push({ m: p.expansionMonth, l: "Expansion", c: "#f5b84b" })
  if (p.hireMonth < N)
    marks.push({ m: p.hireMonth, l: p.hires + " hires start", c: "#2f7bff" })
  if (p.funding !== "none")
    marks.push({
      m: Math.max(12, (p.expansionMonth ?? 18) - 1),
      l: FUNDING[p.funding].n,
      c: "#a78bfa",
    })
  return (
    <div ref={ref} className="absolute inset-2">
      <svg
        width={w}
        height={h}
        role="img"
        aria-label="Long-term cash under three revenue scenarios"
      >
        <rect
          x={ml}
          y={mt}
          width={X(11) - ml}
          height={h - mt - mb}
          fill="rgba(34,211,238,.04)"
        />
        <rect
          x={X(11)}
          y={mt}
          width={w - mr - X(11)}
          height={h - mt - mb}
          fill="url(#ol-hatch)"
          opacity=".45"
        />
        <defs>
          <pattern
            id="ol-hatch"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="#2c225e"
              strokeWidth="1.2"
            />
          </pattern>
        </defs>
        <text
          x={ml + 6}
          y={mt - 8}
          fontSize="9.5"
          fontWeight="800"
          fill="#22d3ee"
        >
          FORECAST · from Cash Ahead
        </text>
        <text
          x={X(11) + 6}
          y={mt - 8}
          fontSize="9.5"
          fontWeight="800"
          fill="#a78bfa"
        >
          HYPOTHETICAL PLANNING · never enters your Cash Path
        </text>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const v = mn + (mx - mn) * t
          return (
            <g key={t}>
              <line
                x1={ml}
                x2={w - mr}
                y1={Y(v)}
                y2={Y(v)}
                stroke="#17306b"
                strokeOpacity=".7"
              />
              <text
                x={ml - 8}
                y={Y(v) + 3}
                textAnchor="end"
                fontSize="10"
                fill="#5d7099"
              >
                {sh(v)}
              </text>
            </g>
          )
        })}
        {Array.from(
          { length: N },
          (_, m) =>
            m % 3 === 0 && (
              <text
                key={m}
                x={X(m)}
                y={h - 6}
                textAnchor="middle"
                fontSize="9.5"
                fill={m < 12 ? "#8ea3cb" : "#7a6fb5"}
              >
                {mLabel(m)}
              </text>
            ),
        )}
        <polygon points={band} fill="#22d3ee" opacity=".08" />
        <line
          x1={ml}
          x2={w - mr}
          y1={Y(buf)}
          y2={Y(buf)}
          stroke="#f5b02e"
          strokeDasharray="5 4"
          strokeWidth="1.5"
        />
        {mn < 0 && (
          <line
            x1={ml}
            x2={w - mr}
            y1={Y(0)}
            y2={Y(0)}
            stroke="#ff5a5f"
            strokeOpacity=".6"
          />
        )}
        {runs.map((r) => (
          <path
            key={r.k}
            d={path(r.pts.slice(11))}
            fill="none"
            stroke={r.c}
            strokeWidth={r.k === "base" ? 2.5 : 1.6}
            strokeDasharray={r.k === "base" ? undefined : "5 4"}
          />
        ))}
        <path
          d={path(runs[1].pts.slice(0, 12))}
          fill="none"
          stroke="#2f7bff"
          strokeWidth="2.5"
        />
        {marks.map((mk, i) => (
          <g key={mk.l}>
            <line
              x1={X(mk.m)}
              x2={X(mk.m)}
              y1={mt}
              y2={h - mb}
              stroke={mk.c}
              strokeDasharray="3 3"
            />
            <rect
              x={X(mk.m) - 50}
              y={mt + 4 + i * 20}
              width="100"
              height="16"
              rx="4"
              fill="#0a1836"
              stroke={mk.c}
              strokeOpacity=".6"
            />
            <text
              x={X(mk.m)}
              y={mt + 15.5 + i * 20}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="800"
              fill={mk.c}
            >
              {mk.l}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function Lanes({ p, k }: { p: OutlookPlan, k: number }) {
  const N = p.horizon
  const lane = (l: string, items: { m: number, t: string, c: string }[]) => (
    <div className="grid grid-cols-[96px_1fr] items-center gap-2">
      <span className="text-[10.5px] font-bold text-mut">{l}</span>
      <div className="relative h-5 rounded bg-tile/60">
        <span
          className="absolute inset-y-0 left-0 border-r border-dashed border-line-2"
          style={{ width: (12 / N) * 100 + "%" }}
        />
        {items
          .filter((x) => x.m < N)
          .map((x) => (
            <span
              key={x.t}
              className="absolute top-0.5 whitespace-nowrap rounded px-1.5 text-[9.5px] font-bold leading-4 text-[#06122b]"
              style={{ left: `calc(${(x.m / N) * 100}% )`, background: x.c }}
            >
              {x.t}
            </span>
          ))}
      </div>
    </div>
  )
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-t border-line px-3 py-2">
      {lane("Growth", [
        {
          m: 12,
          t: "+" + Math.round(p.growth * 100) + "% / yr compounding",
          c: "#38f0a8",
        },
      ])}
      {lane("Staffing", [
        {
          m: p.hireMonth,
          t: p.hires + " hires · " + sh(p.hires * 18000 * k) + "/mo",
          c: "#5d95ff",
        },
      ])}
      {lane(
        "Capex",
        p.expansionMonth != null
          ? [
              {
                m: p.expansionMonth,
                t: "Expansion " + sh(p.expansionCost * k),
                c: "#f5b84b",
              },
            ]
          : [],
      )}
      {lane(
        "Funding",
        p.funding !== "none"
          ? [
              {
                m: Math.max(12, (p.expansionMonth ?? 18) - 1),
                t: FUNDING[p.funding].n,
                c: "#a78bfa",
              },
            ]
          : [],
      )}
    </div>
  )
}

export const Slider = ({
  l,
  v,
  min,
  max,
  step,
  fmtv,
  on,
}: {
  l: string
  v: number
  min: number
  max: number
  step: number
  fmtv: (v: number) => string
  on: (v: number) => void
}) => (
  <label className="block py-1.5">
    <span className="flex justify-between text-[11.5px]">
      <span className="text-mut">{l}</span>
      <b className="num text-cyan">{fmtv(v)}</b>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={v}
      onChange={(e) => on(+e.target.value)}
      className="w-full"
    />
  </label>
)

function Assumptions({
  alt,
}: {
  alt: { f: OutlookPlan["funding"], min: number, end: number }[]
}) {
  const s = useApp(),
    p = s.plan,
    { c } = derive(s)
  return (
    <>
      <div className="mb-2 rounded-lg border border-dashed border-violet/50 bg-[#1b1540]/60 p-2 text-[11px] text-[#d9d0ff]">
        <b className="text-violet">Hypothetical planning.</b> These levers
        explore strategy. They never change your forecast, Cash Path, or
        recorded facts.
      </div>
      <H4>Growth</H4>
      <Slider
        l="Annual revenue growth (base)"
        v={Math.round(p.growth * 100)}
        min={-10}
        max={40}
        step={1}
        fmtv={(v) => v + "%"}
        on={(v) => act.setPlan({ growth: v / 100 })}
      />
      <H4>Staffing</H4>
      <Slider
        l="New hires"
        v={p.hires}
        min={0}
        max={8}
        step={1}
        fmtv={(v) => v + " × 18K/mo"}
        on={(v) => act.setPlan({ hires: v })}
      />
      <Slider
        l="Hiring starts"
        v={p.hireMonth}
        min={12}
        max={p.horizon - 1}
        step={1}
        fmtv={mLabel}
        on={(v) => act.setPlan({ hireMonth: v })}
      />
      <H4
        right={
          <label className="flex items-center gap-1 text-[11px] text-mut">
            <input
              type="checkbox"
              checked={p.expansionMonth != null}
              onChange={(e) =>
                act.setPlan({ expansionMonth: e.target.checked ? 18 : null })
              }
            />
            Planned
          </label>
        }
      >
        Expansion · capital expenditure
      </H4>
      {p.expansionMonth != null && (
        <>
          <Slider
            l="Expansion month"
            v={p.expansionMonth}
            min={12}
            max={p.horizon - 1}
            step={1}
            fmtv={mLabel}
            on={(v) => act.setPlan({ expansionMonth: v })}
          />
          <Slider
            l="Capex"
            v={p.expansionCost}
            min={50000}
            max={500000}
            step={10000}
            fmtv={(v) => sh(v * c.k)}
            on={(v) => act.setPlan({ expansionCost: v })}
          />
        </>
      )}
      <H4>Funding alternatives</H4>
      {alt.map((a) => (
        <button
          key={a.f}
          onClick={() => act.setPlan({ funding: a.f })}
          className={`mb-1 flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11.5px] ${
            p.funding === a.f
              ? "border-cyan bg-[#0c3f52]/40"
              : "border-line hover:border-line-2"
          }`}
        >
          <span
            className={`size-3 rounded-full border-2 ${
              p.funding === a.f ? "border-cyan bg-cyan" : "border-mut"
            }`}
          />
          <span className="flex-1">
            <b>{FUNDING[a.f].n}</b>
            <span className="block text-[10.5px] text-mut">
              {a.f === "facility"
                ? "1.8% / month on drawn balance"
                : a.f === "equity"
                  ? "No repayment · ownership dilution"
                  : "Self-funded growth"}
            </span>
          </span>
          <span className="num text-right text-[10.5px]">
            <span className="block">
              low{" "}
              <b className={a.min < derive(s).buf ? "text-red" : "text-ok"}>
                {sh(a.min)}
              </b>
            </span>
            <span className="text-mut">end {sh(a.end)}</span>
          </span>
        </button>
      ))}
      <H4>Compared with the forecast</H4>
      <KV k="Forecast months" v="1–12 (Cash Ahead)" />
      <KV k="Planning months" v={"13–" + p.horizon} />
      <Note className="mt-1.5">
        Daily cash decisions belong in Cash Now. Use this view to decide whether
        growth, hiring or expansion needs funding, and when.
      </Note>
      <Pill tone="violet" className="mt-2">
        Never counted as actual results
      </Pill>
    </>
  )
}

function YearTable({
  runs,
}: {
  runs: {
    k: string
    n: string
    c: string
    pts: { m: number, v: number, inflow: number, outflow: number }[]
  }[]
}) {
  const years = Math.ceil(runs[0].pts.length / 12)
  return (
    <table className="w-full text-[11.5px]">
      <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
        <tr>
          <th className="px-3 py-1.5">Scenario</th>
          {Array.from({ length: years }, (_, y) => (
            <th key={y} className="px-3">
              Year {y + 1} {y === 0 ? "· forecast" : "· plan"}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {runs.map((r) => (
          <tr key={r.k} className="border-t border-line/60">
            <td className="px-3 py-1.5 font-bold">
              <span
                className="mr-1.5 inline-block size-2 rounded-full"
                style={{ background: r.c }}
              />
              {r.n}
            </td>
            {Array.from({ length: years }, (_, y) => {
              const ys = r.pts.slice(y * 12, y * 12 + 12),
                inn = ys.reduce((a, q) => a + q.inflow, 0),
                out = ys.reduce((a, q) => a + q.outflow, 0)
              return (
                <td key={y} className="num px-3">
                  <b>{fmt(ys[ys.length - 1].v)}</b>{" "}
                  <span className="text-[10.5px] text-mut">
                    in {sh(inn)} · out {sh(out)}
                  </span>
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
