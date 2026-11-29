import { useState } from "react"
import { dt, fmt } from "../model/engine"
import { type Run, act, useApp, verifyRun } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { Head, H4, Icon, KV, Kpi, Note, Pill, Tabs, type Tone } from "../ui/kit"

const TYPE_TONE: Record<string, Tone> = {
  Baseline: "mute",
  "Data change": "blue",
  "Plan saved": "violet",
  "Action approved": "cyan",
  "Action executed": "ok",
  "Outcome recorded": "gold",
  "Scenario run": "orange",
}
const TYPE_ICON: Record<string, string> = {
  Baseline: "flag",
  "Data change": "database",
  "Plan saved": "layers",
  "Action approved": "check",
  "Action executed": "zap",
  "Outcome recorded": "outcomes",
  "Scenario run": "scenarios",
}

export function Audit() {
  const s = useApp()
  const [f, setF] = useState("all")
  const runs = s.RUNS.slice()
    .reverse()
    .filter(
      (r) =>
        f === "all" ||
        (f === "data"
          ? r.type === "Data change" || r.type === "Baseline"
          : f === "decisions"
            ? /Plan|Action|Outcome/.test(r.type)
            : r.type === "Scenario run"),
    )
  const sel =
    s.RUNS.find((r) => String(r.id) === s.sel.audit) ??
    s.RUNS[s.RUNS.length - 1]
  const ok = s.RUNS.filter(verifyRun).length
  return (
    <Workspace
      id="audit"
      kpis={
        <>
          <Kpi
            icon="audit"
            label="Recorded runs"
            value={s.RUNS.length}
            sub="every change, plan and decision"
          />
          <Kpi
            icon="hash"
            label="Integrity"
            value={ok + " / " + s.RUNS.length}
            sub="hashes verified"
            tone={ok === s.RUNS.length ? "ok" : "red"}
          />
          <Kpi
            icon="database"
            label="Data changes"
            value={s.RUNS.filter((r) => r.type === "Data change").length}
            sub="imports, confirmations, reviews"
            tone="blue"
          />
          <Kpi
            icon="check"
            label="Approvals"
            value={s.RUNS.filter((r) => r.type === "Action approved").length}
            sub="by the owner"
            tone="cyan"
          />
          <Kpi
            icon="zap"
            label="Executions"
            value={s.RUNS.filter((r) => r.type === "Action executed").length}
            sub="actions that ran"
            tone="ok"
          />
          <Kpi
            icon="outcomes"
            label="Outcomes"
            value={s.RUNS.filter((r) => r.type === "Outcome recorded").length}
            sub="verified results"
            tone="gold"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="audit" size={15} className="text-cyan" />
          Decision history
        </span>
      }
      toolbar={
        <Tabs
          value={f}
          onChange={setF}
          items={[
            { v: "all", l: "All" },
            { v: "data", l: "Data" },
            { v: "decisions", l: "Decisions" },
            { v: "scenarios", l: "Scenarios" },
          ]}
        />
      }
      rightTitle="Run details"
      right={sel ? <RunDetail r={sel} /> : null}
      bottomTitle="Projected low across runs"
      bottom={<RunStrip />}
    >
      <div className="absolute inset-0 overflow-auto px-3 py-2">
        <ol className="relative ml-3 border-l border-line-2">
          {runs.map((r) => (
            <li key={r.id} className="relative pl-5">
              <span
                className="absolute -left-[9px] top-3 grid size-[17px] place-items-center rounded-full border border-line-2 bg-deep"
                style={{
                  color: `var(--color-${
                    TYPE_TONE[r.type] === "mute"
                      ? "mut"
                      : (TYPE_TONE[r.type] ?? "cyan")
                  })`,
                }}
              >
                <Icon
                  name={TYPE_ICON[r.type] ?? "info"}
                  size={10}
                  stroke={2.6}
                />
              </span>
              <button
                onClick={() => act.select("audit", String(r.id))}
                className={`my-1 grid w-full grid-cols-[1fr_auto] items-center gap-3 rounded-lg px-3 py-2 text-left row-hover ${
                  sel?.id === r.id ? "row-sel" : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <b className="text-[12.5px]">Run #{r.id}</b>
                    <Pill tone={TYPE_TONE[r.type] ?? "mute"}>{r.type}</Pill>
                    {s.RPL === r.id && <Pill tone="violet">Replaying</Pill>}
                  </span>
                  <span className="block truncate text-[11.5px] text-mut">
                    {r.note} · {r.actor}
                  </span>
                </span>
                <span className="text-right text-[11px]">
                  <span className="num block text-mut">
                    {new Date(r.at).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                  <span className="num block">
                    low <b>{fmt(r.min)}</b>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </Workspace>
  )
}

function RunDetail({ r }: { r: Run }) {
  const s = useApp(),
    v = verifyRun(r),
    live = s.RPL === r.id
  return (
    <>
      <Head
        icon={TYPE_ICON[r.type] ?? "info"}
        kicker={"RUN #" + r.id + " · " + r.type.toUpperCase()}
        title={r.note}
        color="#22d3ee"
      />
      <KV k="Timestamp" v={new Date(r.at).toLocaleString("en-GB")} />
      <KV k="Actor" v={r.actor} />
      <KV
        k="Source"
        v={
          r.actor === "Thirvive engine"
            ? "System"
            : r.type === "Data change"
              ? "Owner input / import"
              : "Owner decision"
        }
      />
      <KV k="Timeline day" v={r.day ? dt(r.day) : "Today"} />
      <H4>State change</H4>
      <KV
        k="Prior projected low"
        v={r.prevMin != null ? fmt(r.prevMin) : "—"}
      />
      <KV
        k="New projected low"
        v={fmt(r.min)}
        tone={
          r.prevMin != null && r.min < r.prevMin
            ? "orange"
            : r.prevMin != null && r.min > r.prevMin
              ? "ok"
              : undefined
        }
      />
      <KV
        k="Prior first pressure"
        v={r.prevDip == null ? "—" : r.prevDip >= 0 ? dt(r.prevDip) : "None"}
      />
      <KV k="New first pressure" v={r.dip >= 0 ? dt(r.dip) : "None"} />
      <KV k="Taxes & loans" v={r.fog ? "Not yet added" : "Added"} />
      <H4>Affected objects</H4>
      {r.affected.length ? (
        <div className="flex flex-wrap gap-1">
          {r.affected.map((a) => (
            <button
              key={a}
              onClick={() => {
                const it = s.items.find((x) => x.id === a)
                if (it) act.nav("evidence", a)
              }}
            >
              <Pill tone="blue">{s.items.find((x) => x.id === a)?.r ?? a}</Pill>
            </button>
          ))}
        </div>
      ) : (
        <Note>Whole data set ({r.its.length} records).</Note>
      )}
      <H4>Reproducibility</H4>
      <div className="rounded-lg bg-tile px-2.5 py-2 font-mono text-[11px]">
        hash {r.hash}{" "}
        <span className={v ? "text-ok" : "text-red"}>
          {v ? "✓ verified" : "✗ mismatch"}
        </span>
        <div className="text-mut">{r.its.length} records snapshotted</div>
      </div>
      <div className="mt-2.5 flex gap-1.5">
        {live ? (
          <button className="btn btn-primary" onClick={act.returnLive}>
            Return to live
          </button>
        ) : (
          <button className="btn btn-primary" onClick={() => act.replay(r.id)}>
            <Icon name="audit" size={12} />
            Replay this run
          </button>
        )}
        {live && (
          <button className="btn" onClick={() => act.nav("world")}>
            View in Cash World
          </button>
        )}
      </div>
      <Note className="mt-2">
        Replay restores exactly what Thirvive believed at that moment. Nothing
        you see in replay changes live data.
      </Note>
    </>
  )
}

function RunStrip() {
  const s = useApp(),
    R = s.RUNS
  const mn = Math.min(...R.map((r) => r.min)),
    mx = Math.max(...R.map((r) => r.min)),
    Hh = 64
  return (
    <div className="flex h-[96px] items-end gap-1 overflow-x-auto px-3 pb-2 pt-3">
      {R.map((r) => {
        const hgt = 8 + ((r.min - mn) / (mx - mn || 1)) * Hh
        return (
          <button
            key={r.id}
            onClick={() => act.select("audit", String(r.id))}
            title={`Run #${r.id} · ${r.type} · low ${fmt(r.min)}`}
            className="group flex w-9 shrink-0 flex-col items-center gap-1"
          >
            <span
              className="w-5 rounded-t"
              style={{
                height: hgt,
                background:
                  String(r.id) === s.sel.audit
                    ? "#22d3ee"
                    : r.min < 0
                      ? "#ff5a5f"
                      : "#2f7bff",
                opacity: 0.85,
              }}
            />
            <span className="num text-[9.5px] text-mut group-hover:text-ink">
              #{r.id}
            </span>
          </button>
        )
      })}
    </div>
  )
}
