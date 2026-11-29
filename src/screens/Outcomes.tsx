import { fmt, sh } from "../model/engine"
import { type Task, act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { Empty, Head, H4, Icon, KV, Kpi, Note, Pill, Stepper } from "../ui/kit"

const t2 = (n?: number) =>
  n
    ? new Date(n).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "—"

export function Outcomes() {
  const s = useApp()
  const T = s.TK.filter(
    (t) =>
      t.s === "Executed" ||
      t.s === "Running" ||
      t.s === "Approved" ||
      t.s === "Draft",
  )
  const ex = s.TK.filter((t) => t.s === "Executed"),
    ver = ex.filter((t) => t.o)
  const rec = ex.filter((t) => t.add),
    recPlanned = rec.reduce((a, t) => a + t.planned, 0),
    recActual = rec.filter((t) => t.o).reduce((a, t) => a + (t.actual ?? 0), 0)
  const recPlannedVerified = rec
    .filter((t) => t.o)
    .reduce((a, t) => a + t.planned, 0)
  const sel = s.TK.find((t) => t.id === s.sel.outcomes) ?? ex[0] ?? s.TK[0]
  const shifts = ex.filter((t) => !t.add && t.o)
  return (
    <Workspace
      id="outcomes"
      kpis={
        <>
          <Kpi
            icon="zap"
            label="Decisions executed"
            value={ex.length}
            sub={s.TK.length - ex.length + " still in progress"}
            tone="ok"
          />
          <Kpi
            icon="outcomes"
            label="Outcomes verified"
            value={ver.length + " / " + ex.length}
            sub="real results recorded"
            tone="gold"
          />
          <Kpi
            icon="coins"
            label="Expected recovery"
            value={sh(recPlanned)}
            sub="from executed recovery actions"
            tone="cyan"
          />
          <Kpi
            icon="wallet"
            label="Realised cash received"
            value={sh(recActual)}
            sub="recorded as received"
            tone="ok"
          />
          <Kpi
            icon="low"
            label="Gap vs plan"
            value={sh(recPlannedVerified - recActual)}
            sub={
              recPlannedVerified
                ? Math.round((recActual / recPlannedVerified) * 100) +
                  "% realised"
                : "no verified recoveries"
            }
            tone="orange"
          />
          <Kpi
            icon="clock"
            label="Timing accuracy"
            value={
              shifts.length
                ? Math.round(
                    (shifts.reduce((a, t) => a + (t.actual ?? 0), 0) /
                      shifts.reduce((a, t) => a + (t.shift ?? 1), 0)) *
                      100,
                  ) + "%"
                : "—"
            }
            sub="actual vs planned delay"
            tone="violet"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="outcomes" size={15} className="text-cyan" />
          Planned vs actual
        </span>
      }
      toolbar={
        s.LR < 1 ? (
          <Pill tone="gold">
            Learned: future recoveries discounted to {Math.round(s.LR * 100)}%
          </Pill>
        ) : undefined
      }
      rightTitle="Decision trace"
      right={sel ? <Trace t={sel} /> : <Note>Nothing to trace yet.</Note>}
      bottomTitle="From decision to verified result"
      bottom={<Timeline />}
    >
      {!T.length ? (
        <div className="absolute inset-0 grid place-items-center">
          <Empty icon="outcomes" title="Nothing executed yet">
            Approve and execute an action, then record what really happened.
            Executed means the action ran; achieved means the money really
            moved.
            <div className="mt-3">
              <button
                className="btn btn-primary"
                onClick={() => act.nav("actions")}
              >
                Open Actions
              </button>
            </div>
          </Empty>
        </div>
      ) : (
        <div className="absolute inset-0 overflow-auto p-3">
          <div className="flex flex-col gap-2">
            {T.map((t) => (
              <Row
                key={t.id}
                t={t}
                on={sel?.id === t.id}
                max={Math.max(...T.map((q) => q.planned))}
              />
            ))}
          </div>
          <Note className="mt-3">
            Outcomes are measured against the pre-action baseline frozen at
            execution. Recording a result here is simulated in this prototype:
            recoveries land at 80% and timing changes at two-thirds of plan.
          </Note>
        </div>
      )}
    </Workspace>
  )
}

function Row({ t, on, max }: { t: Task, on: boolean, max: number }) {
  const rec = !!t.add,
    planned = rec ? t.planned : (t.shift ?? 0),
    actual = t.o ? (t.actual ?? 0) : null,
    mx = rec ? max : 30
  return (
    <button
      onClick={() => act.select("outcomes", t.id)}
      className={`grid grid-cols-[minmax(180px,1.2fr)_2fr_auto] items-center gap-4 rounded-lg border px-3 py-2.5 text-left transition ${
        on
          ? "border-cyan bg-[#0c3f52]/25"
          : "border-line bg-tile/40 hover:border-line-2"
      }`}
    >
      <span className="min-w-0">
        <b className="block truncate text-[12.5px]">{t.n}</b>
        <span className="text-[10.5px] text-mut">
          {rec ? "Recovery · amount" : "Protection · timing"}
        </span>
      </span>
      <span className="flex flex-col gap-1">
        <span className="flex items-center gap-2 text-[10.5px]">
          <span className="w-12 text-mut">Planned</span>
          <span
            className="h-2.5 rounded-sm bg-[#2f7bff]"
            style={{ width: (planned / mx) * 100 + "%" }}
          />
          <b className="num">{rec ? sh(planned) : planned + "d"}</b>
        </span>
        <span className="flex items-center gap-2 text-[10.5px]">
          <span className="w-12 text-mut">Actual</span>
          {actual != null ? (
            <>
              <span
                className="h-2.5 rounded-sm bg-[#38f0a8]"
                style={{ width: (actual / mx) * 100 + "%" }}
              />
              <b className="num">{rec ? sh(actual) : actual + "d"}</b>
            </>
          ) : (
            <span className="text-dim">
              {t.s === "Executed" ? "awaiting real result" : "not executed"}
            </span>
          )}
        </span>
      </span>
      <span className="text-right">
        <Pill
          tone={
            t.o
              ? "gold"
              : t.s === "Executed"
                ? "ok"
                : t.s === "Running"
                  ? "warn"
                  : "blue"
          }
        >
          {t.o
            ? "Verified"
            : t.s === "Executed"
              ? "Executed · not achieved"
              : t.s === "Draft"
                ? "Awaiting owner"
                : t.s}
        </Pill>
        {actual != null && (
          <span
            className={`num mt-1 block text-[11px] font-bold ${
              actual < planned ? "text-orange" : "text-ok"
            }`}
          >
            {rec
              ? (actual - planned >= 0 ? "+" : "−") +
                fmt(Math.abs(actual - planned))
              : actual - planned + " days"}
          </span>
        )}
      </span>
    </button>
  )
}

function Trace({ t }: { t: Task }) {
  const s = useApp()
  const stage = t.o
    ? 3
    : t.s === "Executed"
      ? 2
      : t.s === "Approved" || t.s === "Running"
        ? 1
        : 0
  const plan = s.RUNS.find(
    (r) => r.type === "Plan saved" && r.affected.includes(t.src),
  )
  return (
    <>
      <Head
        icon="outcomes"
        kicker={t.add ? "RECOVERY DECISION" : "PROTECTION DECISION"}
        title={t.n}
        color="#f5b84b"
      />
      <div className="mb-3 rounded-lg bg-tile px-2 pb-1 pt-2">
        <Stepper
          steps={[
            { l: "Planned", s: t2(t.createdAt) },
            { l: "Approved", s: t2(t.approvedAt) },
            { l: "Executed", s: t2(t.executedAt) },
            { l: "Verified", s: t2(t.outcomeAt) },
          ]}
          cur={stage + (t.o ? 1 : 0)}
          compact
        />
      </div>
      <H4>Plan</H4>
      <KV k="Saved in" v={plan ? "Run #" + plan.id : "—"} />
      <KV k="Expected effect" v={t.e} />
      <KV
        k="Planned"
        v={t.add ? fmt(t.planned) : (t.shift ?? 0) + " days later"}
      />
      <H4>Action history</H4>
      <KV k="Approved by" v={t.approvedAt ? "Asmaa Dawood" : "Not yet"} />
      <KV
        k="Executed"
        v={
          t.executedAt
            ? new Date(t.executedAt).toLocaleString("en-GB")
            : "Not yet"
        }
      />
      {t.before != null && (
        <KV
          k="Projected low at execution"
          v={fmt(t.before) + " → " + fmt(t.after!)}
        />
      )}
      <H4>Actual outcome</H4>
      {t.o ? (
        <>
          <KV k="Result" v={t.res} tone="gold" />
          {t.add && (
            <KV
              k="Remaining"
              v={fmt(t.planned - (t.actual ?? 0))}
              tone="orange"
            />
          )}
          <Note className="mt-1">
            {t.add
              ? "The received amount is now a committed, source-linked item; the remainder is not assumed."
              : "The item now sits on its actual date."}
          </Note>
        </>
      ) : t.s === "Executed" ? (
        <>
          <Note>Executed. Not yet achieved: no real result recorded.</Note>
          <button
            className="btn btn-primary mt-2"
            onClick={() => act.recordOutcome(t.id)}
            disabled={s.RPL != null}
          >
            Record real result (simulated)
          </button>
        </>
      ) : (
        <Note>
          This decision has not been executed, so there is no outcome to verify.{" "}
          <button
            className="text-cyan hover:underline"
            onClick={() => act.nav("actions", t.id)}
          >
            Open in Actions
          </button>
        </Note>
      )}
      <div className="mt-2.5">
        <button
          className="btn"
          onClick={() => act.nav("world", t.add?.id ?? t.item)}
          disabled={!s.items.some((x) => x.id === (t.add?.id ?? t.item))}
        >
          Show in Cash World
        </button>
      </div>
    </>
  )
}

function Timeline() {
  const s = useApp()
  if (!s.TK.length)
    return (
      <Note className="px-3 py-3">
        Decisions appear here as they move from plan to verified result.
      </Note>
    )
  return (
    <div className="divide-y divide-line/60">
      {s.TK.map((t) => (
        <button
          key={t.id}
          onClick={() => act.select("outcomes", t.id)}
          className="grid w-full grid-cols-[220px_1fr] items-center gap-4 px-3 py-2 text-left row-hover"
        >
          <span className="truncate text-[11.5px] font-bold">{t.n}</span>
          <Stepper
            steps={[
              { l: "Planned", s: t2(t.createdAt) },
              { l: "Approved", s: t2(t.approvedAt) },
              { l: "Executed", s: t2(t.executedAt) },
              { l: "Verified", s: t2(t.outcomeAt) },
            ]}
            cur={t.o ? 4 : t.s === "Executed" ? 3 : t.s === "Draft" ? 1 : 2}
            compact
          />
        </button>
      ))}
    </div>
  )
}
