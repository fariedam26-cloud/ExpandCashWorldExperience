import { useSyncExternalStore } from "react"
import {
  type Assumptions,
  type Item,
  BASE,
  BIZ,
  H,
  NO_ASSUMPTIONS,
  PP,
  PRESETS,
  RC,
} from "./data"
import {
  type Ctx,
  type Mode,
  type OutlookPlan,
  A,
  DEFAULT_PLAN,
  dt,
  findings,
  fmt,
  hash,
  isActive,
  solve,
  statsX,
} from "./engine"
import { answer } from "./ask"

export type Page = "world" | "now" | "ahead" | "outlook" | "evidence" | "health" | "audit" | "scenarios" | "recovery" | "protection" | "actions" | "outcomes" | "connections" | "ai"
export type TaskState = "Draft" | "Approved" | "Running" | "Executed"
export interface Task {
  id: string
  src: string
  n: string
  e: string
  w: string
  s: TaskState
  add?: Item
  item?: string
  shift?: number
  planned: number
  owner: string
  prereq: string
  o?: 1
  res?: string
  actual?: number
  createdAt: number
  approvedAt?: number
  executedAt?: number
  outcomeAt?: number
  before?: number
  after?: number
}
export interface Run {
  id: number
  type: string
  note: string
  day: number
  its: Item[]
  fog: boolean
  min: number
  dip: number
  hash: string
  actor: string
  at: number
  affected: string[]
  prevMin: number | null
  prevDip: number | null
}
export interface ToolCall {
  id: number
  tool: string
  kind: "read" | "scenario" | "prepare" | "blocked"
  at: number
  summary: string
}
export interface SavedScenario {
  id: number
  n: string
  o: Assumptions
  min: number
  dip: number
  at: number
}
export type WorldMode = "live" | "simulate" | "replay"

export interface State {
  page: Page
  sel: Partial<Record<Page, string | null>>
  items: Item[]
  fog: boolean
  day: number
  mode: Mode
  bi: number
  O0: number
  B0: number
  S0: number
  bizName0: string
  PL: Record<string, boolean>
  rv3: boolean
  msg3: string
  TK: Task[]
  RUNS: Run[]
  RPL: number | null
  LIVE: { items: Item[], fog: boolean, day: number } | null
  LR: number
  RS: number[]
  LOG: { n: string, b: number, a: number, d: number }[]
  dhs: "" | "csv"
  chg: string
  csvDone: boolean
  worldMode: WorldMode
  scn: Assumptions
  scnPreset: string
  scnHistory: SavedScenario[]
  AQ: { q: string, a: string, tool: string }[]
  tools: ToolCall[]
  plan: OutlookPlan
  playing: boolean
  snd: { l: number, v: number }
  msgS: string
}

const SK = "thirvive_app_v3",
  SK_OLD = "thirvive_proto_v2"

function initial(): State {
  return {
    page: "world",
    sel: { world: "vault" },
    items: BASE.map((x) => ({ ...x })),
    fog: true,
    day: 0,
    mode: "safe",
    bi: 0,
    O0: 240000,
    B0: 30000,
    S0: 1000,
    bizName0: BIZ[0].n,
    PL: {},
    rv3: false,
    msg3: "",
    TK: [],
    RUNS: [],
    RPL: null,
    LIVE: null,
    LR: 1,
    RS: [],
    LOG: [],
    dhs: "",
    chg: "",
    csvDone: false,
    worldMode: "live",
    scn: { ...NO_ASSUMPTIONS, sh: {} },
    scnPreset: "",
    scnHistory: [],
    AQ: [],
    tools: [],
    plan: { ...DEFAULT_PLAN },
    playing: false,
    snd: { l: 0, v: 0.3 },
    msgS: "",
  }
}

function load(): State {
  const s = initial()
  try {
    const d = JSON.parse(localStorage.getItem(SK) || "null")
    if (d && Array.isArray(d.items)) {
      Object.assign(s, d)
      s.TK = (s.TK || []).map((t) =>
        t.s === "Running" ? { ...t, s: "Approved" } : t,
      )
      s.RPL = null
      s.LIVE = null
      s.playing = false
      s.worldMode = "live"
      s.page = d.page || "world"
      s.sel = d.sel || { world: "vault" }
      return s
    }
    const o = JSON.parse(localStorage.getItem(SK_OLD) || "null")
    if (o && Array.isArray(o.items)) {
      s.O0 = +o.O0 || s.O0
      s.B0 = +o.B0 || s.B0
      s.S0 = +o.S0 || s.S0
      s.bizName0 = o.nm || s.bizName0
      s.items = o.items
      s.fog = !!o.fog
    }
  } catch {
    /* ignore corrupt storage */
  }
  return s
}

let S: State = load()
const subs = new Set<() => void>()
let saveT: number | undefined
function persist() {
  if (S.RPL != null) return
  clearTimeout(saveT)
  saveT = window.setTimeout(() => {
    try {
      const { LIVE, RPL, playing, worldMode, ...rest } = S
      void LIVE
      void RPL
      void playing
      void worldMode
      localStorage.setItem(SK, JSON.stringify(rest))
    } catch {
      /* storage full or blocked */
    }
  }, 250)
}
function set(fn: (n: State) => void) {
  const n = { ...S }
  fn(n)
  S = n
  persist()
  subs.forEach((f) => f())
}
export const getState = () => S
export function useApp() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => S,
  )
}

export const bizName = (s: State, i = s.bi) => (i === 0 ? s.bizName0 : BIZ[i].n)
export const ctxOf = (s: State): Ctx => ({
  items: s.items,
  fog: s.fog,
  k: BIZ[s.bi].k,
  O0: s.O0,
  B0: s.B0,
  S0: s.S0,
  LR: s.LR,
  rv3: s.rv3,
})
export const simOf = (s: State): Partial<Assumptions> =>
  s.worldMode === "simulate" ? s.scn : {}

// ---- sound (ported, silent by default) ----
let AC: AudioContext | null = null
export function snd(k: string) {
  const l = S.snd.l
  if (!l || (k === "tick" && l < 2)) return
  try {
    AC = AC || new AudioContext()
    const N: Record<string, [number, number][]> = {
      tick: [[880, 0.04]],
      start: [
        [392, 0.1],
        [523, 0.12],
      ],
      done: [
        [523, 0.1],
        [659, 0.1],
        [784, 0.18],
      ],
      save: [
        [587, 0.12],
        [740, 0.18],
      ],
      approve: [
        [523, 0.1],
        [784, 0.2],
      ],
      ok: [
        [659, 0.1],
        [880, 0.22],
      ],
      err: [[220, 0.2]],
    }
    let t = AC.currentTime
    for (const [f, d] of N[k] || []) {
      const o = AC.createOscillator(),
        g = AC.createGain()
      o.type = "sine"
      o.frequency.value = f
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(S.snd.v * 0.4, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d)
      o.connect(g)
      g.connect(AC.destination)
      o.start(t)
      o.stop(t + d + 0.02)
      t += d * 0.8
    }
  } catch {
    /* audio unavailable */
  }
}

// ---- runs (audit) ----
function mkRun(
  n: State,
  type: string,
  note: string,
  affected: string[] = [],
  actor = "Asmaa Dawood",
) {
  if (n.RPL != null) return
  const its: Item[] = JSON.parse(JSON.stringify(n.items)),
    st = statsX(ctxOf(n), "safe"),
    prev = n.RUNS[n.RUNS.length - 1]
  n.RUNS = [
    ...n.RUNS,
    {
      id: 104 + n.RUNS.length,
      type,
      note,
      day: n.day,
      its,
      fog: n.fog,
      min: st.min,
      dip: st.dip,
      hash: hash(JSON.stringify(its) + type + n.RUNS.length),
      actor,
      at: Date.now(),
      affected,
      prevMin: prev ? prev.min : null,
      prevDip: prev ? prev.dip : null,
    },
  ]
}
export const verifyRun = (r: Run) =>
  hash(JSON.stringify(r.its) + r.type + (r.id - 104)) === r.hash
if (!S.RUNS.length)
  set((n) => mkRun(n, "Baseline", "Opening state", [], "Thirvive engine"))

function logTool(
  n: State,
  tool: string,
  kind: ToolCall["kind"],
  summary: string,
) {
  n.tools = [
    ...n.tools,
    { id: n.tools.length + 1, tool, kind, at: Date.now(), summary },
  ]
}

// ---- actions ----
let timer: number | undefined
export const act = {
  nav(page: Page, sel?: string | null) {
    set((n) => {
      n.page = page
      if (sel !== undefined) n.sel = { ...n.sel, [page]: sel }
    })
  },
  select(page: Page, id: string | null) {
    snd("tick")
    set((n) => {
      n.sel = { ...n.sel, [page]: id }
    })
  },
  setMode(m: Mode) {
    set((n) => {
      n.mode = m
    })
  },
  setDay(d: number) {
    set((n) => {
      n.day = Math.max(0, Math.min(H, Math.round(d)))
    })
  },
  setBiz(i: number) {
    set((n) => {
      n.bi = i
      n.day = 0
    })
  },
  togglePlay() {
    if (timer) {
      clearInterval(timer)
      timer = undefined
      set((n) => {
        n.playing = false
      })
      return
    }
    set((n) => {
      if (n.day >= H) n.day = 0
      n.playing = true
    })
    timer = window.setInterval(() => {
      if (S.day >= H) {
        clearInterval(timer)
        timer = undefined
        set((n) => {
          n.playing = false
        })
        return
      }
      set((n) => {
        n.day = Math.min(H, n.day + 1)
      })
    }, 260)
  },
  setWorldMode(m: WorldMode) {
    if (m === "replay") {
      const last = S.RUNS[S.RUNS.length - 1]
      if (S.RPL == null && last) act.replay(last.id)
      return
    }
    if (S.RPL != null) act.returnLive()
    set((n) => {
      n.worldMode = m
    })
  },
  // Data Health fixes (ported). Each one records a change summary and an audit run.
  fix(k: string) {
    if (k === "csv")
      return set((n) => {
        n.dhs = "csv"
      })
    if (k === "csvx")
      return set((n) => {
        n.dhs = ""
      })
    set((n) => {
      const c0 = ctxOf(n),
        b = statsX(c0, "safe"),
        before = findCount(n)
      if (k.startsWith("fr:"))
        n.items = n.items.map((x) =>
          x.id === k.slice(3) ? { ...x, fr: "Current" } : x,
        )
      else if (k === "tax") n.fog = false
      else if (k === "i2" || k === "i3")
        n.items = n.items.map((x) =>
          x.id === k ? { ...x, c: "committed" } : x,
        )
      else if (k === "csvgo") {
        n.items = [
          ...n.items,
          {
            id: "c12",
            t: "in",
            n: "Bakery wholesale invoice",
            r: "CSV-12",
            a: 14000,
            d: 16,
            c: "likely",
            ev: "Imported",
            fr: "Current",
          },
          {
            id: "c14",
            t: "out",
            n: "Packaging supplier",
            r: "CSV-14",
            a: 6000,
            d: 18,
            c: "committed",
            ev: "Imported",
            fr: "Current",
          },
        ]
        n.dhs = ""
        n.csvDone = true
      }
      const a = statsX(ctxOf(n), "safe")
      n.chg = `First pressure ${
        a.dip >= 0 ? dt(a.dip) : "none"
      } · Safe to spend ${fmt(b.safe)} to ${fmt(a.safe)} · open findings ${before} to ${findCount(n)}${
        a.safe < b.safe ? " · more complete data made the outlook tighter" : ""
      }`
      const label: Record<string, string> = {
        tax: "Tax payment added",
        i2: "Customer A payment confirmed",
        i3: "Project Orion milestone confirmed",
        csvgo: "CSV import approved (2 records)",
      }
      mkRun(
        n,
        "Data change",
        label[k] ||
          "Evidence reviewed: " +
            (n.items.find((x) => x.id === k.slice(3))?.n ?? k),
        k.startsWith("fr:")
          ? [k.slice(3)]
          : k === "tax"
            ? ["o4"]
            : k === "csvgo"
              ? ["c12", "c14"]
              : [k],
      )
    })
    snd("done")
  },
  planToggle(k: string) {
    set((n) => {
      if (k === "rv3") {
        n.rv3 = true
        mkRun(n, "Data change", "Atlas milestone delivery confirmed", ["r3"])
      } else n.PL = { ...n.PL, [k]: !n.PL[k] }
      n.msg3 = ""
    })
  },
  optimize(byAI = false) {
    set((n) => {
      const b = solve(ctxOf(n))
      n.PL = b.P
      n.msg3 = b.ok
        ? "Lowest-friction combination that keeps cash above your buffer. Payroll, rent and tax untouched; supplier shift capped at 14 days."
        : "No combination reaches your buffer with the current options. This is the best available."
      if (byAI)
        logTool(
          n,
          "find_best_plan",
          "scenario",
          "Selected " + Object.keys(b.P).length + " options (preview only)",
        )
    })
    snd("start")
    setTimeout(() => snd("done"), 300)
  },
  handoff() {
    if (S.RPL != null || !Object.values(S.PL).some(Boolean)) return
    set((n) => {
      const k = BIZ[n.bi].k,
        TK = [...n.TK],
        now = Date.now()
      for (const r of RC)
        if (
          n.PL[r.id] &&
          (!r.rv || n.rv3) &&
          !TK.some((t) => t.id === "h" + r.id)
        )
          TK.push({
            id: "h" + r.id,
            src: r.id,
            n:
              (r.k === "Collect"
                ? "Chase "
                : r.k === "Bill"
                  ? "Send invoice to "
                  : "Request deposit from ") + r.n.split(" · ")[0],
            e:
              "Customer commits " +
              fmt(r.a * k) +
              " by " +
              dt(r.d) +
              " (likely)",
            add: {
              id: "x" + r.id,
              t: "in",
              n: r.n,
              r: "REC-" + r.id.toUpperCase(),
              a: r.a,
              d: r.d,
              c: "likely",
              ev: "Owner-confirmed",
              fr: "Current",
            },
            s: "Draft",
            w: "Approved message + invoice reference leave Thirvive",
            planned: r.a * k * n.LR,
            owner: "Asmaa Dawood",
            prereq: r.rv
              ? "Delivery confirmed by owner"
              : "Invoice reference on file",
            createdAt: now,
          })
      for (const p of PP)
        if (n.PL[p.id] && !TK.some((t) => t.id === "h" + p.id)) {
          const key = Object.keys(p.x)[0]
          TK.push({
            id: "h" + p.id,
            src: p.id,
            n: p.n,
            e: "Planned: moves " + p.x[key] + " days later",
            item: key,
            shift: p.x[key],
            s: "Draft",
            w: "Request to supplier / internal task",
            planned: p.v * k,
            owner: key === "o5" ? "Supplier B accounts team" : "Asmaa Dawood",
            prereq:
              key === "o5"
                ? "Supplier agreement to new date"
                : "None (discretionary)",
            createdAt: now,
          })
        }
      n.TK = TK
      n.msg3 =
        "Saved as Draft actions. Each one needs your approval before it can run."
      logTool(
        n,
        "prepare_actions",
        "prepare",
        Object.keys(n.PL).filter((q) => n.PL[q]).length +
          " drafts prepared · owner approval required",
      )
      mkRun(
        n,
        "Plan saved",
        Object.keys(n.PL).filter((q) => n.PL[q]).length + " options selected",
        Object.keys(n.PL).filter((q) => n.PL[q]),
      )
    })
    snd("save")
  },
  approve(id: string) {
    if (S.RPL != null) return
    set((n) => {
      n.TK = n.TK.map((t) =>
        t.id === id && t.s === "Draft"
          ? { ...t, s: "Approved", approvedAt: Date.now() }
          : t,
      )
      const t = n.TK.find((q) => q.id === id)
      if (t) mkRun(n, "Action approved", t.n, [t.src])
    })
    snd("approve")
  },
  execute(id: string) {
    if (S.RPL != null || S.TK.some((t) => t.s === "Running")) return
    const t0 = S.TK.find((t) => t.id === id)
    if (!t0 || t0.s !== "Approved") return
    set((n) => {
      n.TK = n.TK.map((t) => (t.id === id ? { ...t, s: "Running" } : t))
    })
    // execution re-checks the approved action, then applies its effect to the data
    setTimeout(() => {
      set((n) => {
        const t = n.TK.find((q) => q.id === id)
        if (!t || t.s !== "Running") return
        const b4 = statsX(ctxOf(n), "safe")
        if (t.add) n.items = [...n.items, { ...t.add }]
        else
          n.items = n.items.map((x) =>
            x.id === t.item
              ? { ...x, d: Math.max(0, Math.min(H, x.d + (t.shift || 0))) }
              : x,
          )
        const af = statsX(ctxOf(n), "safe")
        n.TK = n.TK.map((q) =>
          q.id === id
            ? {
                ...q,
                s: "Executed",
                executedAt: Date.now(),
                before: b4.min,
                after: af.min,
              }
            : q,
        )
        n.LOG = [...n.LOG, { n: t.n, b: b4.safe, a: af.safe, d: n.day }]
        mkRun(
          n,
          "Action executed",
          t.n,
          [t.src, t.add?.id ?? t.item ?? ""].filter(Boolean),
        )
      })
      snd("ok")
      const next = S.TK.find((t) => t.s === "Approved")
      if (queueAll && next) setTimeout(() => act.execute(next.id), 400)
      else queueAll = false
    }, 1800)
  },
  executeAll() {
    const t = S.TK.find((q) => q.s === "Approved")
    if (t) {
      queueAll = true
      act.execute(t.id)
    }
  },
  // Simulated real-world result (ported): recoveries land at 80%, timing shifts land at 2/3
  recordOutcome(id: string) {
    set((n) => {
      const t = n.TK.find((q) => q.id === id)
      if (!t || t.o || t.s !== "Executed") return
      const k = BIZ[n.bi].k
      let res = "",
        actual = 0,
        RS = n.RS,
        LR = n.LR
      if (t.add) {
        const it = n.items.find((i) => i.id === t.add!.id)!
        const p = it.a * k,
          ac = Math.round(it.a * 0.8)
        n.items = n.items.map((i) =>
          i.id === it.id
            ? { ...i, a: ac, c: "committed", ev: "Source-linked" }
            : i,
        )
        actual = ac * k
        res =
          "Planned " +
          fmt(p) +
          " · Actual " +
          fmt(actual) +
          " · Remaining " +
          fmt(p - actual)
        RS = [...RS, 0.8]
        LR = RS.reduce((a, b) => a + b, 0) / RS.length
      } else {
        const ad = Math.round((t.shift || 0) * 0.67)
        n.items = n.items.map((i) =>
          i.id === t.item ? { ...i, d: i.d - ((t.shift || 0) - ad) } : i,
        )
        actual = ad
        res =
          "Planned " + t.shift + " days later · Actual " + ad + " days later"
      }
      n.RS = RS
      n.LR = LR
      n.TK = n.TK.map((q) =>
        q.id === id ? { ...q, o: 1, res, actual, outcomeAt: Date.now() } : q,
      )
      mkRun(n, "Outcome recorded", t.n + " · " + res, [t.src])
    })
    snd("done")
  },
  replay(id: number) {
    set((n) => {
      const r = n.RUNS.find((q) => q.id === id)
      if (!r) return
      if (n.RPL == null) n.LIVE = { items: n.items, fog: n.fog, day: n.day }
      n.items = JSON.parse(JSON.stringify(r.its))
      n.fog = r.fog
      n.day = r.day
      n.RPL = id
      n.worldMode = "replay"
    })
  },
  returnLive() {
    set((n) => {
      if (n.RPL != null && n.LIVE) {
        n.items = n.LIVE.items
        n.fog = n.LIVE.fog
        n.day = n.LIVE.day
      }
      n.RPL = null
      n.LIVE = null
      n.worldMode = "live"
    })
  },
  // scenarios: private what-ifs over the same engine; never change the real data
  setScenario(p: Partial<Assumptions>) {
    set((n) => {
      n.scn = { ...n.scn, ...p }
      n.scnPreset = ""
    })
  },
  applyPreset(id: string) {
    const pr = PRESETS.find((x) => x.id === id)
    set((n) => {
      n.scn = { ...NO_ASSUMPTIONS, sh: {}, ...(pr?.o ?? {}) }
      n.scnPreset = id
    })
    snd("start")
    setTimeout(() => snd("done"), 300)
  },
  shiftItemInScenario(id: string, days: number) {
    set((n) => {
      const v = (n.scn.sh[id] || 0) + days
      const sh2 = { ...n.scn.sh }
      if (v) sh2[id] = v
      else delete sh2[id]
      n.scn = { ...n.scn, sh: sh2 }
      n.scnPreset = ""
    })
  },
  resetScenario() {
    set((n) => {
      n.scn = { ...NO_ASSUMPTIONS, sh: {} }
      n.scnPreset = ""
    })
  },
  saveScenario(name: string) {
    set((n) => {
      if (!isActive(n.scn)) return
      const st = statsX(ctxOf(n), n.mode, n.scn)
      n.scnHistory = [
        ...n.scnHistory,
        {
          id: n.scnHistory.length + 1,
          n: name,
          o: JSON.parse(JSON.stringify(n.scn)),
          min: st.min,
          dip: st.dip,
          at: Date.now(),
        },
      ]
      mkRun(
        n,
        "Scenario run",
        name + " · low " + fmt(st.min),
        Object.keys(n.scn.sh),
      )
    })
    snd("save")
  },
  loadScenario(id: number) {
    const h = S.scnHistory.find((x) => x.id === id)
    if (h)
      set((n) => {
        n.scn = JSON.parse(JSON.stringify(h.o))
        n.scnPreset = ""
      })
  },
  ask(q: string) {
    q = q.trim()
    if (!q) return
    set((n) => {
      const r = answer(n, q)
      n.AQ = [...n.AQ, { q, a: r.a, tool: r.tool }]
      logTool(n, r.tool, r.kind, q)
    })
  },
  saveSetup(v: {
    name: string
    O0: number | null
    B0: number | null
    S0: number | null
  }) {
    set((n) => {
      n.bizName0 = v.name.trim() || n.bizName0
      if (v.O0 !== null) n.O0 = v.O0
      if (v.B0 !== null && v.B0 >= 0) n.B0 = v.B0
      if (v.S0 !== null && v.S0 >= 0) n.S0 = v.S0
      n.bi = 0
      n.msgS = "Updated. The world now uses your numbers."
      mkRun(n, "Data change", "Owner essentials updated")
    })
  },
  addItem(v: { n: string, a: number, d: number, t: "in" | "out", c: Item["c"] }) {
    if (!v.n.trim() || !(v.a > 0) || !(v.d >= 0 && v.d <= H)) {
      snd("err")
      set((n) => {
        n.msgS = "Enter a name, an amount above 0, and 0 to 91 days from today."
      })
      return
    }
    set((n) => {
      const it: Item = {
        id: "u" + Date.now(),
        t: v.t,
        n: v.n.trim(),
        r: "USER-" + (n.items.length + 1),
        a: v.a,
        d: v.d,
        c: v.t === "out" ? "committed" : v.c,
        ev: "Owner-confirmed",
        fr: "Current",
      }
      n.items = [...n.items, it]
      n.bi = 0
      n.msgS = "Added."
      mkRun(n, "Data change", "Manual entry: " + it.n, [it.id])
    })
  },
  removeItem(id: string) {
    set((n) => {
      n.items = n.items.filter((x) => x.id !== id)
      mkRun(n, "Data change", "Manual entry removed", [id])
    })
  },
  setPlan(p: Partial<OutlookPlan>) {
    set((n) => {
      n.plan = { ...n.plan, ...p }
    })
  },
  setSound(l: number, v?: number) {
    set((n) => {
      n.snd = { l, v: v ?? n.snd.v }
    })
    snd("done")
  },
  resetAll() {
    if (timer) {
      clearInterval(timer)
      timer = undefined
    }
    const snd0 = S.snd
    S = { ...initial(), snd: snd0 }
    set((n) => mkRun(n, "Baseline", "Opening state", [], "Thirvive engine"))
  },
}
let queueAll = false

function findCount(n: State) {
  return findings(ctxOf(n), n.csvDone).filter((f) => f.kind !== "optional")
    .length
}
export const openFindings = (s: State) => findings(ctxOf(s), s.csvDone)
export const awaiting = (s: State) => s.TK.filter((t) => t.s === "Draft").length
export { A }
