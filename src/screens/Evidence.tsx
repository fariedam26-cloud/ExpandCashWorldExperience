import { useMemo, useState } from "react"
import { DISTRICTS, type DistrictId, RC, districtOf } from "../model/data"
import {
  A,
  OPEN,
  SALES,
  SOURCE_TYPE,
  cashX,
  counts,
  countsIn,
  dt,
  fmt,
  live,
  recOk,
  sh,
  statsX,
  verification,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { ItemDetail, verTone } from "../ui/ItemDetail"
import { CertPill, H4, Icon, KV, Kpi, Note, Pill } from "../ui/kit"

type Trace = "" | "low" | "today"

export function Evidence() {
  const s = useApp(),
    D = derive(s),
    { c } = D
  const [q, setQ] = useState("")
  const [src, setSrc] = useState("")
  const [ver, setVer] = useState("")
  const [ent, setEnt] = useState("")
  const [trace, setTrace] = useState<Trace>("")
  const low = D.baseSafe
  const rows = useMemo(() => {
    const all = s.items.map((x) => ({
      x,
      v: verification(x),
      st: SOURCE_TYPE[x.ev || "Owner-confirmed"] ?? x.ev ?? "",
      e: districtOf(x),
      hidden: !!(x.hid && c.fog),
    }))
    return all
      .filter((r) => {
        if (
          q &&
          !(r.x.n + " " + r.x.r + " " + r.x.ev)
            .toLowerCase()
            .includes(q.toLowerCase())
        )
          return false
        if (src && r.st !== src) return false
        if (ver && r.v !== ver) return false
        if (ent && r.e !== ent) return false
        if (
          trace === "low" &&
          (r.hidden || r.x.d > low.minDay || !counts(r.x, "safe"))
        )
          return false
        if (
          trace === "today" &&
          (r.hidden || r.x.d > s.day || !counts(r.x, s.mode))
        )
          return false
        return true
      })
      .sort((a, b) => a.x.d - b.x.d)
  }, [s.items, q, src, ver, ent, trace, c.fog, low.minDay, s.day, s.mode])
  const sel = s.sel.evidence ?? rows[0]?.x.id ?? null
  const L = live(c),
    V = L.map(verification)
  const tr =
    trace === "low"
      ? {
          d: low.minDay,
          m: "safe" as const,
          label: "Projected low · Safety Path",
        }
      : {
          d: s.day,
          m: s.mode,
          label: "Cash " + (s.day ? "on " + dt(s.day) : "today"),
        }
  const inSum = L.filter(
      (x) => x.t === "in" && x.d <= tr.d && counts(x, tr.m),
    ).reduce((a, x) => a + A(c, x), 0),
    outSum = L.filter((x) => x.t === "out" && x.d <= tr.d).reduce(
      (a, x) => a + A(c, x),
      0,
    )
  const sources = [
    ...new Set(
      s.items.map((x) => SOURCE_TYPE[x.ev || "Owner-confirmed"] ?? x.ev ?? ""),
    ),
  ]

  return (
    <Workspace
      id="evidence"
      kpis={
        <>
          <Kpi
            icon="database"
            label="Records in Cash Path"
            value={L.length}
            sub={
              s.items.length - L.length
                ? s.items.length - L.length + " hidden until added"
                : "all visible"
            }
          />
          <Kpi
            icon="check"
            label="Verified"
            value={V.filter((v) => v === "Verified").length}
            sub="source-linked or documented"
            tone="ok"
            onClick={() => setVer(ver === "Verified" ? "" : "Verified")}
            active={ver === "Verified"}
          />
          <Kpi
            icon="user"
            label="Self-reported"
            value={V.filter((v) => v === "Self-reported").length}
            sub="owner or import"
            tone="blue"
            onClick={() =>
              setVer(ver === "Self-reported" ? "" : "Self-reported")
            }
            active={ver === "Self-reported"}
          />
          <Kpi
            icon="clock"
            label="Needs review"
            value={V.filter((v) => v === "Needs review").length}
            sub="stale or unreviewed"
            tone="warn"
            onClick={() => setVer(ver === "Needs review" ? "" : "Needs review")}
            active={ver === "Needs review"}
          />
          <Kpi
            icon="alert"
            label="Unverified"
            value={V.filter((v) => v === "Unverified").length}
            sub="assumptions, hopes"
            tone="orange"
            onClick={() => setVer(ver === "Unverified" ? "" : "Unverified")}
            active={ver === "Unverified"}
          />
          <Kpi
            icon="trace"
            label="Behind projected low"
            value={
              L.filter((x) => x.d <= low.minDay && counts(x, "safe")).length
            }
            sub={fmt(low.min) + " · " + dt(low.minDay)}
            tone="cyan"
            onClick={() => setTrace(trace === "low" ? "" : "low")}
            active={trace === "low"}
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="evidence" size={15} className="text-cyan" />
          Evidence explorer
        </span>
      }
      toolbar={
        <>
          <label className="flex h-7 items-center gap-1.5 rounded-lg border border-line-2 bg-tile px-2 text-mut">
            <Icon name="search" size={13} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter records…"
              className="w-40 !border-0 !bg-transparent !p-0 text-[12px] outline-none"
              aria-label="Filter records"
            />
          </label>
          <select
            value={src}
            onChange={(e) => setSrc(e.target.value)}
            aria-label="Source type"
            className="h-7 !py-0 text-[12px]"
          >
            <option value="">All sources</option>
            {sources.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            value={ent}
            onChange={(e) => setEnt(e.target.value)}
            aria-label="Business entity"
            className="h-7 !py-0 text-[12px]"
          >
            <option value="">All entities</option>
            {(Object.keys(DISTRICTS) as DistrictId[]).map((k) => (
              <option key={k} value={k}>
                {DISTRICTS[k].n}
              </option>
            ))}
          </select>
          {(q || src || ver || ent || trace) && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                setQ("")
                setSrc("")
                setVer("")
                setEnt("")
                setTrace("")
              }}
            >
              <Icon name="x" size={12} />
              Clear
            </button>
          )}
        </>
      }
      rightTitle="Evidence inspector"
      right={
        sel ? (
          <>
            <ItemDetail id={sel} from="evidence" />
            <TraceImpact id={sel} />
          </>
        ) : (
          <Note>Select a record.</Note>
        )
      }
      bottomTitle="Recovery evidence · not in your Cash Path"
      bottom={<RecoveryEvidence />}
      centerClass="flex flex-col"
    >
      {/* trace a figure back to its records */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-[#071027] px-3 py-2 text-[11.5px]">
        <span className="label-xs">Trace a figure</span>
        <div className="seg">
          <button
            className={trace === "low" ? "on" : ""}
            onClick={() => setTrace(trace === "low" ? "" : "low")}
          >
            Projected low
          </button>
          <button
            className={trace === "today" ? "on" : ""}
            onClick={() => setTrace(trace === "today" ? "" : "today")}
          >
            Cash {s.day ? "on " + dt(s.day) : "today"}
          </button>
        </div>
        {trace ? (
          <span className="num flex flex-wrap items-center gap-1.5">
            <b className="text-cyan">{tr.label}</b> = Opening{" "}
            <b>{sh(OPEN(c))}</b> + sales <b>{sh(SALES(c) * tr.d)}</b> + money in{" "}
            <b className="text-ok">{sh(inSum)}</b> − money out{" "}
            <b className="text-orange">{sh(outSum)}</b> ={" "}
            <b className="text-cyan">{fmt(cashX(c, tr.d, tr.m))}</b>
            <span className="text-mut">
              · {rows.length} contributing records below
            </span>
          </span>
        ) : (
          <span className="text-mut">
            Choose a figure to see exactly which records produce it.
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full whitespace-nowrap text-[11.5px]">
          <thead className="sticky top-0 z-[1] bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
            <tr>
              {[
                "Reference",
                "Record",
                "Source type",
                "Freshness",
                "Verification",
                "Entity",
                "Linked event",
                "Reliability",
                "Counts in",
              ].map((h) => (
                <th key={h} className="px-3 py-2 font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ x, v, st, e, hidden }) => (
              <tr
                key={x.id}
                onClick={() => act.select("evidence", x.id)}
                className={`cursor-pointer border-t border-line/60 row-hover ${
                  sel === x.id ? "row-sel" : ""
                } ${hidden ? "opacity-50" : ""}`}
              >
                <td className="px-3 py-2 font-bold">{x.r}</td>
                <td className="max-w-[220px] truncate px-3" title={x.n}>
                  {x.n}
                  {hidden && (
                    <Pill tone="violet" className="ml-1.5">
                      Not added
                    </Pill>
                  )}
                </td>
                <td className="px-3 text-mut">{st}</td>
                <td className="px-3">
                  <Pill tone={x.fr && x.fr !== "Current" ? "warn" : "ok"}>
                    {x.fr || "Current"}
                  </Pill>
                </td>
                <td className="px-3">
                  <Pill tone={verTone(v)}>{v}</Pill>
                </td>
                <td className="px-3 text-mut">{DISTRICTS[e].n}</td>
                <td className="num px-3">
                  <span className={x.t === "in" ? "text-ok" : "text-orange"}>
                    {x.t === "in" ? "+" : "−"}
                    {fmt(A(c, x))}
                  </span>{" "}
                  <span className="text-mut">· {dt(x.d)}</span>
                </td>
                <td className="px-3">
                  <CertPill c={x.c} />
                </td>
                <td className="px-3 text-mut">{countsIn(x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <Note className="p-6 text-center">
            No records match these filters.
          </Note>
        )}
      </div>
    </Workspace>
  )
}

function TraceImpact({ id }: { id: string }) {
  const s = useApp(),
    { c } = derive(s),
    x = s.items.find((i) => i.id === id)
  if (!x || (x.hid && c.fog)) return null
  const base = statsX(c, "safe"),
    without = statsX(
      { ...c, items: c.items.filter((i) => i.id !== id) },
      "safe",
    )
  const delta = base.min - without.min
  const linked = live(c)
    .filter((i) => i.id !== id && districtOf(i) === districtOf(x))
    .slice(0, 5)
  return (
    <>
      <H4>Trace · effect on your figures</H4>
      <KV k={`Cash on ${dt(x.d)} · Safety`} v={fmt(cashX(c, x.d, "safe"))} />
      <KV k="Projected low with this record" v={fmt(base.min)} />
      <KV k="Projected low without it" v={fmt(without.min)} />
      <KV
        k="Contribution to projected low"
        v={(delta >= 0 ? "+" : "") + fmt(delta)}
        tone={delta > 0 ? "ok" : delta < 0 ? "orange" : undefined}
      />
      {!counts(x, "safe") && (
        <Note className="mt-1">
          Not counted in the Safety Path, so it cannot move the projected low
          until it is confirmed.
        </Note>
      )}
      <H4>Linked records · {DISTRICTS[districtOf(x)].n}</H4>
      {linked.map((i) => (
        <button
          key={i.id}
          onClick={() => act.select("evidence", i.id)}
          className="flex w-full justify-between border-b border-line/70 py-1 text-left text-[11.5px] row-hover"
        >
          <span>
            {i.r} · {i.n}
          </span>
          <span className="num text-mut">{dt(i.d)}</span>
        </button>
      ))}
    </>
  )
}

function RecoveryEvidence() {
  const s = useApp(),
    { c } = derive(s)
  return (
    <table className="w-full text-[11.5px]">
      <tbody>
        {RC.map((r) => (
          <tr
            key={r.id}
            className="cursor-pointer border-t border-line/60 first:border-0 row-hover"
            onClick={() => act.nav("recovery", r.id)}
          >
            <td className="px-3 py-1.5 font-bold">
              {r.k} · {r.n}
            </td>
            <td className="px-3 text-mut">{r.evidence}</td>
            <td className="num px-3 text-gold">{sh(r.a * c.k)}</td>
            <td className="px-3">
              <Pill tone={recOk(c, r) ? "gold" : "warn"}>
                {recOk(c, r) ? "Recoverable · not counted" : "Needs review"}
              </Pill>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
