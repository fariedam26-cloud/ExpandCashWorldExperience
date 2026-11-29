import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { BIZ } from "../model/data"
import { BUF, cash, dt, fmt, isActive } from "../model/engine"
import { act, bizName, ctxOf, openFindings, useApp } from "../model/store"
import { Icon, Pill } from "../ui/kit"
import { MODE_PAGES, NAV, PAGE, PATH_PAGES } from "./nav"

function useAway(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") close()
    }
    addEventListener("pointerdown", h)
    addEventListener("keydown", k)
    return () => {
      removeEventListener("pointerdown", h)
      removeEventListener("keydown", k)
    }
  }, [open, close])
  return ref
}
function Menu({
  open,
  children,
  className = "",
}: {
  open: boolean
  children: ReactNode
  className?: string
}) {
  if (!open) return null
  return (
    <div
      className={
        "panel absolute top-[calc(100%+6px)] z-50 p-1.5 shadow-[0_10px_30px_#000a] " +
        className
      }
    >
      {children}
    </div>
  )
}

export function TopBar({ onMenu }: { onMenu: () => void }) {
  const s = useApp(),
    meta = PAGE[s.page],
    c = ctxOf(s)
  const [m, setM] = useState<"" | "biz" | "bell" | "user" | "search" | "run">(
    "",
  )
  const close = () => setM("")
  const bizRef = useAway(m === "biz", close),
    bellRef = useAway(m === "bell", close),
    userRef = useAway(m === "user", close),
    searchRef = useAway(m === "search", close),
    runRef = useAway(m === "run", close)
  const [q, setQ] = useState("")
  const cov = Math.round((cash(c, s.day, s.mode) / BUF(c)) * 100)
  const fnd = openFindings(s).filter((f) => f.kind !== "optional"),
    drafts = s.TK.filter((t) => t.s === "Draft"),
    pend = s.TK.filter((t) => t.s === "Executed" && !t.o)
  const notes = fnd.length + drafts.length + pend.length
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    const pages = NAV.flatMap((g) => g.items)
      .filter((i) => i.l.toLowerCase().includes(t))
      .map((i) => ({
        k: "p:" + i.p,
        l: i.l,
        sub: "Workspace",
        go: () => act.nav(i.p),
      }))
    const items = s.items
      .filter((x) => (x.n + " " + x.r).toLowerCase().includes(t))
      .slice(0, 6)
      .map((x) => ({
        k: x.id,
        l: x.r + " · " + x.n,
        sub: (x.t === "in" ? "Money in" : "Money out") + " · " + dt(x.d),
        go: () => act.nav("evidence", x.id),
      }))
    return [...pages, ...items].slice(0, 8)
  }, [q, s.items])
  const modeOn = MODE_PAGES.includes(s.page),
    pathOn = PATH_PAGES.includes(s.page)
  const run = s.RUNS.find((r) => r.id === s.RPL)

  return (
    <header className="relative z-30 flex h-[52px] shrink-0 items-center gap-2 border-b border-line bg-[linear-gradient(180deg,#081536,#060f28)] px-3">
      <button
        onClick={onMenu}
        className="btn btn-ghost !px-1.5 lg:hidden"
        aria-label="Toggle navigation"
      >
        <Icon name="menu" />
      </button>
      <div className="mr-1 min-w-[96px] shrink-0 leading-tight">
        <div className="text-[9.5px] font-extrabold tracking-[.12em] text-dim">
          {meta.g}
        </div>
        <h1 className="truncate text-[15px] font-bold">{meta.l}</h1>
      </div>

      {modeOn && (
        <div
          className="seg ml-2 hidden shrink-0 md:inline-flex"
          role="group"
          aria-label="World mode"
        >
          <button
            className={s.worldMode === "live" ? "on" : ""}
            onClick={() => act.setWorldMode("live")}
          >
            <span className="size-1.5 rounded-full bg-ok shadow-[0_0_6px_#38f0a8]" />
            Live
          </button>
          <button
            className={s.worldMode === "simulate" ? "on" : ""}
            onClick={() => act.setWorldMode("simulate")}
            title={
              isActive(s.scn)
                ? "Show the active scenario"
                : "No scenario assumptions set yet. Adjust them in Scenarios."
            }
          >
            <Icon name="scenarios" size={12} />
            Simulate
          </button>
          <button
            className={s.worldMode === "replay" ? "on" : ""}
            onClick={() => act.setWorldMode("replay")}
          >
            <Icon name="audit" size={12} />
            Replay
          </button>
        </div>
      )}
      {modeOn && s.worldMode === "replay" && run && (
        <div ref={runRef} className="relative hidden md:block">
          <button
            className="btn !border-violet/60"
            onClick={() => setM(m === "run" ? "" : "run")}
          >
            Run #{run.id} · {run.type}
            <Icon name="down" size={12} />
          </button>
          <Menu
            open={m === "run"}
            className="left-0 max-h-80 w-72 overflow-auto"
          >
            {s.RUNS.slice()
              .reverse()
              .map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    act.replay(r.id)
                    close()
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-tile ${
                    r.id === s.RPL ? "text-cyan" : ""
                  }`}
                >
                  <span>
                    <b>#{r.id}</b> {r.type}
                    <span className="block text-[10.5px] text-mut">
                      {r.note}
                    </span>
                  </span>
                  <span className="num text-[11px] text-mut">{fmt(r.min)}</span>
                </button>
              ))}
          </Menu>
        </div>
      )}
      {pathOn && (
        <div
          className="seg hidden shrink-0 xl:inline-flex"
          role="group"
          aria-label="Cash path"
        >
          <button
            className={s.mode === "safe" ? "on" : ""}
            onClick={() => act.setMode("safe")}
          >
            Safety Path
          </button>
          <button
            className={s.mode === "exp" ? "on" : ""}
            onClick={() => act.setMode("exp")}
          >
            Expected Path
          </button>
        </div>
      )}

      <div className="flex-1 lg:hidden" />

      <div
        ref={searchRef}
        className="relative hidden min-w-[150px] max-w-[300px] flex-1 lg:block"
      >
        <label className="flex h-8 items-center gap-2 rounded-lg border border-line-2 bg-tile px-2.5 text-mut focus-within:border-cyan">
          <Icon name="search" size={14} />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setM("search")
            }}
            onFocus={() => setM("search")}
            placeholder="Search items, invoices, workspaces…"
            className="h-full flex-1 !border-0 !bg-transparent !p-0 text-[12px] outline-none placeholder:text-dim"
            aria-label="Search"
          />
          <kbd className="hidden rounded border border-line-2 px-1 text-[10px] text-dim 2xl:inline">
            /
          </kbd>
        </label>
        <Menu
          open={m === "search" && results.length > 0}
          className="left-0 right-0"
        >
          {results.map((r) => (
            <button
              key={r.k}
              onClick={() => {
                r.go()
                setQ("")
                close()
              }}
              className="block w-full truncate rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-tile"
            >
              {r.l}
              <span className="block text-[10.5px] text-mut">{r.sub}</span>
            </button>
          ))}
        </Menu>
      </div>

      <div ref={bizRef} className="relative">
        <button
          onClick={() => setM(m === "biz" ? "" : "biz")}
          aria-expanded={m === "biz"}
          className="flex items-center gap-2 rounded-lg border border-line-2 bg-tile py-1 pl-1.5 pr-2 text-left hover:border-[#3d86ff]"
        >
          <span className="rounded-md bg-blue px-1.5 py-[3px] text-[10px] font-extrabold text-white">
            {BIZ[s.bi].c}
          </span>
          <span className="hidden leading-tight 2xl:block">
            <b className="block max-w-[150px] truncate text-[12px]">
              {bizName(s)}
            </b>
            <small className="block max-w-[170px] truncate text-[10px] text-mut">
              {cov}% of buffer ·{" "}
              {s.items.filter((x) => x.d >= s.day && x.d <= s.day + 7).length}{" "}
              due this week
            </small>
          </span>
          <Icon name="down" size={13} className="text-mut" />
        </button>
        <Menu open={m === "biz"} className="right-0 w-[280px]">
          <div className="label-xs px-2 py-1">Business overview</div>
          {BIZ.map((b, i) => {
            const pct = Math.round(
              ((s.O0 * b.k + s.S0 * b.k * s.day) / (s.B0 * b.k)) * 100,
            )
            return (
              <button
                key={b.c}
                onClick={() => {
                  act.setBiz(i)
                  close()
                }}
                className={`block w-full rounded-md px-2 py-1.5 text-left hover:bg-tile ${
                  i === s.bi ? "bg-tile" : ""
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="rounded-md bg-blue px-1.5 py-[2px] text-[10px] font-extrabold text-white">
                    {b.c}
                  </span>
                  <b className="text-[12px]">{bizName(s, i)}</b>
                </span>
                <span className="mt-1 block h-1 overflow-hidden rounded bg-line">
                  <i
                    className="block h-full bg-[linear-gradient(90deg,#22e0a0,#22d3ee)]"
                    style={{ width: Math.min(100, pct / 1.6) + "%" }}
                  />
                </span>
                <small className="text-[10.5px] text-mut">
                  {pct}% of buffer · sample
                </small>
              </button>
            )
          })}
        </Menu>
      </div>

      <span
        className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-bold sm:inline-flex ${
          s.worldMode === "replay"
            ? "bg-[#2c225e] text-violet"
            : s.worldMode === "simulate" && modeOn
              ? "bg-[#5a320c] text-orange"
              : "bg-[#0c5a40] text-ok shadow-[0_0_10px_rgba(56,240,168,.25)]"
        }`}
      >
        <span className="size-1.5 rounded-full bg-current" />
        {s.worldMode === "replay"
          ? "Replay"
          : s.worldMode === "simulate" && modeOn
            ? "Simulating"
            : "Live"}{" "}
        {dt(s.day)}
      </span>

      <div ref={bellRef} className="relative">
        <button
          onClick={() => setM(m === "bell" ? "" : "bell")}
          className="relative grid size-8 place-items-center rounded-lg border border-line-2 bg-tile text-mut hover:text-ink"
          aria-label={`Notifications, ${notes} open`}
        >
          <Icon name="bell" size={15} />
          {notes > 0 && (
            <span className="num absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-red px-1 text-[9px] font-extrabold text-white">
              {notes}
            </span>
          )}
        </button>
        <Menu open={m === "bell"} className="right-0 w-[320px]">
          <div className="label-xs px-2 py-1">Needs your attention</div>
          {notes === 0 && (
            <div className="px-2 py-3 text-[12px] text-mut">
              Nothing open. Your data and actions are up to date.
            </div>
          )}
          {fnd.slice(0, 4).map((f) => (
            <button
              key={f.id}
              onClick={() => {
                act.nav("health", f.id)
                close()
              }}
              className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-tile"
            >
              <Icon name="health" size={14} className="mt-0.5 text-warn" />
              <span>
                {f.title}
                <span className="block text-[10.5px] text-mut">
                  Data Health · {f.severity}
                </span>
              </span>
            </button>
          ))}
          {drafts.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                act.nav("actions", t.id)
                close()
              }}
              className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-tile"
            >
              <Icon name="actions" size={14} className="mt-0.5 text-blue" />
              <span>
                {t.n}
                <span className="block text-[10.5px] text-mut">
                  Awaiting your approval
                </span>
              </span>
            </button>
          ))}
          {pend.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                act.nav("outcomes", t.id)
                close()
              }}
              className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-tile"
            >
              <Icon name="outcomes" size={14} className="mt-0.5 text-cyan" />
              <span>
                {t.n}
                <span className="block text-[10.5px] text-mut">
                  Executed · result not yet recorded
                </span>
              </span>
            </button>
          ))}
        </Menu>
      </div>

      <div ref={userRef} className="relative">
        <button
          onClick={() => setM(m === "user" ? "" : "user")}
          className="flex items-center gap-2 rounded-lg px-1 py-0.5 hover:bg-tile"
          aria-label="Profile and settings"
        >
          <span className="grid size-8 place-items-center rounded-full bg-[linear-gradient(135deg,#2f7bff,#22d3ee)] text-[11px] font-extrabold text-white">
            AD
          </span>
          <span className="hidden whitespace-nowrap text-left leading-tight 2xl:block">
            <b className="block text-[12px]">Asmaa Dawood</b>
            <small className="text-[10px] text-mut">Owner</small>
          </span>
        </button>
        <Menu open={m === "user"} className="right-0 w-[260px]">
          <div className="px-2 py-1.5">
            <b className="text-[12.5px]">Asmaa Dawood</b>
            <div className="text-[11px] text-mut">
              Owner · full access · {bizName(s)}
            </div>
          </div>
          <div className="label-xs px-2 pt-2">Sound &amp; feedback</div>
          <div className="flex gap-1 px-2 py-1.5">
            {["Off", "Key moments", "Interactive"].map((x, i) => (
              <button
                key={x}
                onClick={() => act.setSound(i)}
                className={`btn !px-2 !py-1 !text-[11px] ${
                  s.snd.l === i ? "btn-primary" : ""
                }`}
              >
                {x}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 px-2 pb-2 text-[11px] text-mut">
            Volume
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(s.snd.v * 100)}
              onChange={(e) => act.setSound(s.snd.l, +e.target.value / 100)}
              className="flex-1"
            />
          </label>
          <div className="px-2 pb-1 text-[10.5px] text-dim">
            Silent by default. Sound never carries a status alone.
          </div>
          <div className="my-1 h-px bg-line" />
          <button
            onClick={() => {
              act.nav("connections", "manual")
              close()
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-tile"
          >
            <Icon name="settings" size={14} />
            Your numbers (manual entry)
          </button>
          <button
            onClick={() => {
              if (
                confirm(
                  "Reset all data to the sample business? Your entries, plans and history in this browser will be cleared.",
                )
              ) {
                act.resetAll()
                close()
              }
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-red hover:bg-tile"
          >
            <Icon name="refresh" size={14} />
            Reset to sample data
          </button>
        </Menu>
      </div>
      {s.worldMode === "simulate" && modeOn && !isActive(s.scn) && (
        <Pill tone="orange" className="hidden xl:inline-flex">
          No assumptions set
        </Pill>
      )}
    </header>
  )
}
