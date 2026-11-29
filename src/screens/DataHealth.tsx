import { A, type Finding, dt, fmt, live, sh } from "../model/engine"
import { derive } from "../model/derive"
import { act, openFindings, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { Bar, Head, H4, Icon, KV, Kpi, Note, Pill, type Tone } from "../ui/kit"

const SEV: Record<Finding["severity"], Tone> = {
  critical: "red",
  high: "orange",
  medium: "warn",
  low: "mute",
}
const KIND: Record<Finding["kind"], { l: string, icon: string, tone: Tone }> = {
  missing: { l: "Missing", icon: "alert", tone: "red" },
  unconfirmed: { l: "Unconfirmed", icon: "clock", tone: "warn" },
  uncertain: { l: "Uncertain", icon: "info", tone: "violet" },
  stale: { l: "Stale", icon: "refresh", tone: "orange" },
  optional: { l: "Optional", icon: "upload", tone: "mute" },
}

export function DataHealth() {
  const s = useApp(),
    { c } = derive(s)
  const F = openFindings(s),
    open = F.filter((f) => f.kind !== "optional")
  const sel = F.find((f) => f.id === s.sel.health) ?? F[0]
  const maxImp = Math.max(1, ...F.map((f) => Math.abs(f.impact ?? 0)))
  const unconf = live(c)
    .filter((x) => x.t === "in" && x.c !== "committed")
    .reduce((a, x) => a + A(c, x), 0)
  const changes = s.RUNS.filter((r) => r.type === "Data change")
    .slice(-8)
    .reverse()
  return (
    <Workspace
      id="health"
      kpis={
        <>
          <Kpi
            icon="health"
            label="Open findings"
            value={open.length}
            sub="that can affect decisions"
            tone={open.length ? "warn" : "ok"}
          />
          <Kpi
            icon="alert"
            label="Critical"
            value={open.filter((f) => f.severity === "critical").length}
            sub={c.fog ? "Taxes & loans unknown" : "None"}
            tone="red"
          />
          <Kpi
            icon="low"
            label="Projected low at stake"
            value={sh(open.reduce((a, f) => a + Math.abs(f.impact ?? 0), 0))}
            sub="sum of measurable impacts"
            tone="orange"
          />
          <Kpi
            icon="clock"
            label="Stale records"
            value={open.filter((f) => f.kind === "stale").length}
            sub="evidence not current"
            tone="warn"
          />
          <Kpi
            icon="coins"
            label="Unconfirmed money in"
            value={sh(unconf)}
            sub="excluded from Safety Path"
            tone="violet"
          />
          <Kpi
            icon="refresh"
            label="Last data change"
            value={
              changes[0]
                ? new Date(changes[0].at).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "—"
            }
            sub={changes[0]?.note ?? "No changes this session"}
            tone="blue"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="health" size={15} className="text-cyan" />
          Issues ranked by decision impact
        </span>
      }
      toolbar={
        <span className="text-[10.5px] text-mut">
          Ranked by severity, then by how far each issue can move your projected
          low
        </span>
      }
      rightTitle="Explanation"
      right={
        s.dhs === "csv" ? (
          <CsvPreview />
        ) : sel ? (
          <Explain f={sel} />
        ) : (
          <Note>No findings. Your data is complete for decisions.</Note>
        )
      }
      bottomTitle="Recent data changes"
      bottom={
        changes.length ? (
          <table className="w-full text-[11.5px]">
            <tbody>
              {changes.map((r) => (
                <tr
                  key={r.id}
                  className="border-t border-line/60 first:border-0"
                >
                  <td className="num px-3 py-1.5 text-mut">
                    {new Date(r.at).toLocaleTimeString("en-GB")}
                  </td>
                  <td className="px-3 font-bold">Run #{r.id}</td>
                  <td className="px-3">{r.note}</td>
                  <td className="num px-3 text-mut">
                    low {r.prevMin != null ? fmt(r.prevMin) : "—"} →{" "}
                    <b className="text-ink">{fmt(r.min)}</b>
                  </td>
                  <td className="px-3">
                    <button
                      className="btn !py-0.5"
                      onClick={() => act.nav("audit", String(r.id))}
                    >
                      Audit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Note className="px-3 py-3">
            No data changes yet. Resolving a finding records a change with its
            before-and-after effect.
          </Note>
        )
      }
      centerClass="flex flex-col"
    >
      <div className="grid shrink-0 grid-cols-5 gap-2 border-b border-line p-2.5">
        {(Object.keys(KIND) as Finding["kind"][]).map((k) => {
          const n = F.filter((f) => f.kind === k).length
          return (
            <div
              key={k}
              className="rounded-lg border border-line bg-tile/70 px-2.5 py-2"
            >
              <div
                className="flex items-center gap-1.5 text-[10.5px] font-bold"
                style={{ color: n ? undefined : "#5d7099" }}
              >
                <Icon name={KIND[k].icon} size={13} />
                {KIND[k].l}
              </div>
              <div className="num text-[18px] font-extrabold">{n}</div>
            </div>
          )
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {F.map((f, i) => (
          <div
            key={f.id}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter") act.select("health", f.id)
            }}
            onClick={() => {
              act.fix("csvx")
              act.select("health", f.id)
            }}
            className={`grid w-full cursor-pointer grid-cols-[28px_1fr_170px_auto] items-center gap-3 border-b border-line/60 px-3 py-2.5 text-left row-hover ${
              sel?.id === f.id ? "row-sel" : ""
            }`}
          >
            <span className="num grid size-6 place-items-center rounded-md bg-tile-2 text-[11px] font-extrabold text-mut">
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <Pill tone={SEV[f.severity]}>{f.severity}</Pill>
                <Pill tone={KIND[f.kind].tone}>{KIND[f.kind].l}</Pill>
                <b className="truncate text-[12.5px]">{f.title}</b>
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-mut">
                {f.why}
              </span>
            </span>
            <span>
              <span className="flex justify-between text-[10.5px]">
                <span className="text-mut">Impact on low</span>
                <b className="num">
                  {f.impact == null
                    ? "Unknown"
                    : f.impact === 0
                      ? "—"
                      : (f.impact > 0 ? "+" : "") + sh(f.impact)}
                </b>
              </span>
              <Bar
                pct={
                  f.impact == null ? 100 : (Math.abs(f.impact) / maxImp) * 100
                }
                tone={f.impact == null ? "red" : SEV[f.severity]}
                className="mt-1"
              />
            </span>
            <button
              className="btn"
              onClick={(e) => {
                e.stopPropagation()
                act.fix(f.fix)
              }}
              disabled={s.RPL != null}
            >
              {f.fixLabel}
            </button>
          </div>
        ))}
        {!F.length && (
          <Note className="p-6 text-center">
            No findings. Every record is current and confirmed.
          </Note>
        )}
      </div>
    </Workspace>
  )
}

function Explain({ f }: { f: Finding }) {
  const s = useApp()
  return (
    <>
      <Head
        icon={KIND[f.kind].icon}
        kicker={`${f.severity.toUpperCase()} · ${KIND[f.kind].l.toUpperCase()}`}
        title={f.title}
        color={
          f.severity === "critical"
            ? "#ff5a5f"
            : f.severity === "high"
              ? "#ff9a3c"
              : f.severity === "medium"
                ? "#f5d34a"
                : "#8ea3cb"
        }
      />
      {s.chg && (
        <div className="mb-2 rounded-lg bg-tile px-2.5 py-2">
          <div className="text-[10.5px] text-mut">Change summary</div>
          <b className="text-[12px]">{s.chg}</b>
        </div>
      )}
      <H4>What is wrong</H4>
      <Note className="!text-ink">{f.what}</Note>
      <H4>Why it matters</H4>
      <Note className="!text-ink">{f.why}</Note>
      <H4>What it affects</H4>
      <Note className="!text-ink">{f.affects}</Note>
      <H4>What would resolve it</H4>
      <Note className="!text-ink">{f.resolve}</Note>
      <H4>Measured impact</H4>
      <KV
        k="Change in projected low if resolved"
        v={
          f.impact == null
            ? "Cannot be estimated yet"
            : f.impact === 0
              ? "None (completeness only)"
              : (f.impact > 0 ? "+" : "") + fmt(f.impact)
        }
        tone={f.impact == null ? "red" : undefined}
      />
      {f.item && (
        <KV
          k="Record"
          v={
            <button
              className="text-cyan hover:underline"
              onClick={() => act.nav("evidence", f.item!)}
            >
              Open evidence
            </button>
          }
        />
      )}
      <div className="mt-3 flex gap-1.5">
        <button
          className="btn btn-primary"
          onClick={() => act.fix(f.fix)}
          disabled={s.RPL != null}
        >
          {f.fixLabel}
        </button>
      </div>
      <Note className="mt-2">
        Resolving records an audited data change. Thirvive never confirms
        anything on your behalf.
      </Note>
    </>
  )
}

function CsvPreview() {
  return (
    <>
      <Head
        icon="upload"
        kicker="IMPORT PREVIEW"
        title="sample-invoices.csv"
        color="#2f7bff"
      />
      <table className="w-full text-[11.5px]">
        <thead className="text-left text-[10px] uppercase text-dim">
          <tr>
            <th className="py-1">Row</th>
            <th>Amount</th>
            <th>Due</th>
            <th>Becomes</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Bakery wholesale", "14,000", dt(16), "Money in · likely", "ok"],
            ["Packaging supplier", "6,000", dt(18), "Money out", "ok"],
            ["Corporate catering", "9,500", "none", "Held: no date", "warn"],
          ].map((r) => (
            <tr key={r[0]} className="border-t border-line/60">
              <td className="py-1.5">{r[0]}</td>
              <td className="num">{r[1]}</td>
              <td>{r[2]}</td>
              <td>
                <Pill tone={r[4] as Tone}>{r[3]}</Pill>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Note className="mt-2">
        Upload alone changes nothing. Ready rows become records only when you
        approve. Held rows stay outside your Cash Path.
      </Note>
      <div className="mt-2.5 flex gap-1.5">
        <button className="btn btn-primary" onClick={() => act.fix("csvgo")}>
          Import 2 ready records
        </button>
        <button className="btn" onClick={() => act.fix("csvx")}>
          Cancel
        </button>
      </div>
    </>
  )
}
