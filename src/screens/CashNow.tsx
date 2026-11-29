import { useMemo } from "react"
import { DISTRICTS, PP, RC, districtOf } from "../model/data"
import {
  A,
  OPEN,
  SALES,
  amountOf,
  cashX,
  counts,
  dt,
  fmt,
  isActive,
  live,
  phase,
  series,
  sh,
  shiftOf,
  verification,
  wkn,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { CashChart, type Ev, type Line } from "../ui/CashChart"
import { ItemDetail, verTone } from "../ui/ItemDetail"
import { CertPill, Head, H4, Icon, KV, Kpi, Note, Pill, Tile } from "../ui/kit"

export function CashNow() {
  const s = useApp(),
    D = derive(s),
    { c, sim, st } = D
  const lines = useMemo(() => {
    const L: Line[] = [
      {
        data: series(c, "safe"),
        color: "#2f7bff",
        label: "Safety Path",
        width: 2.5,
        area: s.mode === "safe",
      },
      {
        data: series(c, "exp"),
        color: "#22d3ee",
        dash: "6 4",
        label: "Expected Path",
        area: s.mode === "exp",
      },
    ]
    if (s.worldMode === "simulate" && isActive(sim))
      L.push({
        data: series(c, s.mode, sim),
        color: "#ff9a3c",
        dash: "4 3",
        label: "Scenario",
        width: 2,
        area: false,
      })
    return L
  }, [c, sim, s.mode, s.worldMode])
  const weeks = useMemo(
    () =>
      Array.from({ length: 13 }, (_, i) => {
        const a = i * 7,
          b = a + 7,
          L = live(c).filter((x) => {
            const d = x.d + shiftOf(x, sim)
            return d >= a && d < b
          })
        return {
          inflow:
            L.filter((x) => x.t === "in" && counts(x, s.mode)).reduce(
              (q, x) => q + amountOf(c, x, sim),
              0,
            ) +
            SALES(c) * (sim.revenue ?? 1) * 7,
          outflow: L.filter((x) => x.t === "out").reduce(
            (q, x) => q + amountOf(c, x, sim),
            0,
          ),
        }
      }),
    [c, sim, s.mode],
  )
  const events: Ev[] = live(c).map((x) => ({
    id: x.id,
    d: Math.min(91, x.d + shiftOf(x, sim)),
    t: x.t,
    a: A(c, x),
    counted: counts(x, s.mode),
    label: `${x.r} · ${x.n} · ${fmt(A(c, x))} · ${dt(x.d)}`,
  }))
  const sel = s.sel.now ?? "w:" + wkn(st.minDay)
  const selWeek = sel.startsWith("w:") ? +sel.slice(2) : null
  const counted = live(c).filter((x) => counts(x, s.mode))
  const ver = counted
      .filter((x) => verification(x) === "Verified")
      .reduce((a, x) => a + A(c, x), 0),
    tot = counted.reduce((a, x) => a + A(c, x), 0)
  const net = cashX(c, 91, s.mode, sim) - OPEN(c)

  return (
    <Workspace
      id="now"
      kpis={
        <>
          <Kpi
            icon="wallet"
            label="Opening cash"
            value={fmt(OPEN(c))}
            sub={dt(0) + " · " + "EGP"}
          />
          <Kpi
            icon="low"
            label={`Lowest point · ${
              s.mode === "safe" ? "Safety" : "Expected"
            }`}
            value={fmt(st.min)}
            sub={dt(st.minDay) + " · week " + wkn(st.minDay)}
            tone={st.min < D.buf ? "red" : "cyan"}
            onClick={() => act.select("now", "w:" + wkn(st.minDay))}
          />
          <Kpi
            icon="flag"
            label="Buffer breach"
            value={st.dip >= 0 ? dt(st.dip) : "None"}
            sub={
              st.dip >= 0
                ? "Week " + wkn(st.dip) + " · " + phase(st.dip)
                : "13 weeks above buffer"
            }
            tone={st.dip >= 0 ? "orange" : "ok"}
            onClick={
              st.dip >= 0
                ? () => act.select("now", "w:" + wkn(st.dip))
                : undefined
            }
          />
          <Kpi
            icon="now"
            label="13-week net flow"
            value={(net >= 0 ? "+" : "") + sh(net)}
            sub="Counted inflows − outflows"
            tone={net >= 0 ? "ok" : "orange"}
          />
          <Kpi
            icon="evidence"
            label="Verified evidence"
            value={Math.round((ver / Math.max(1, tot)) * 100) + "%"}
            sub="of counted amounts"
            tone="violet"
            onClick={() => act.nav("evidence")}
          />
          <Kpi
            icon="shield"
            label="Safe to spend"
            value={fmt(st.safe)}
            sub="stays above buffer 13 wks"
            tone="ok"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="now" size={15} className="text-cyan" />
          13-week cash path{" "}
          <span className="text-[11px] font-medium text-mut">
            · click a week or an event to investigate
          </span>
        </span>
      }
      toolbar={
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
      }
      rightTitle={selWeek ? "Selected period" : "Selected cash event"}
      right={selWeek ? <WeekPanel w={selWeek} /> : <ItemDetail id={sel} />}
      bottomTitle="Upcoming cash events"
      bottomRight={
        <span className="text-[10.5px] text-mut">
          Balance after = {s.mode === "safe" ? "Safety" : "Expected"} Path
        </span>
      }
      bottom={<EventsTable />}
      centerClass="p-2"
    >
      <CashChart
        lines={lines}
        buf={D.buf}
        day={s.day}
        weeks={weeks}
        events={events}
        selWeek={selWeek}
        selItem={selWeek ? null : sel}
        onWeek={(w) => act.select("now", "w:" + w)}
        onEvent={(id) => act.select("now", id)}
        low={{ d: st.minDay, v: st.min }}
        dip={st.dip}
      />
    </Workspace>
  )
}

function WeekPanel({ w }: { w: number }) {
  const s = useApp(),
    D = derive(s),
    { c, sim } = D
  const a = (w - 1) * 7,
    b = Math.min(91, w * 7 - 1)
  const open = cashX(c, Math.max(0, a - 1), s.mode, sim),
    close = cashX(c, b, s.mode, sim)
  const L = live(c)
    .filter((x) => {
      const d = x.d + shiftOf(x, sim)
      return d >= a && d <= b
    })
    .sort((p, q) => A(c, q) - A(c, p))
  const cnt = L.filter((x) => counts(x, s.mode)),
    not = L.filter((x) => !counts(x, s.mode))
  const inflow =
      cnt
        .filter((x) => x.t === "in")
        .reduce((q, x) => q + amountOf(c, x, sim), 0) +
      SALES(c) * 7,
    outflow = cnt
      .filter((x) => x.t === "out")
      .reduce((q, x) => q + amountOf(c, x, sim), 0)
  const below = close < D.buf || (D.st.dip >= a && D.st.dip <= b)
  const recs = RC.filter((r) => Math.abs(r.d - a) <= 21),
    prot = PP.filter(
      (p) =>
        L.some((x) => p.x[x.id]) ||
        Object.keys(p.x).some((k) => {
          const it = s.items.find((i) => i.id === k)
          return it && it.d >= a - 7 && it.d <= b + 7
        }),
    )
  const weak = L.filter((x) => verification(x) !== "Verified")
  return (
    <>
      <Head
        icon="ahead"
        kicker={`WEEK ${w} · ${phase(a).toUpperCase()}`}
        title={`${dt(a)} – ${dt(b)}`}
        color={below ? "#ff9a3c" : "#22d3ee"}
        right={
          <Pill tone={below ? "orange" : "ok"}>
            {below ? "Pressure" : "Clear"}
          </Pill>
        }
      />
      <div className="grid grid-cols-2 gap-1.5">
        <Tile k="Opening" v={fmt(open)} />
        <Tile
          k="Closing"
          v={fmt(close)}
          tone={close < D.buf ? "red" : undefined}
          sub={
            close < D.buf
              ? fmt(D.buf - close) + " below buffer"
              : fmt(close - D.buf) + " above buffer"
          }
        />
        <Tile k="Money in (counted)" v={"+" + fmt(inflow)} tone="ok" />
        <Tile k="Money out" v={"−" + fmt(outflow)} tone="orange" />
      </div>
      <H4>Major drivers</H4>
      {cnt.length ? (
        cnt.map((x) => <Driver key={x.id} id={x.id} />)
      ) : (
        <Note>Only daily sales this week.</Note>
      )}
      {not.length > 0 && (
        <>
          <H4>Not counted · weak or unconfirmed</H4>
          {not.map((x) => (
            <Driver key={x.id} id={x.id} />
          ))}
        </>
      )}
      <H4>Evidence quality</H4>
      {L.length ? (
        <>
          <KV k="Records this week" v={L.length} />
          <KV k="Verified" v={L.length - weak.length} tone="ok" />
          <KV
            k="Needs review / unverified"
            v={weak.length}
            tone={weak.length ? "warn" : undefined}
          />
          {weak.length > 0 && (
            <button className="btn mt-1.5" onClick={() => act.nav("health")}>
              Resolve in Data Health
            </button>
          )}
        </>
      ) : (
        <Note>No records fall in this week.</Note>
      )}
      <H4>Available interventions</H4>
      {below ? (
        <>
          {recs.map((r) => (
            <KV
              key={r.id}
              k={<span>Recover · {r.n}</span>}
              v={"+" + sh(r.a * c.k)}
              tone="gold"
            />
          ))}
          {prot.map((p) => (
            <KV
              key={p.id}
              k={<span>Protect · {p.n}</span>}
              v={sh(p.v * c.k)}
              tone="cyan"
            />
          ))}
          <div className="mt-2 flex gap-1.5">
            <button
              className="btn btn-primary"
              onClick={() => act.nav("recovery")}
            >
              Revenue Recovery
            </button>
            <button className="btn" onClick={() => act.nav("protection")}>
              Protection
            </button>
          </div>
          <Note className="mt-1.5">
            Suggestions count for nothing until you include them in a plan and
            the money is real.
          </Note>
        </>
      ) : (
        <Note>No intervention needed: this week closes above your buffer.</Note>
      )}
    </>
  )
}

function Driver({ id }: { id: string }) {
  const s = useApp(),
    { c } = derive(s),
    x = s.items.find((i) => i.id === id)!
  return (
    <button
      onClick={() => act.select("now", id)}
      className="flex w-full items-center gap-2 border-b border-line/70 py-1.5 text-left text-[11.5px] row-hover"
    >
      <Icon
        name={x.t === "in" ? "in" : "out"}
        size={13}
        className={x.t === "in" ? "text-ok" : "text-orange"}
      />
      <span className="min-w-0 flex-1">
        <b className="block truncate">{x.n}</b>
        <span className="text-[10.5px] text-mut">
          {x.r} · {dt(x.d)} · {x.ev}
        </span>
      </span>
      <span className="num font-bold">
        {x.t === "in" ? "+" : "−"}
        {sh(A(c, x))}
      </span>
      <CertPill c={x.c} />
    </button>
  )
}

function EventsTable() {
  const s = useApp(),
    { c } = derive(s)
  const L = live(c)
    .filter((x) => x.d >= s.day)
    .sort((a, b) => a.d - b.d)
  const status = (l: number, t: string) =>
    l > 14
      ? "Planned"
      : l > 7
        ? "Scheduled"
        : l > 2
          ? "Due soon"
          : l > 0
            ? t === "in"
              ? "Arriving"
              : "Paying"
            : t === "in"
              ? "Due today"
              : "Paying today"
  return (
    <table className="w-full text-[11.5px]">
      <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
        <tr>
          {[
            "Date",
            "Reference",
            "Item",
            "Entity",
            "Amount",
            "Reliability",
            "Evidence",
            "Status",
            "Balance after",
          ].map((h) => (
            <th key={h} className="px-3 py-1.5 font-bold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {L.map((x) => {
          const l = x.d - s.day,
            bal = cashX(c, x.d, s.mode),
            v = verification(x)
          return (
            <tr
              key={x.id}
              onClick={() => act.select("now", x.id)}
              className={`cursor-pointer border-t border-line/60 row-hover ${
                s.sel.now === x.id ? "row-sel" : ""
              }`}
            >
              <td className="num px-3 py-1.5 text-mut">{dt(x.d)}</td>
              <td className="px-3 font-bold">{x.r}</td>
              <td className="px-3">{x.n}</td>
              <td className="px-3 text-mut">{DISTRICTS[districtOf(x)].n}</td>
              <td
                className={`num px-3 font-bold ${
                  x.t === "in" ? "text-ok" : "text-orange"
                }`}
              >
                {x.t === "in" ? "+" : "−"}
                {fmt(A(c, x))}
              </td>
              <td className="px-3">
                <CertPill c={x.c} />
              </td>
              <td className="px-3">
                <Pill tone={verTone(v)}>{v}</Pill>
              </td>
              <td className="px-3">
                <Pill tone={l <= 7 ? "cyan" : "mute"}>{status(l, x.t)}</Pill>
              </td>
              <td
                className={`num px-3 font-semibold ${
                  bal < derive(s).buf ? "text-red" : ""
                }`}
              >
                {fmt(bal)}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
