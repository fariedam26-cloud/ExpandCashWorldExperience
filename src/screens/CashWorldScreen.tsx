import { useEffect, useMemo, useRef, useState } from "react"
import { CashWorld, type WorldView } from "../world/CashWorld"
import { DISTRICTS, type DistrictId, H, districtOf } from "../model/data"
import {
  A,
  BUF,
  SALES,
  amountOf,
  cashX,
  certLabel,
  counts,
  districtStatus,
  dt,
  fmt,
  live,
  phase,
  sh,
  shiftOf,
  statsX,
  statusColor,
  wkn,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, bizName, useApp } from "../model/store"
import {
  Bar,
  CertPill,
  Dot,
  Head,
  H4,
  Icon,
  KV,
  Kpi,
  Note,
  Pill,
  Stepper,
  Tabs,
  Tile,
  iconSvg,
} from "../ui/kit"

const DICON: Record<DistrictId, string> = {
  "d:cust": "users",
  "d:sup": "truck",
  "d:ops": "building",
  "d:pay": "wallet",
  "d:tax": "landmark",
  "d:fin": "coins",
  "d:rec": "anchor",
}

export function CashWorldScreen() {
  const s = useApp(),
    D = derive(s),
    { c, sim } = D
  const host = useRef<HTMLDivElement>(null)
  const world = useRef<CashWorld | null>(null)
  const dock = useRef<HTMLDivElement>(null)
  const kpiRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(true)
  const [tab, setTab] = useState<"in" | "out" | "act">("in")
  const sel = s.sel.world ?? "vault"

  useEffect(() => {
    if (!host.current) return
    const w = new CashWorld(host.current, (id) => act.select("world", id))
    world.current = w
    return () => {
      w.dispose()
      world.current = null
    }
  }, [])

  // keep the map's visual centre in the unobstructed area as panels open and close
  useEffect(() => {
    const upd = () => {
      const lg = innerWidth >= 1024
      world.current?.setInsets({
        right: lg && open ? 372 : lg ? 56 : 0,
        bottom: lg ? (dock.current?.offsetHeight ?? 0) + 16 : 0,
        top: lg ? (kpiRef.current?.offsetHeight ?? 0) + 12 : 0,
      })
    }
    upd()
    const ro = new ResizeObserver(upd)
    if (dock.current) ro.observe(dock.current)
    if (kpiRef.current) ro.observe(kpiRef.current)
    addEventListener("resize", upd)
    return () => {
      ro.disconnect()
      removeEventListener("resize", upd)
    }
  }, [open])

  const view: WorldView = useMemo(() => {
    const L = live(c).filter((x) => x.d + shiftOf(x, sim) >= s.day)
    const cashNow = D.now,
      low = cashNow < BUF(c),
      st = D.status
    const districts = {} as WorldView["districts"]
    for (const k of Object.keys(DISTRICTS) as DistrictId[]) {
      const d = districtStatus(c, k, s.day, sim)
      districts[k] = {
        ...d,
        warn: d.c === "#ff5a4d" || d.c === "#ff9a3c",
        name: DISTRICTS[k].n,
        icon: iconSvg(DICON[k]),
      }
    }
    const running = s.TK.find((t) => t.s === "Running")
    const runD = running
      ? running.add
        ? "d:rec"
        : districtOf(s.items.find((i) => i.id === running.item) ?? s.items[0])
      : null
    const pressure =
      st === "SAFE"
        ? []
        : [
            ...new Set(
              live(c)
                .filter(
                  (x) => x.t === "out" && x.d >= s.day && x.d <= s.day + 10,
                )
                .map(districtOf),
            ),
          ] as DistrictId[]
    return {
      sel,
      items: L.map((x) => ({
        id: x.id,
        t: x.t,
        c: x.c,
        district: districtOf(x),
        u: 1 - Math.min(1, Math.max(0, x.d + shiftOf(x, sim) - s.day) / 56),
        soon: x.d + shiftOf(x, sim) - s.day <= 14,
        amount: (x.t === "in" ? "+" : "−") + sh(amountOf(c, x, sim)),
        ref: x.r,
      })),
      districts,
      core: {
        name: bizName(s),
        cash: fmt(cashNow),
        status: st + (c.fog ? " · LIMITED DATA" : ""),
        color: low ? "#ff5a4d" : statusColor(st),
        low,
        buffer: 3,
        spend: Math.min(
          10,
          Math.max(0, Math.round((cashNow - BUF(c)) / Math.max(1, BUF(c) / 3))),
        ),
      },
      fog: c.fog,
      sales: fmt(SALES(c) * (sim.revenue ?? 1)),
      pressure,
      running: runD,
      mode: s.worldMode,
      alert: st !== "SAFE",
    }
  }, [s, D, c, sim, sel])

  useEffect(() => {
    world.current?.update(view)
  }, [view])

  const st = D.st,
    fw = st.dip >= 0 ? "Week " + wkn(st.dip) : "None"
  const headline =
    s.RPL != null
      ? "Replaying what Thirvive believed then."
      : D.status === "SAFE"
        ? "On the Safety Path you stay above your buffer for 13 weeks."
        : "On the Safety Path you dip below your buffer on " +
          dt(D.safe.dip) +
          (D.safe.neg >= 0 ? " and cash runs out " + dt(D.safe.neg) : "") +
          "."
  const cta =
    D.status !== "SAFE"
      ? { l: "Review recovery plan", go: () => act.nav("recovery") }
      : c.fog
        ? { l: "Improve my data", go: () => act.nav("health") }
        : { l: "Try a what-if", go: () => act.nav("scenarios") }
  const stTone =
    D.status === "SAFE" ? "ok" : D.status === "WATCH" ? "warn" : "red"

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-y-auto lg:overflow-hidden">
      <div className="relative h-[62vh] shrink-0 lg:h-auto lg:flex-1">
        <div
          ref={host}
          className="absolute inset-0 overflow-hidden bg-[#060d22]"
        />

        {/* KPI strip */}
        <div
          ref={kpiRef}
          className="pointer-events-none absolute left-3 right-3 top-3 z-10 flex flex-wrap items-start gap-2 lg:right-[400px]"
        >
          <div className="pointer-events-auto grid min-w-0 flex-1 grid-cols-2 gap-2 lg:grid-cols-[repeat(auto-fit,minmax(172px,1fr))]">
            <Kpi
              icon="world"
              label={`Cash ${
                s.day ? "in Wk " + wkn(s.day) : "right now"
              } · EGP`}
              value={fmt(D.now)}
              sub={"+" + fmt(SALES(c) * (sim.revenue ?? 1)) + " / day sales"}
            />
            <Kpi
              icon="flag"
              label="First pressure"
              value={fw}
              delta={st.dip >= 0 ? dt(st.dip) : "13 weeks clear"}
              deltaTone={st.dip >= 0 ? "red" : "ok"}
              tone={st.dip >= 0 ? "orange" : "cyan"}
              onClick={() => act.nav("now")}
            />
            <Kpi
              icon="low"
              label={`Projected low · ${
                s.mode === "safe" ? "Safety" : "Expected"
              } Path`}
              value={fmt(st.min)}
              sub={dt(st.minDay)}
              tone={st.min < D.buf ? "red" : "cyan"}
              onClick={() => act.nav("now")}
            />
            <Kpi
              icon="coins"
              label="Money within reach"
              value={fmt(D.recTotal)}
              sub="Not counted until real"
              tone="gold"
              onClick={() => act.nav("recovery")}
            />
          </div>
          <div className="panel glass pointer-events-auto flex w-full items-center gap-3 px-3 py-1.5 2xl:w-[380px] 2xl:py-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 2xl:block">
              <Pill tone={stTone}>
                {D.status}
                {c.fog ? " · LIMITED DATA" : ""}
              </Pill>
              <div className="min-w-0 truncate text-[11.5px] leading-snug 2xl:mt-1 2xl:whitespace-normal">
                {headline}
              </div>
            </div>
            {s.RPL != null ? (
              <button className="btn btn-primary" onClick={act.returnLive}>
                Return to live
              </button>
            ) : (
              <button className="btn btn-primary" onClick={cta.go}>
                {cta.l}
              </button>
            )}
          </div>
        </div>

        {/* camera controls */}
        <div
          className={`panel glass absolute bottom-3 z-10 flex flex-col overflow-hidden transition-[right] lg:bottom-auto ${
            open ? "right-3 lg:right-[388px]" : "right-3 lg:right-[60px]"
          } lg:top-[132px] 2xl:top-[84px]`}
          role="toolbar"
          aria-label="Camera"
        >
          {([
            ["plus", "Zoom in", () => world.current?.zoomBy(1.25)],
            ["minus", "Zoom out", () => world.current?.zoomBy(0.8)],
            ["rotl", "Rotate left", () => world.current?.rotate(-1)],
            ["rotr", "Rotate right", () => world.current?.rotate(1)],
            ["focus", "Focus selection", () => world.current?.focus(sel)],
            ["home", "Reset view", () => world.current?.reset()],
          ] as [string, string, () => void][]).map(([i, l, f]) => (
            <button
              key={i}
              onClick={f}
              title={l}
              aria-label={l}
              className="grid size-8 place-items-center border-b border-line text-mut last:border-0 hover:bg-tile hover:text-ink"
            >
              <Icon name={i} size={15} />
            </button>
          ))}
        </div>

        {/* entity inspector */}
        {open ? (
          <aside
            className="panel glass absolute bottom-[208px] right-3 top-3 z-10 hidden w-[364px] flex-col overflow-hidden lg:flex"
            aria-label="Entity inspector"
          >
            <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-line px-3">
              <span className="label-xs">Inspector</span>
              <div className="flex gap-1">
                <button
                  onClick={() => world.current?.focus(sel)}
                  className="grid size-6 place-items-center rounded-md text-mut hover:bg-tile hover:text-ink"
                  aria-label="Focus camera on selection"
                  title="Focus camera"
                >
                  <Icon name="focus" size={14} />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  className="grid size-6 place-items-center rounded-md text-mut hover:bg-tile hover:text-ink"
                  aria-label="Collapse inspector"
                >
                  <Icon name="panel" size={14} />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <Inspector sel={sel} />
            </div>
          </aside>
        ) : (
          <button
            onClick={() => setOpen(true)}
            className="panel glass absolute right-3 top-3 z-10 hidden h-[160px] w-[38px] flex-col items-center gap-2 py-3 text-mut hover:text-ink lg:flex"
            aria-label="Open inspector"
          >
            <Icon name="panel" size={15} />
            <span className="label-xs [writing-mode:vertical-rl]">
              Inspector
            </span>
          </button>
        )}

        {/* bottom dock */}
        <div
          ref={dock}
          className="absolute bottom-3 left-3 right-3 z-10 hidden gap-2 lg:flex"
        >
          <Tracking />
          <ActivityList tab={tab} setTab={setTab} />
        </div>
        <Legend />
      </div>
      {/* tablet / narrow layout: panels flow under the map */}
      <div className="flex flex-col gap-2 p-2 lg:hidden">
        <div className="panel p-3">
          <Inspector sel={sel} />
        </div>
        <Tracking />
        <ActivityList tab={tab} setTab={setTab} />
      </div>
    </div>
  )
}

function Legend() {
  return (
    <div className="panel glass absolute bottom-[214px] left-3 z-10 hidden items-center gap-3 px-3 py-1.5 text-[10.5px] font-bold 2xl:flex">
      {[
        ["#34e0a1", "Healthy"],
        ["#ffd84d", "Watch"],
        ["#ff9a3c", "Pressure"],
        ["#ff5a4d", "Critical"],
      ].map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5">
          <Dot color={c} />
          {l}
        </span>
      ))}
      <span className="h-3 w-px bg-line" />
      <span className="flex items-center gap-1.5 text-mut">
        <span className="h-2 w-4 rounded-sm bg-[#22e0a0]" />
        Money in
      </span>
      <span className="flex items-center gap-1.5 text-mut">
        <span className="h-2 w-4 rounded-sm bg-[#ff8a45]" />
        Money out
      </span>
      <span className="flex items-center gap-1.5 text-mut">
        <span className="h-2 w-4 rounded-sm border border-dashed border-mut" />
        Uncertain
      </span>
    </div>
  )
}

function Tracking() {
  const s = useApp(),
    { c } = derive(s)
  const f =
    s.items.find((i) => i.id === s.sel.world) ??
    live(c)
      .filter((x) => x.d >= s.day)
      .sort((a, b) => a.d - b.d)[0]
  const inn = f?.t === "in",
    l = f ? f.d - s.day : 0,
    cur = l > 14 ? 0 : l > 7 ? 1 : l > 2 ? 2 : l > 0 ? 3 : 4
  const steps = (
    inn
      ? ["Invoice sent", "Agreed", "Due soon", "Arriving", "In the vault"]
      : ["Planned", "Scheduled", "Due soon", "Paying", "Paid"]
  ).map((x) => ({ l: x }))
  const ticks = useMemo(
    () => live(c).map((x) => ({ d: x.d, t: x.t, id: x.id })),
    [c],
  )
  return (
    <div className="panel glass flex min-w-0 flex-[1.25] flex-col gap-2 p-3">
      <div className="flex items-center gap-2">
        <Icon name="truck" size={15} className="text-cyan" />
        <b className="text-[13px]">Cash tracking</b>
        <span className="ml-auto truncate text-[11px] text-mut">
          {f ? f.r + " · " + f.n : "Nothing upcoming"}
        </span>
      </div>
      {f && (
        <div className="flex items-center gap-3">
          <Stepper steps={steps} cur={cur} compact />
          <button
            onClick={() => act.select("world", f.id)}
            className="hidden min-w-[170px] rounded-lg bg-tile px-2.5 py-1.5 text-left text-[11.5px] hover:bg-tile-2 xl:block"
          >
            <span className="flex items-center gap-1.5">
              <b>{f.r}</b>
              <CertPill c={f.c} />
            </span>
            <span className="block text-mut">
              {inn ? "To: Cash Core" : "From: Cash Core"}
            </span>
            <span className="num block">
              {fmt(A(c, f))} EGP · {l > 0 ? l + " days" : "now"}
            </span>
          </button>
        </div>
      )}
      <div className="flex items-center gap-2 border-t border-line pt-2">
        <button
          className="btn btn-primary !px-2.5"
          onClick={act.togglePlay}
          aria-label={s.playing ? "Pause timeline" : "Play timeline"}
        >
          <Icon name={s.playing ? "pause" : "play"} size={12} />
          {s.playing ? "Pause" : "Play"}
        </button>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-[6px] top-[-6px] h-1.5">
            {ticks.map((t) => (
              <span
                key={t.id}
                className="absolute h-1.5 w-[2px] rounded"
                style={{
                  left: (t.d / H) * 100 + "%",
                  background: t.t === "in" ? "#22e0a0" : "#ff8a45",
                  opacity: t.d < s.day ? 0.25 : 0.9,
                }}
              />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={H}
            value={s.day}
            onChange={(e) => act.setDay(+e.target.value)}
            aria-label="Days ahead"
            className="w-full"
          />
        </div>
        <span className="num min-w-[130px] text-[11.5px] font-bold">
          {s.day ? "Wk " + wkn(s.day) + " · " + phase(s.day) : "Now · " + dt(0)}
        </span>
        <button className="btn" onClick={() => act.setDay(0)} disabled={!s.day}>
          Today
        </button>
      </div>
    </div>
  )
}

function ActivityList({
  tab,
  setTab,
}: {
  tab: "in" | "out" | "act"
  setTab: (t: "in" | "out" | "act") => void
}) {
  const s = useApp(),
    { c } = derive(s),
    L = live(c)
  const rows = L.filter((x) => x.t === tab && x.d >= s.day).sort(
    (a, b) => a.d - b.d,
  )
  return (
    <div className="panel glass flex min-w-0 flex-1 flex-col p-2.5">
      <div className="mb-1 flex items-center gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            {
              v: "in",
              l: "Coming in",
              n: L.filter((x) => x.t === "in" && x.d >= s.day).length,
            },
            {
              v: "out",
              l: "Going out",
              n: L.filter((x) => x.t === "out" && x.d >= s.day).length,
            },
            {
              v: "act",
              l: "Actions",
              n: s.TK.filter((t) => t.s !== "Executed").length,
            },
          ]}
        />
        <span className="ml-auto truncate text-[10.5px] text-mut">
          {bizName(s)}
        </span>
      </div>
      <div className="max-h-[118px] min-h-[118px] overflow-y-auto">
        {tab === "act" ? (
          s.TK.length ? (
            s.TK.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 border-t border-line/70 py-1.5 text-[11.5px]"
              >
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{t.n}</b>
                  <span className="block truncate text-[10.5px] text-mut">
                    {t.e}
                  </span>
                </span>
                <Pill
                  tone={
                    t.s === "Executed"
                      ? "ok"
                      : t.s === "Running"
                        ? "warn"
                        : t.s === "Approved"
                          ? "cyan"
                          : "blue"
                  }
                >
                  {t.s === "Draft" ? "Awaiting owner" : t.s}
                </Pill>
                {t.s === "Draft" && (
                  <button
                    className="btn !py-0.5"
                    onClick={() => act.approve(t.id)}
                    disabled={s.RPL != null}
                  >
                    Approve
                  </button>
                )}
                {t.s === "Approved" && (
                  <button
                    className="btn btn-primary !py-0.5"
                    onClick={() => act.execute(t.id)}
                    disabled={
                      s.RPL != null || s.TK.some((q) => q.s === "Running")
                    }
                  >
                    Execute
                  </button>
                )}
              </div>
            ))
          ) : (
            <Note className="py-6 text-center">
              No actions yet. Select options in Revenue Recovery or Protection,
              then press Ready for action.
            </Note>
          )
        ) : (
          rows.map((x) => (
            <button
              key={x.id}
              onClick={() => act.select("world", x.id)}
              className={`flex w-full items-center gap-2 border-t border-line/70 px-1 py-1.5 text-left text-[11.5px] row-hover ${
                s.sel.world === x.id ? "row-sel" : ""
              }`}
            >
              <Dot color={x.t === "in" ? "#2eefc8" : "#ff8a45"} />
              <span className="min-w-0 flex-1">
                <b className="block truncate">{x.r}</b>
                <span className="block truncate text-[10.5px] text-mut">
                  {x.n} · {dt(x.d)}
                </span>
              </span>
              <span className="num font-bold">
                {x.t === "in" ? "+" : "−"}
                {sh(A(c, x))}
              </span>
              <CertPill c={x.c} />
              <Bar
                pct={Math.max(6, 100 - (Math.max(0, x.d - s.day) / H) * 100)}
                className="w-10"
              />
            </button>
          ))
        )}
      </div>
    </div>
  )
}

// Contextual inspector for whatever is selected in the world
function Inspector({ sel }: { sel: string }) {
  const s = useApp(),
    D = derive(s),
    { c, sim } = D,
    day = s.day
  const [preview, setPreview] = useState(0)
  useEffect(() => setPreview(0), [sel])
  const cNow = D.now
  if (sel === "vault") {
    const wk = (t: "in" | "out") =>
      live(c)
        .filter((x) => x.t === t && x.d <= day + 7 && x.d >= day)
        .reduce((a, x) => a + A(c, x), 0)
    const inc = live(c)
      .filter((x) => x.t === "in" && x.d <= day && counts(x, s.mode))
      .reduce((a, x) => a + A(c, x), 0)
    const out = live(c)
      .filter((x) => x.t === "out" && x.d <= day)
      .reduce((a, x) => a + A(c, x), 0)
    const cs = cashX(c, day, "safe", sim),
      ce = cashX(c, day, "exp", sim),
      low = cNow < D.buf
    return (
      <>
        <Head
          icon="world"
          kicker="CASH CORE"
          title={bizName(s)}
          color={low ? "#ff5a4d" : statusColor(D.status)}
          right={
            <Pill tone={low ? "orange" : "ok"}>
              {low ? "Below buffer" : "Above buffer today"}
            </Pill>
          }
        />
        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-lg bg-tile px-2.5 py-2">
            <div className="text-[10.5px] text-mut">
              Cash {day ? "on " + dt(day) : "today"}
            </div>
            <div className="num text-[15px] font-extrabold">{fmt(cNow)}</div>
            <Bar
              pct={(cNow / (2 * D.buf)) * 100}
              tone={low ? "orange" : "ok"}
              className="mt-1"
            />
          </div>
          <Tile k="Safe to spend" v={fmt(D.st.safe)} />
          <Tile k="Coming in · 7 days" v={fmt(wk("in"))} tone="ok" />
          <Tile k="Going out · 7 days" v={fmt(wk("out"))} tone="orange" />
        </div>
        <H4>In the vault</H4>
        <KV
          k={
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-[#3d73e0]" />
              Safety buffer (blue crates)
            </span>
          }
          v={fmt(D.buf)}
        />
        <KV
          k={
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-[#e2c2a0]" />
              Spendable (tan crates)
            </span>
          }
          v={fmt(Math.max(0, cNow - D.buf))}
        />
        <H4>Why this number</H4>
        <KV k="Opening cash" v={fmt(c.O0 * c.k)} />
        <KV k="+ Sales (approx.)" v={fmt(SALES(c) * day)} />
        <KV k="+ Money in counted" v={fmt(inc)} />
        <KV k="− Money out" v={fmt(out)} />
        <KV
          k={`= Cash ${day ? "on " + dt(day) : "today"}`}
          v={fmt(cashX(c, day, s.mode))}
          tone="cyan"
        />
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Tile k="Safety Path" v={fmt(cs)} />
          <Tile k="Expected Path" v={fmt(ce)} />
        </div>
        <Note className="mt-1.5">
          {ce > cs
            ? fmt(ce - cs) + " of likely money is not counted in Safety Path."
            : "No likely money falls before this date."}{" "}
          Uncertain money is never counted.
        </Note>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button
            className="btn btn-primary"
            onClick={() => act.nav("recovery")}
          >
            What can I change?
          </button>
          <button className="btn" onClick={() => act.nav("now")}>
            Open Cash Now
          </button>
          <button className="btn" onClick={() => act.nav("evidence")}>
            <Icon name="trace" size={12} />
            Trace
          </button>
        </div>
      </>
    )
  }
  if (sel in DISTRICTS) {
    const k = sel as DistrictId,
      Dd = DISTRICTS[k],
      ds = districtStatus(c, k, day, sim)
    const L = live(c)
        .filter((x) => districtOf(x) === k && x.d >= day)
        .sort((a, b) => a.d - b.d),
      tot = L.reduce((a, x) => a + A(c, x), 0)
    return (
      <>
        <Head
          icon={DICON[k]}
          kicker="DISTRICT"
          title={Dd.n}
          color={ds.c}
          sub={Dd.role}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <Tile
            k="Total · next 13 weeks"
            v={Dd.sg + fmt(tot)}
            tone={Dd.sg === "+" ? "ok" : "orange"}
          />
          <Tile
            k="Status · next 45 days"
            v={<span style={{ color: ds.c }}>{ds.v}</span>}
            sub={ds.s}
          />
        </div>
        {k === "d:fin" && (
          <Note className="mt-2">
            {Dd.e} Model funding timing in Scenarios or long-term alternatives
            in Strategic Outlook.
          </Note>
        )}
        {k === "d:rec" && (
          <Note className="mt-2">
            {Dd.e} Executed recovery actions appear here as likely items.
          </Note>
        )}
        <H4>Items</H4>
        {L.length ? (
          L.map((x) => (
            <button
              key={x.id}
              onClick={() => act.select("world", x.id)}
              className="flex w-full items-center gap-2 border-b border-line/70 py-1.5 text-left text-[12px] row-hover"
            >
              <span className="min-w-0 flex-1">
                <b className="block">{x.r}</b>
                <span className="block truncate text-[10.5px] text-mut">
                  {x.n} · {dt(x.d)}
                </span>
              </span>
              <span className="num">{fmt(A(c, x))}</span>
              <CertPill c={x.c} />
            </button>
          ))
        ) : (
          <Note>
            {k === "d:fin" || k === "d:rec"
              ? "Nothing in your real Cash Path here."
              : Dd.e}
          </Note>
        )}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {k === "d:rec" && (
            <button
              className="btn btn-primary"
              onClick={() => act.nav("recovery")}
            >
              Open Revenue Recovery
            </button>
          )}
          {k === "d:fin" && (
            <button
              className="btn btn-primary"
              onClick={() => {
                act.applyPreset("fund")
                act.nav("scenarios")
              }}
            >
              Model a facility
            </button>
          )}
          {k === "d:tax" && c.fog && (
            <button className="btn btn-primary" onClick={() => act.fix("tax")}>
              Add a tax payment
            </button>
          )}
          {(k === "d:sup" || k === "d:ops") && (
            <button
              className="btn btn-primary"
              onClick={() => act.nav("protection")}
            >
              Protection options
            </button>
          )}
          <button className="btn" onClick={() => act.nav("evidence")}>
            <Icon name="evidence" size={12} />
            Evidence
          </button>
        </div>
      </>
    )
  }
  if (sel === "sales")
    return (
      <>
        <Head
          icon="now"
          kicker="SALES STREAM"
          title="Daily sales"
          color="#2eb2b1"
        />
        <KV k="Typical per day" v={fmt(SALES(c)) + " EGP"} />
        <KV k="Over 13 weeks" v={fmt(SALES(c) * H)} />
        <Note className="mt-2">
          An estimate you entered, so it stays marked approximate. Change it in
          Connections → Manual entry.
        </Note>
      </>
    )
  if (sel === "fog")
    return (
      <>
        <Head
          icon="alert"
          kicker="DATA HEALTH"
          title="Unexplored area"
          color="#8b7dff"
        />
        <Note>
          Thirvive can't see taxes or loan repayments yet, so your runway may
          look better than it is.
        </Note>
        <div className="mt-2.5 flex gap-1.5">
          <button
            className="btn btn-primary"
            onClick={() => {
              act.fix("tax")
              act.select("world", "o4")
            }}
          >
            Add a tax payment
          </button>
          <button className="btn" onClick={() => act.nav("health")}>
            Open Data Health
          </button>
        </div>
      </>
    )
  const x = s.items.find((i) => i.id === sel)
  if (!x)
    return (
      <Note>
        Select a building, a cash truck or the Cash Core to inspect it.
      </Note>
    )
  const left = Math.max(0, x.d - day),
    why = {
      committed:
        "You marked this as agreed. It counts in Safety and Expected view.",
      likely: "Probably will happen. It counts in Expected view only.",
      uncertain: "Still a hope. It is never counted until you commit it.",
    }
  const b = statsX(c, s.mode, sim).min,
    p = preview
      ? statsX(c, s.mode, {
          ...sim,
          sh: { ...(sim.sh ?? {}), [x.id]: (sim.sh?.[x.id] ?? 0) + preview },
        }).min
      : b
  return (
    <>
      <Head
        icon={x.t === "in" ? "in" : "out"}
        kicker={(x.t === "in" ? "MONEY IN" : "MONEY OUT") + " · " + x.r}
        title={x.n}
        color={x.t === "in" ? "#2eefc8" : "#ff8a45"}
      />
      <div className="flex items-center gap-2">
        <CertPill c={x.c} />
        <span className="text-[11.5px] text-mut">
          {left
            ? "In " + left + " days · " + dt(x.d)
            : x.d < day
              ? "Settled " + dt(x.d)
              : "Due now"}
        </span>
      </div>
      <Bar pct={Math.max(4, 100 - (left / H) * 100)} className="my-2" />
      <KV k="Amount" v={(x.t === "in" ? "+" : "−") + fmt(A(c, x)) + " EGP"} />
      <KV k="Due" v={dt(x.d) + " · week " + wkn(x.d)} />
      <KV k="Reliability" v={certLabel[x.c]} />
      <KV
        k="Evidence"
        v={(x.ev || "Owner-confirmed") + " · " + (x.fr || "Current")}
        tone={x.fr && x.fr !== "Current" ? "warn" : undefined}
      />
      <KV
        k="Counts in"
        v={
          x.t === "out" || x.c === "committed"
            ? "Safety and Expected"
            : x.c === "likely"
              ? "Expected only"
              : "Neither"
        }
      />
      <KV k="District" v={DISTRICTS[districtOf(x)].n} />
      <Note className="mt-2">
        {x.t === "out" ? "Payments going out are always counted." : why[x.c]}
      </Note>
      <H4>What if the timing moved?</H4>
      <div className="flex items-center gap-1.5">
        <button className="btn" onClick={() => setPreview(preview - 3)}>
          3 days sooner
        </button>
        <button className="btn" onClick={() => setPreview(preview + 3)}>
          3 days later
        </button>
        {preview !== 0 && (
          <span className="num ml-auto text-[11px] font-bold text-cyan">
            {preview > 0 ? "+" : ""}
            {preview}d
          </span>
        )}
      </div>
      {preview !== 0 && (
        <div className="mt-2 rounded-lg border border-dashed border-orange/50 bg-[#2a1a08]/50 p-2 text-[11.5px]">
          Projected low <b className="num">{fmt(b)}</b> →{" "}
          <b className="num" style={{ color: p < b ? "#ff9a3c" : "#38f0a8" }}>
            {fmt(p)}
          </b>
          <div className="mt-1.5 flex gap-1.5">
            <button
              className="btn !py-0.5"
              onClick={() => {
                act.shiftItemInScenario(x.id, preview)
                setPreview(0)
                act.nav("scenarios")
              }}
            >
              Send to Scenarios
            </button>
            <button
              className="btn btn-ghost !py-0.5"
              onClick={() => setPreview(0)}
            >
              Clear
            </button>
          </div>
        </div>
      )}
      <Note className="mt-1.5">
        What-if only. Your real data does not change.
      </Note>
      <div className="mt-2.5 flex gap-1.5">
        <button className="btn" onClick={() => act.nav("evidence", x.id)}>
          <Icon name="evidence" size={12} />
          Open evidence
        </button>
        <button
          className="btn"
          onClick={() => act.select("world", districtOf(x))}
        >
          Show district
        </button>
      </div>
    </>
  )
}
