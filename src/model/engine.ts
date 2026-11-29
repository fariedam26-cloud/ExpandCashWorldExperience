import {
  type Assumptions,
  type DistrictId,
  type Item,
  H,
  NO_ASSUMPTIONS,
  PP,
  RC,
  SEASON,
  SOLVE_W,
  MONTHS,
  districtOf,
  isDiscretionary,
  isSupplier,
} from "./data"

// Everything here is deterministic and derived from the context: no randomness, no AI estimates.
export interface Ctx {
  items: Item[]
  fog: boolean
  k: number
  O0: number
  B0: number
  S0: number
  LR: number
  rv3: boolean
}
export type Mode = "safe" | "exp"
export type Add = { d: number, a: number }

export const live = (c: Ctx) => c.items.filter((x) => !(x.hid && c.fog))
export const A = (c: Ctx, x: Item) => x.a * c.k
export const OPEN = (c: Ctx) => c.O0 * c.k
export const BUF = (c: Ctx) => c.B0 * c.k
export const SALES = (c: Ctx) => c.S0 * c.k
export const counts = (x: Item, m: Mode) =>
  x.t === "out" || x.c === "committed" || (m === "exp" && x.c === "likely")

export const fmt = (n: number) => Math.round(n).toLocaleString("en-US")
export const sh = (v: number) => {
  const a = Math.abs(v),
    s = v < 0 ? "−" : ""
  return (
    s +
    (a >= 1e6
      ? (a / 1e6).toFixed(1) + "M"
      : a >= 1e3
        ? Math.round(a / 1e3) + "K"
        : String(Math.round(a)))
  )
}
export const dt = (d: number) =>
  new Date(2026, 9, 5 + d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  })
export const wkn = (d: number) => Math.floor(d / 7) + 1
export const phase = (d: number) =>
  wkn(d) <= 4 ? "Operational" : wkn(d) <= 8 ? "Early warning" : "Preparation"
export const certLabel = {
  committed: "Committed",
  likely: "Likely",
  uncertain: "Uncertain",
} as const

export const shiftOf = (x: Item, o: Partial<Assumptions>) =>
  (x.t === "in" ? (o.custDelay ?? 0) : 0) +
  (isSupplier(x) ? (o.supShift ?? 0) : 0) +
  (o.sh?.[x.id] ?? 0)
export const amountOf = (c: Ctx, x: Item, o: Partial<Assumptions>) =>
  A(c, x) *
  (x.t === "out" ? (o.costs ?? 1) : 1) *
  (isDiscretionary(x) ? 1 - (o.discretionary ?? 0) : 1)

export function cashX(
  c: Ctx,
  d: number,
  m: Mode,
  o: Partial<Assumptions> = {},
  add: Add[] = [],
) {
  let v = OPEN(c) + SALES(c) * (o.revenue ?? 1) * d
  for (const x of live(c)) {
    if (x.d + shiftOf(x, o) <= d && counts(x, m))
      v += x.t === "in" ? amountOf(c, x, o) : -amountOf(c, x, o)
  }
  for (const q of add) if (q.d <= d) v += q.a
  if (o.hireDay != null)
    for (let h = o.hireDay; h <= d; h += 30)
      v -= (o.hireCost ?? NO_ASSUMPTIONS.hireCost) * c.k
  if (o.fundingDay != null && d >= o.fundingDay)
    v += (o.fundingAmt ?? NO_ASSUMPTIONS.fundingAmt) * c.k
  return v
}
export const cash = (c: Ctx, d: number, m: Mode) => cashX(c, d, m)

export interface Stats {
  safe: number
  dip: number
  neg: number
  min: number
  minDay: number
}
export function statsX(
  c: Ctx,
  m: Mode,
  o: Partial<Assumptions> = {},
  add: Add[] = [],
): Stats {
  let mn = 1e12,
    minDay = 0,
    dip = -1,
    neg = -1
  for (let d = 0; d <= H; d++) {
    const v = cashX(c, d, m, o, add)
    if (v < mn) {
      mn = v
      minDay = d
    }
    if (dip < 0 && v < BUF(c)) dip = d
    if (neg < 0 && v < 0) neg = d
  }
  return { safe: Math.max(0, mn - BUF(c)), dip, neg, min: mn, minDay }
}
export const series = (
  c: Ctx,
  m: Mode,
  o: Partial<Assumptions> = {},
  add: Add[] = [],
) => Array.from({ length: H + 1 }, (_, d) => cashX(c, d, m, o, add))

export type Status = "SAFE" | "WATCH" | "ACTION NEEDED"
export const statusOf = (s: Stats): Status =>
  s.neg >= 0 ? "ACTION NEEDED" : s.dip >= 0 ? "WATCH" : "SAFE"
export const statusColor = (st: Status) =>
  st === "SAFE" ? "#34e0a1" : st === "WATCH" ? "#ffd84d" : "#ff5a4d"

export const isActive = (o: Partial<Assumptions>) =>
  !!(
    o.custDelay ||
    o.supShift ||
    (o.revenue ?? 1) !== 1 ||
    (o.costs ?? 1) !== 1 ||
    o.discretionary ||
    o.hireDay != null ||
    o.fundingDay != null ||
    Object.keys(o.sh ?? {}).length
  )

// ---- Recover + Protect plan (ported solver) ----
export const recOk = (c: Ctx, r: typeof RC[number]) => !r.rv || c.rv3
export const recValue = (c: Ctx, r: typeof RC[number]) => r.a * c.k * c.LR
export function planOverrides(c: Ctx, P: Record<string, boolean>) {
  const add = RC.filter((r) => P[r.id] && recOk(c, r)).map((r) => ({
    d: r.d,
    a: recValue(c, r),
  }))
  const shm = Object.assign(
    {},
    ...PP.filter((p) => P[p.id]).map((p) => p.x),
  ) as Record<string, number>
  return { add, o: { sh: shm } as Partial<Assumptions> }
}
export function solve(c: Ctx) {
  const ids = [
    ...RC.filter((r) => recOk(c, r)).map((r) => r.id),
    ...PP.map((p) => p.id),
  ]
  let best: {
    P: Record<string, boolean>
    ok: boolean
    score: number
    s: Stats
  } | null = null
  for (let m = 0; m < 1 << ids.length; m++) {
    const P: Record<string, boolean> = {}
    let w = 0
    ids.forEach((k, i) => {
      if ((m >> i) & 1) {
        P[k] = true
        w += SOLVE_W[k]
      }
    })
    const po = planOverrides(c, P),
      q = statsX(c, "safe", po.o, po.add),
      ok = q.min >= BUF(c),
      score = ok ? -w : q.min
    if (!best || (ok && !best.ok) || (ok === best.ok && score > best.score))
      best = { P, ok, score, s: q }
  }
  return best!
}

// ---- 12-month view (ported aheadHTML, with per-month inflow/outflow breakdown) ----
export interface Month {
  i: number
  label: string
  end: number
  inflow: number
  outflow: number
  source: "data" | "assumption"
  season: number
  events: Item[]
}
export function months(c: Ctx, o: Partial<Assumptions> = {}): Month[] {
  const L = live(c)
  const inc =
    L.filter(
      (x) => x.t === "in" && x.c === "committed" && x.d > 30 && x.d <= 90,
    ).reduce((a, x) => a + amountOf(c, x, o), 0) /
      2 +
    SALES(c) * (o.revenue ?? 1) * 30
  const out =
    L.filter((x) => x.t === "out" && x.d > 30 && x.d <= 90).reduce(
      (a, x) => a + amountOf(c, x, o),
      0,
    ) /
      2 +
    (o.hireDay != null ? (o.hireCost ?? 18000) * c.k : 0)
  const res: Month[] = []
  for (let m = 0; m < 12; m++) {
    if (m < 3) {
      const a = m * 30,
        b = (m + 1) * 30,
        end = cashX(c, b, "safe", o),
        start = cashX(c, a, "safe", o)
      const ev = L.filter(
        (x) => x.d + shiftOf(x, o) > a && x.d + shiftOf(x, o) <= b,
      )
      const inflow =
        ev
          .filter((x) => x.t === "in" && counts(x, "safe"))
          .reduce((s, x) => s + amountOf(c, x, o), 0) +
        SALES(c) * (o.revenue ?? 1) * 30
      res.push({
        i: m,
        label: MONTHS[m],
        end,
        inflow,
        outflow: Math.max(0, start + inflow - end),
        source: "data",
        season: SEASON[m],
        events: ev,
      })
    } else {
      const prev = res[m - 1].end,
        inflow = inc * SEASON[m]
      res.push({
        i: m,
        label: MONTHS[m],
        end: prev + inflow - out,
        inflow,
        outflow: out,
        source: "assumption",
        season: SEASON[m],
        events: [],
      })
    }
  }
  return res
}

// ---- 36-month strategic outlook: hypothetical planning, never part of the Cash Path ----
export interface OutlookPlan {
  growth: number
  expansionMonth: number | null
  expansionCost: number
  hires: number
  hireMonth: number
  funding: "none" | "facility" | "equity"
  horizon: 24 | 36
}
// Planning months are absolute (0 = Oct this year). Months 0–11 come from Cash Ahead, so plan levers start at 12.
export const DEFAULT_PLAN: OutlookPlan = {
  growth: 0.12,
  expansionMonth: 18,
  expansionCost: 180000,
  hires: 2,
  hireMonth: 15,
  funding: "none",
  horizon: 36,
}
export const FUNDING = {
  none: { n: "No funding", amt: 0, cost: 0 },
  facility: { n: "Credit facility 150K", amt: 150000, cost: 0.018 },
  equity: { n: "Equity raise 300K", amt: 300000, cost: 0 },
}
export function outlook(c: Ctx, p: OutlookPlan, factor: number) {
  const ms = months(c),
    base = ms[11],
    run = ms.slice(3).reduce((a, m) => a + m.inflow / m.season, 0) / 9,
    outRun = base.outflow
  const pts: {
    m: number
    v: number
    inflow: number
    outflow: number
    forecast: boolean
  }[] = ms.map((m) => ({
    m: m.i,
    v: m.end,
    inflow: m.inflow,
    outflow: m.outflow,
    forecast: true,
  }))
  let v = base.end,
    debt = 0
  for (let m = 12; m < p.horizon; m++) {
    const g = Math.pow(1 + p.growth * factor, (m - 11) / 12)
    const inflow = run * SEASON[m % 12] * g
    let outflow = outRun * (1 + 0.04 * ((m - 11) / 12))
    if (m >= p.hireMonth) outflow += p.hires * 18000 * c.k
    if (p.expansionMonth != null && m === p.expansionMonth)
      outflow += p.expansionCost * c.k
    if (
      p.funding !== "none" &&
      m === Math.max(12, (p.expansionMonth ?? 18) - 1)
    ) {
      v += FUNDING[p.funding].amt * c.k
      if (p.funding === "facility") debt = FUNDING.facility.amt * c.k
    }
    outflow += debt * FUNDING.facility.cost
    v += inflow - outflow
    pts.push({ m, v, inflow, outflow, forecast: false })
  }
  return pts
}

// ---- Evidence model ----
export const SOURCE_TYPE: Record<string, string> = {
  "Source-linked": "Bank / accounting record",
  "Document-supported": "Document",
  "Owner-confirmed": "Owner statement",
  Imported: "Import",
  Derived: "Derived calculation",
  Assumption: "Assumption",
}
export function verification(x: Item) {
  if (x.ev === "Assumption" || x.c === "uncertain") return "Unverified" as const
  if (x.fr && x.fr !== "Current") return "Needs review" as const
  if (x.ev === "Source-linked" || x.ev === "Document-supported")
    return "Verified" as const
  return "Self-reported" as const
}
export const countsIn = (x: Item) =>
  x.t === "out" || x.c === "committed"
    ? "Safety + Expected"
    : x.c === "likely"
      ? "Expected only"
      : "Neither"

// ---- Data Health findings, ranked by impact on the projected low ----
export interface Finding {
  id: string
  kind: "missing" | "unconfirmed" | "uncertain" | "stale" | "optional"
  title: string
  what: string
  why: string
  affects: string
  resolve: string
  fix: string
  fixLabel: string
  impact: number | null
  item?: string
  severity: "critical" | "high" | "medium" | "low"
}
export function findings(c: Ctx, csvDone: boolean): Finding[] {
  const base = statsX(c, "safe").min,
    out: Finding[] = []
  const withItem = (id: string, patch: Partial<Item>) =>
    statsX(
      {
        ...c,
        items: c.items.map((x) => (x.id === id ? { ...x, ...patch } : x)),
      },
      "safe",
    ).min
  if (c.fog)
    out.push({
      id: "f-tax",
      kind: "missing",
      title: "Taxes and loans not added",
      what: "No tax or loan repayment exists in your Cash Path.",
      why: "Until you add an amount and date your runway may look better than it is.",
      affects: "Projected low, first pressure date, safe to spend",
      resolve: "The amount and due date of your next tax payment",
      fix: "tax",
      fixLabel: "Add a tax payment",
      impact: null,
      severity: "critical",
    })
  const i2 = c.items.find((x) => x.id === "i2"),
    i3 = c.items.find((x) => x.id === "i3")
  if (i2 && i2.c === "likely")
    out.push({
      id: "f-i2",
      kind: "unconfirmed",
      title: `Customer A ${sh(A(c, i2))} payment is not confirmed`,
      what: "Counts only in Expected Path.",
      why: "Confirming moves it into the Safety Path that drives your decisions.",
      affects: "Safety Path from " + dt(i2.d),
      resolve: "Written payment commitment or remittance advice",
      fix: "i2",
      fixLabel: "Confirm it",
      impact: withItem("i2", { c: "committed" }) - base,
      item: "i2",
      severity: "high",
    })
  if (i3 && i3.c === "uncertain")
    out.push({
      id: "f-i3",
      kind: "uncertain",
      title: "Project Orion milestone is still a hope",
      what: "Not counted in either view.",
      why: "Confirm only if the customer has agreed. Otherwise it stays out.",
      affects: "Both paths from " + dt(i3.d),
      resolve: "Customer acceptance of the milestone",
      fix: "i3",
      fixLabel: "Confirm it",
      impact: withItem("i3", { c: "committed" }) - base,
      item: "i3",
      severity: "medium",
    })
  for (const x of c.items.filter(
    (q) => q.fr && q.fr !== "Current" && !(q.hid && c.fog),
  )) {
    const moved =
      withItem(x.id, {
        d: Math.min(H, x.t === "in" ? x.d + 14 : Math.max(0, x.d - 14)),
      }) - base
    out.push({
      id: "f-fr-" + x.id,
      kind: "stale",
      title: `${x.n} · ${x.fr}`,
      what: `Evidence: ${x.ev}. Last check is not current.`,
      why: `${
        x.t === "in" ? "Money in" : "Money out"
      } of ${fmt(A(c, x))} on ${dt(x.d)} can move your projected low if its timing is wrong.`,
      affects: "Projected low · week " + wkn(x.d),
      resolve:
        x.t === "in"
          ? "Fresh confirmation of the payment date"
          : "Current payable amount and date",
      fix: "fr:" + x.id,
      fixLabel: "Mark reviewed",
      impact: moved,
      item: x.id,
      severity: Math.abs(moved) > BUF(c) / 2 ? "high" : "medium",
    })
  }
  if (!csvDone)
    out.push({
      id: "f-csv",
      kind: "optional",
      title: "No spreadsheet imported yet",
      what: "Invoices outside Thirvive are invisible.",
      why: "Optional. Importing invoices fills the world faster.",
      affects: "Completeness only",
      resolve: "An invoice export (CSV)",
      fix: "csv",
      fixLabel: "Import sample CSV",
      impact: 0,
      severity: "low",
    })
  const rank = { critical: 0, high: 1, medium: 2, low: 3 }
  return out.sort(
    (a, b) =>
      rank[a.severity] - rank[b.severity] ||
      Math.abs(b.impact ?? 0) - Math.abs(a.impact ?? 0),
  )
}

export function districtStatus(
  c: Ctx,
  k: DistrictId,
  day: number,
  o: Partial<Assumptions> = {},
) {
  const L = live(c)
    .filter((x) => x.d >= day && x.d <= day + 45 && districtOf(x) === k)
    .sort((a, b) => a.d - b.d)
  const tot = L.reduce((a, x) => a + A(c, x), 0),
    bad = L.filter(
      (x) => x.c !== "committed" || (x.fr && x.fr !== "Current"),
    ).length,
    n = L[0]
  const low =
    k === "d:sup" || k === "d:ops"
      ? L.length
        ? Math.min(...L.map((x) => cashX(c, x.d, "safe", o)))
        : 1e12
      : n
        ? cashX(c, n.d, "safe", o)
        : 1e12
  const col =
    k === "d:cust"
      ? bad > 1
        ? "#ff9a3c"
        : bad
          ? "#ffd84d"
          : "#34e0a1"
      : low < 0
        ? "#ff5a4d"
        : low < BUF(c)
          ? "#ff9a3c"
          : low < BUF(c) * 1.5
            ? "#ffd84d"
            : "#34e0a1"
  if (k === "d:fin")
    return {
      v: "+EGP " + sh(50000 * c.k),
      s: "Hypothetical · not counted",
      c: "#35d2ff",
      items: L,
    }
  if (k === "d:rec") {
    const ok = RC.filter((r) => recOk(c, r))
    return {
      v: "+EGP " + sh(ok.reduce((a, r) => a + recValue(c, r), 0)),
      s: ok.length + " within reach · not counted",
      c: "#f5b84b",
      items: L,
    }
  }
  if (k === "d:tax" && !L.length)
    return {
      v: c.fog ? "Not added" : "None due",
      s: c.fog ? "Unexplored obligation" : "Next 45 days clear",
      c: c.fog ? "#ffd84d" : "#34e0a1",
      items: L,
    }
  return {
    v:
      DISTRICT_SIGN[k] +
      "EGP " +
      sh(k === "d:pay" || k === "d:tax" ? (n ? A(c, n) : 0) : tot),
    s:
      k === "d:cust"
        ? L.length + " active · " + bad + " at risk"
        : k === "d:sup" || k === "d:ops"
          ? L.length + " active · " + bad + " to review"
          : "Next: " + (n ? n.d - day + " days" : "—"),
    c: col,
    items: L,
  }
}
const DISTRICT_SIGN: Record<DistrictId, string> = {
  "d:cust": "+",
  "d:sup": "−",
  "d:pay": "−",
  "d:tax": "−",
  "d:fin": "+",
  "d:ops": "−",
  "d:rec": "+",
}

// FNV-1a hash used to fingerprint the data behind every audit run (ported)
export const hash = (t: string) => {
  let h = 2166136261
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16).padStart(8, "0")
}
