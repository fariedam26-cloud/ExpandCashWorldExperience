import { useMemo, useState } from "react"
import { MONTHS } from "../model/data"
import {
  A,
  amountOf,
  counts,
  fmt,
  live,
  months,
  sh,
  shiftOf,
  verification,
  type Month,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import {
  CertPill,
  Head,
  H4,
  Icon,
  KV,
  Kpi,
  Note,
  Pill,
  Tile,
  useSize,
} from "../ui/kit"

const RECUR = [
  { n: "Payroll", re: /payroll/i, color: "#ffc933" },
  { n: "Office rent", re: /rent/i, color: "#8b7dff" },
  { n: "Subscriptions", re: /subscription/i, color: "#22d3ee" },
  { n: "Suppliers", re: /supplier|packaging/i, color: "#ff5a4d" },
]

export function CashAhead() {
  const s = useApp(),
    D = derive(s),
    { c, sim } = D
  const ms = useMemo(() => months(c, sim), [c, sim])
  const sel =
    s.sel.ahead != null
      ? +s.sel.ahead
      : ms.reduce((a, m) => (m.end < ms[a].end ? m.i : a), 0)
  const lowest = ms.reduce((a, m) => (m.end < a.end ? m : a), ms[0]),
    weak = ms.filter((m) => m.end < D.buf)
  const peak = ms.reduce((a, m) => (m.end > a.end ? m : a), ms[0])
  const recurring = live(c)
    .filter((x) => /payroll|rent|subscription/i.test(x.n) && x.d <= 30)
    .reduce((a, x) => a + A(c, x), 0)
  return (
    <Workspace
      id="ahead"
      kpis={
        <>
          <Kpi
            icon="low"
            label="Lowest month-end"
            value={fmt(lowest.end)}
            sub={
              lowest.label +
              (lowest.source === "assumption"
                ? " · assumption"
                : " · from data")
            }
            tone={lowest.end < D.buf ? "red" : "cyan"}
            onClick={() => act.select("ahead", String(lowest.i))}
          />
          <Kpi
            icon="flag"
            label="Months below buffer"
            value={weak.length}
            sub={
              weak.length
                ? weak.map((m) => m.label).join(", ")
                : "None in 12 months"
            }
            tone={weak.length ? "orange" : "ok"}
          />
          <Kpi
            icon="outlook"
            label="12-month change"
            value={
              (ms[11].end - c.O0 * c.k >= 0 ? "+" : "") +
              sh(ms[11].end - c.O0 * c.k)
            }
            sub={"Ends " + MONTHS[11] + " at " + sh(ms[11].end)}
            tone="violet"
          />
          <Kpi
            icon="sparkle"
            label="Peak month-end"
            value={sh(peak.end)}
            sub={peak.label}
            tone="ok"
          />
          <Kpi
            icon="receipt"
            label="Recurring commitments"
            value={sh(recurring) + "/mo"}
            sub="Payroll · rent · subscriptions"
            tone="gold"
          />
          <Kpi
            icon="database"
            label="Basis"
            value="3 + 9"
            sub="months from data + assumptions"
            tone="blue"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="ahead" size={15} className="text-cyan" />
          Monthly cash flow · 12 months{" "}
          <span className="text-[11px] font-medium text-mut">
            · select a month for causes and assumptions
          </span>
        </span>
      }
      toolbar={
        <span className="flex items-center gap-3 text-[10.5px] font-bold text-mut">
          <Lg c="#22e0a0" l="Month-end (data)" />
          <Lg c="#22e0a0" l="Assumption" faded />
          <Lg c="#ff5a5f" l="Below buffer" />
          <Lg c="#f5b02e" l="Buffer" line />
        </span>
      }
      rightTitle="Selected month"
      right={<MonthPanel m={ms[sel]} />}
      bottomTitle="Commitments & seasonal pattern"
      bottom={<Commitments ms={ms} sel={sel} />}
      centerClass="flex flex-col"
    >
      <div className="relative min-h-[220px] flex-1">
        <MonthChart ms={ms} buf={D.buf} sel={sel} />
      </div>
      <SignificantEvents ms={ms} />
    </Workspace>
  )
}

const Lg = ({
  c,
  l,
  faded,
  line,
}: {
  c: string
  l: string
  faded?: boolean
  line?: boolean
}) => (
  <span className="flex items-center gap-1.5">
    {line ? (
      <span
        className="h-0 w-4 border-t-2 border-dashed"
        style={{ borderColor: c }}
      />
    ) : (
      <span
        className="size-2.5 rounded-sm"
        style={{ background: c, opacity: faded ? 0.45 : 1 }}
      />
    )}
    {l}
  </span>
)

function MonthChart({ ms, buf, sel }: { ms: Month[], buf: number, sel: number }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>()
  const [hov, setHov] = useState<number | null>(null)
  if (!w) return <div ref={ref} className="absolute inset-2" />
  const ml = 56,
    mr = 10,
    mt = 14,
    mb = 34,
    ch = h - mt - mb
  const vals = ms.flatMap((m) => [m.end, m.inflow, m.outflow]),
    mx = Math.max(...vals, buf * 1.3),
    mn = Math.min(0, ...ms.map((m) => m.end))
  const Y = (v: number) => mt + ch - ((v - mn) / (mx - mn || 1)) * ch,
    bw = (w - ml - mr) / 12
  const linePts = ms
    .map((m) => `${ml + m.i * bw + bw / 2},${Y(m.end)}`)
    .join(" ")
  return (
    <div ref={ref} className="absolute inset-2">
      <svg
        width={w}
        height={h}
        role="img"
        aria-label="Month-end cash, inflows and outflows over twelve months"
      >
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
        <rect
          x={ml + 3 * bw}
          y={mt}
          width={9 * bw}
          height={ch}
          fill="url(#ah-hatch)"
          opacity=".5"
        />
        <defs>
          <pattern
            id="ah-hatch"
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
              stroke="#17306b"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <text
          x={ml + 3 * bw + 6}
          y={mt + 11}
          fontSize="9.5"
          fontWeight="800"
          fill="#8ea3cb"
        >
          ASSUMPTIONS · recurring items repeat, seasonality on money in
        </text>
        <text
          x={ml + 6}
          y={mt + 11}
          fontSize="9.5"
          fontWeight="800"
          fill="#22d3ee"
        >
          FROM YOUR DATA
        </text>
        {ms.map((m) => {
          const x = ml + m.i * bw,
            on = sel === m.i,
            below = m.end < buf,
            f = m.source === "assumption" ? 0.5 : 1
          return (
            <g
              key={m.i}
              className="cursor-pointer"
              onClick={() => act.select("ahead", String(m.i))}
              onMouseEnter={() => setHov(m.i)}
              onMouseLeave={() => setHov(null)}
            >
              <rect
                x={x}
                y={mt}
                width={bw}
                height={ch + mb - 4}
                fill={
                  on
                    ? "rgba(34,211,238,.08)"
                    : hov === m.i
                      ? "rgba(47,123,255,.05)"
                      : "transparent"
                }
                stroke={on ? "#22d3ee" : "none"}
                strokeOpacity=".5"
              />
              <rect
                x={x + bw * 0.14}
                y={Math.min(Y(m.end), Y(0))}
                width={bw * 0.36}
                height={Math.abs(Y(m.end) - Y(0))}
                rx="3"
                fill={below ? "#ff5a5f" : "#22e0a0"}
                opacity={f}
              />
              <rect
                x={x + bw * 0.54}
                y={Y(m.inflow)}
                width={bw * 0.14}
                height={Y(0) - Y(m.inflow)}
                rx="2"
                fill="#2f7bff"
                opacity={0.75 * f}
              />
              <rect
                x={x + bw * 0.7}
                y={Y(m.outflow)}
                width={bw * 0.14}
                height={Y(0) - Y(m.outflow)}
                rx="2"
                fill="#ff8a45"
                opacity={0.75 * f}
              />
              {m.season !== 1 && (
                <text
                  x={x + bw / 2}
                  y={h - 20}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill={m.season < 1 ? "#ff9a3c" : "#38f0a8"}
                >
                  {m.season < 1 ? "▼" : "▲"} {Math.round((m.season - 1) * 100)}%
                </text>
              )}
              <text
                x={x + bw / 2}
                y={h - 6}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight={on ? 800 : 600}
                fill={on ? "#22d3ee" : "#8ea3cb"}
              >
                {m.label}
              </text>
            </g>
          )
        })}
        <polyline
          points={linePts}
          fill="none"
          stroke="#9cc0ff"
          strokeWidth="1.5"
          strokeDasharray="3 3"
          pointerEvents="none"
        />
        <line
          x1={ml}
          x2={w - mr}
          y1={Y(buf)}
          y2={Y(buf)}
          stroke="#f5b02e"
          strokeDasharray="5 4"
          strokeWidth="1.5"
          pointerEvents="none"
        />
      </svg>
      <div className="pointer-events-none absolute right-3 top-1 flex gap-3 text-[10px] font-bold text-mut">
        <Lg c="#2f7bff" l="Money in" />
        <Lg c="#ff8a45" l="Money out" />
      </div>
    </div>
  )
}

function SignificantEvents({ ms }: { ms: Month[] }) {
  const s = useApp(),
    { c } = derive(s)
  const rows: {
    m: string
    i: number
    t: string
    a: number
    kind: string
    tone: "ok" | "orange" | "violet" | "warn" | "cyan"
  }[] = []
  for (const m of ms.slice(0, 3))
    for (const x of m.events.filter(
      (q) => A(c, q) >= 25000 * c.k && !/payroll|rent|subscription/i.test(q.n),
    ))
      rows.push({
        m: m.label,
        i: m.i,
        t: x.n,
        a: (x.t === "in" ? 1 : -1) * A(c, x),
        kind:
          x.t === "in"
            ? "Revenue"
            : /equipment|lease/i.test(x.n)
              ? "Expansion"
              : "Cost",
        tone: x.t === "in" ? "ok" : "orange",
      })
  for (const m of ms.filter((q) => q.season < 0.9))
    rows.push({
      m: m.label,
      i: m.i,
      t: "Seasonal dip in money in",
      a: (-(1 - m.season) * ms[3].inflow) / ms[3].season,
      kind: "Seasonal",
      tone: "warn",
    })
  if (s.worldMode === "simulate" && s.scn.hireDay != null)
    rows.push({
      m: MONTHS[Math.floor(s.scn.hireDay / 30)],
      i: Math.floor(s.scn.hireDay / 30),
      t: "New hire starts (scenario)",
      a: -s.scn.hireCost * c.k,
      kind: "Hiring",
      tone: "violet",
    })
  rows.sort((a, b) => a.i - b.i)
  return (
    <div className="max-h-[150px] shrink-0 overflow-auto border-t border-line">
      <table className="w-full text-[11.5px]">
        <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
          <tr>
            {["Month", "Significant event", "Type", "Amount", "Basis"].map(
              (x) => (
                <th key={x} className="px-3 py-1.5">
                  {x}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, k) => (
            <tr
              key={k}
              className="cursor-pointer border-t border-line/60 row-hover"
              onClick={() => act.select("ahead", String(r.i))}
            >
              <td className="px-3 py-1.5 font-bold">{r.m}</td>
              <td className="px-3">{r.t}</td>
              <td className="px-3">
                <Pill tone={r.tone}>{r.kind}</Pill>
              </td>
              <td
                className={`num px-3 font-bold ${
                  r.a >= 0 ? "text-ok" : "text-orange"
                }`}
              >
                {r.a >= 0 ? "+" : "−"}
                {fmt(Math.abs(r.a))}
              </td>
              <td className="px-3 text-mut">
                {r.i < 3 && r.kind !== "Seasonal"
                  ? "From your data"
                  : "Assumption"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MonthPanel({ m }: { m: Month }) {
  const s = useApp(),
    D = derive(s),
    { c, sim } = D
  const data = m.source === "data",
    below = m.end < D.buf
  const uncounted = m.events.filter((x) => !counts(x, "safe")),
    stale = m.events.filter((x) => verification(x) === "Needs review")
  return (
    <>
      <Head
        icon="ahead"
        kicker={`MONTH ${m.i + 1} · ${data ? "FROM YOUR DATA" : "ASSUMPTION"}`}
        title={m.label + " month-end"}
        color={below ? "#ff9a3c" : data ? "#22d3ee" : "#8ea3cb"}
        right={
          <Pill tone={data ? "cyan" : "dashed"}>
            {data ? "Forecast" : "Assumption"}
          </Pill>
        }
      />
      <div className="grid grid-cols-2 gap-1.5">
        <Tile
          k="Month-end cash"
          v={fmt(m.end)}
          tone={below ? "red" : undefined}
          sub={below ? "Below buffer" : "Above buffer"}
        />
        <Tile
          k="Net this month"
          v={(m.inflow - m.outflow >= 0 ? "+" : "") + fmt(m.inflow - m.outflow)}
          tone={m.inflow >= m.outflow ? "ok" : "orange"}
        />
        <Tile k="Money in" v={fmt(m.inflow)} />
        <Tile k="Money out" v={fmt(m.outflow)} />
      </div>
      <H4>Causes</H4>
      {data ? (
        m.events.length ? (
          m.events
            .slice()
            .sort((a, b) => A(c, b) - A(c, a))
            .map((x) => (
              <button
                key={x.id}
                onClick={() => act.nav("evidence", x.id)}
                className="flex w-full items-center gap-2 border-b border-line/70 py-1.5 text-left text-[11.5px] row-hover"
              >
                <span className="min-w-0 flex-1 truncate">
                  {x.n}
                  <span className="block text-[10.5px] text-mut">
                    {x.r} · day {x.d + shiftOf(x, sim)}
                  </span>
                </span>
                <span
                  className={`num font-bold ${
                    x.t === "in" ? "text-ok" : "text-orange"
                  }`}
                >
                  {x.t === "in" ? "+" : "−"}
                  {sh(amountOf(c, x, sim))}
                </span>
                <CertPill c={x.c} />
              </button>
            ))
        ) : (
          <Note>Only daily sales.</Note>
        )
      ) : (
        <>
          <KV
            k="Money in run-rate × season"
            v={"× " + m.season.toFixed(2)}
            tone={m.season < 1 ? "orange" : m.season > 1 ? "ok" : undefined}
          />
          <KV k="Recurring outflows (avg. months 2–3)" v={fmt(m.outflow)} />
        </>
      )}
      <H4>Assumptions</H4>
      <Note>
        {data
          ? "Months 1–3 use your Cash Path data on the Safety Path: committed money in, every payment out, and estimated daily sales."
          : "Your committed money in and all money out from months 2–3 repeat each month. Money in follows a seasonal pattern; costs stay flat."}
      </Note>
      {s.worldMode === "simulate" && (
        <Note className="mt-1 text-orange">
          Includes scenario assumptions (simulation).
        </Note>
      )}
      <H4>Uncertainties</H4>
      {data ? (
        <>
          <KV
            k="Not counted (likely / uncertain)"
            v={
              uncounted.length
                ? sh(uncounted.reduce((a, x) => a + A(c, x), 0))
                : "None"
            }
            tone={uncounted.length ? "warn" : undefined}
          />
          <KV
            k="Records needing review"
            v={stale.length}
            tone={stale.length ? "warn" : undefined}
          />
        </>
      ) : (
        <Note>
          Further out means less certain. Use Cash Now for decisions this month;
          treat this month as structural guidance only.
        </Note>
      )}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {data && (
          <button className="btn" onClick={() => act.nav("now")}>
            Open in Cash Now
          </button>
        )}
        <button className="btn" onClick={() => act.nav("outlook")}>
          Strategic Outlook
        </button>
      </div>
    </>
  )
}

function Commitments({ ms, sel }: { ms: Month[], sel: number }) {
  const s = useApp(),
    { c } = derive(s)
  const L = live(c)
  return (
    <div className="min-w-[720px] px-3 py-2">
      <div className="grid grid-cols-[120px_repeat(12,1fr)] items-center gap-y-1 text-[10.5px]">
        <span />
        {ms.map((m) => (
          <span
            key={m.i}
            className={`text-center font-bold ${
              m.i === sel ? "text-cyan" : "text-mut"
            }`}
          >
            {m.label}
          </span>
        ))}
        {RECUR.map((r) => {
          const amt =
            L.filter(
              (x) => r.re.test(x.n) && x.t === "out" && x.d > 30 && x.d <= 90,
            ).reduce((a, x) => a + A(c, x), 0) / 2
          return [
            <span key={r.n} className="flex items-center gap-1.5 text-mut">
              <span
                className="size-2 rounded-sm"
                style={{ background: r.color }}
              />
              {r.n}
            </span>,
            ...ms.map((m) => {
              const v =
                m.source === "data"
                  ? m.events
                      .filter((x) => r.re.test(x.n) && x.t === "out")
                      .reduce((a, x) => a + A(c, x), 0)
                  : amt
              return (
                <span
                  key={r.n + m.i}
                  className="mx-0.5 h-4 rounded-sm text-center leading-4 text-[9.5px] font-bold text-[#06122b]"
                  style={{
                    background: v ? r.color : "transparent",
                    opacity: v ? (m.source === "data" ? 0.9 : 0.45) : 1,
                    border: v ? "none" : "1px dashed #17306b",
                  }}
                >
                  {v ? sh(v) : ""}
                </span>
              )
            }),
          ]
        })}
        <span className="text-mut">Seasonality</span>
        {ms.map((m) => (
          <span
            key={"s" + m.i}
            className={`text-center font-bold ${
              m.season < 1
                ? "text-orange"
                : m.season > 1
                  ? "text-ok"
                  : "text-dim"
            }`}
          >
            {m.season === 1
              ? "—"
              : (m.season > 1 ? "+" : "") +
                Math.round((m.season - 1) * 100) +
                "%"}
          </span>
        ))}
      </div>
    </div>
  )
}
