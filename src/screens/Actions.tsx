import { useState } from "react"
import { PP, RC } from "../model/data"
import { fmt, recOk, recValue, sh } from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import {
  Head,
  H4,
  Icon,
  KV,
  Kpi,
  Note,
  Pill,
  Stepper,
  type Tone,
} from "../ui/kit"
import { LIFECYCLE, lifeStage } from "./Recovery"

const TONES: Tone[] = ["mute", "violet", "blue", "cyan", "ok", "gold"]
const ICONS = ["search", "layers", "user", "check", "zap", "outcomes"]

function useRows() {
  const s = useApp(),
    { c } = derive(s)
  return [
    ...RC.map((r) => ({
      id: r.id,
      kind: "Recovery" as const,
      n: r.action + " · " + r.n.split(" · ")[0],
      target: r.n,
      amount: recValue(c, r),
      evidence: r.evidence,
      ok: recOk(c, r),
      stage: lifeStage(s, r.id),
      task: s.TK.find((t) => t.src === r.id),
    })),
    ...PP.map((p) => ({
      id: p.id,
      kind: "Protection" as const,
      n: p.n,
      target: p.n,
      amount: p.v * c.k,
      evidence: p.s,
      ok: true,
      stage: lifeStage(s, p.id),
      task: s.TK.find((t) => t.src === p.id),
    })),
  ]
}

export function Actions() {
  const s = useApp(),
    rows = useRows()
  const [stage, setStage] = useState<number | null>(null)
  const list = rows.filter((r) => stage == null || r.stage === stage)
  const selId =
    s.sel.actions?.replace(/^h/, "") ??
    rows.find((r) => r.stage === 2)?.id ??
    rows[0].id
  const sel = rows.find((r) => r.id === selId) ?? rows[0]
  const running = s.TK.some((t) => t.s === "Running")
  return (
    <Workspace
      id="actions"
      kpis={LIFECYCLE.map((l, i) => {
        const n = rows.filter((r) => r.stage === i).length
        return (
          <Kpi
            key={l}
            icon={ICONS[i]}
            label={l}
            value={n}
            sub={
              i === 2
                ? "need your approval"
                : i === 3
                  ? "ready to execute"
                  : i === 4
                    ? "result not recorded"
                    : i === 5
                      ? "verified"
                      : i === 1
                        ? "in your plan"
                        : "opportunities found"
            }
            tone={TONES[i] === "mute" ? "cyan" : TONES[i]}
            onClick={() => setStage(stage === i ? null : i)}
            active={stage === i}
          />
        )
      })}
      title={
        <span className="flex items-center gap-2">
          <Icon name="actions" size={15} className="text-cyan" />
          Action queue{" "}
          {stage != null && <Pill tone={TONES[stage]}>{LIFECYCLE[stage]}</Pill>}
        </span>
      }
      toolbar={
        <>
          {stage != null && (
            <button className="btn btn-ghost" onClick={() => setStage(null)}>
              <Icon name="x" size={12} />
              All stages
            </button>
          )}
          <button
            className="btn btn-primary"
            onClick={act.executeAll}
            disabled={
              !s.TK.some((t) => t.s === "Approved") || running || s.RPL != null
            }
          >
            <Icon name="zap" size={12} />
            Execute all approved
          </button>
        </>
      }
      rightTitle="Action details"
      right={<Detail r={sel} />}
      bottomTitle="Decision activity"
      bottom={<Activity />}
    >
      <div className="absolute inset-0 overflow-auto">
        <table className="w-full whitespace-nowrap text-[11.5px]">
          <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
            <tr>
              {[
                "Action",
                "Source",
                "Lifecycle",
                "Expected effect",
                "Responsible",
                "Approval",
                "Execution",
                "",
              ].map((h) => (
                <th key={h} className="px-3 py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr
                key={r.id}
                onClick={() => act.select("actions", r.id)}
                className={`cursor-pointer border-t border-line/60 row-hover ${
                  sel.id === r.id ? "row-sel" : ""
                }`}
              >
                <td className="min-w-[260px] whitespace-normal px-3 py-2.5">
                  <b className="block">{r.task?.n ?? r.n}</b>
                  <span className="text-[10.5px] text-mut">{r.target}</span>
                </td>
                <td className="px-3">
                  <Pill tone={r.kind === "Recovery" ? "gold" : "cyan"}>
                    {r.kind}
                  </Pill>
                </td>
                <td className="w-[200px] min-w-[200px] px-3">
                  <MiniLife stage={r.stage} />
                </td>
                <td className="num px-3">
                  {r.kind === "Recovery"
                    ? "+" + sh(r.amount) + " in"
                    : sh(r.amount) + " moved"}
                </td>
                <td className="px-3 text-mut">
                  {r.task?.owner ?? "Asmaa Dawood"}
                </td>
                <td className="px-3">
                  {r.stage >= 3 ? (
                    <Pill tone="cyan">Approved</Pill>
                  ) : r.stage === 2 ? (
                    <Pill tone="blue">Awaiting owner</Pill>
                  ) : (
                    <span className="text-dim">—</span>
                  )}
                </td>
                <td className="px-3">
                  {r.task?.s === "Running" ? (
                    <Pill tone="warn">Running…</Pill>
                  ) : r.stage >= 4 ? (
                    <Pill tone="ok">Executed</Pill>
                  ) : (
                    <span className="text-dim">Not executed</span>
                  )}
                </td>
                <td className="px-3" onClick={(e) => e.stopPropagation()}>
                  <StageButton r={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <Note className="p-6 text-center">No actions in this stage.</Note>
        )}
      </div>
    </Workspace>
  )
}

function MiniLife({ stage }: { stage: number }) {
  return (
    <div
      className="flex items-center gap-1"
      aria-label={"Stage: " + LIFECYCLE[stage]}
    >
      {LIFECYCLE.map((l, i) => (
        <span
          key={l}
          title={l}
          className="h-1.5 flex-1 rounded-full"
          style={{
            background:
              i < stage ? "#2f7bff" : i === stage ? "#22d3ee" : "#17306b",
            boxShadow: i === stage ? "0 0 8px #22d3ee" : undefined,
          }}
        />
      ))}
      <span className="ml-1.5 w-[84px] whitespace-nowrap text-[10.5px] font-bold">
        {LIFECYCLE[stage]}
      </span>
    </div>
  )
}

function StageButton({ r }: { r: ReturnType<typeof useRows>[number] }) {
  const s = useApp(),
    rp = s.RPL != null,
    running = s.TK.some((t) => t.s === "Running")
  if (r.stage === 0)
    return r.ok ? (
      <button className="btn !py-0.5" onClick={() => act.planToggle(r.id)}>
        Prepare
      </button>
    ) : (
      <button className="btn !py-0.5" onClick={() => act.nav("recovery", r.id)}>
        Review
      </button>
    )
  if (r.stage === 1)
    return (
      <button className="btn !py-0.5" onClick={act.handoff} disabled={rp}>
        Send for approval
      </button>
    )
  if (r.stage === 2)
    return (
      <button
        className="btn btn-primary !py-0.5"
        onClick={() => act.approve(r.task!.id)}
        disabled={rp}
      >
        Approve
      </button>
    )
  if (r.stage === 3)
    return (
      <button
        className="btn btn-primary !py-0.5"
        onClick={() => act.execute(r.task!.id)}
        disabled={rp || running}
      >
        {r.task?.s === "Running" ? "Running…" : "Execute"}
      </button>
    )
  if (r.stage === 4)
    return (
      <button
        className="btn !py-0.5"
        onClick={() => act.nav("outcomes", r.task!.id)}
      >
        Record outcome
      </button>
    )
  return (
    <button
      className="btn btn-ghost !py-0.5"
      onClick={() => act.nav("outcomes", r.task!.id)}
    >
      View outcome
    </button>
  )
}

function Detail({ r }: { r: ReturnType<typeof useRows>[number] }) {
  const s = useApp(),
    t = r.task,
    time = (n?: number) =>
      n
        ? new Date(n).toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "—"
  return (
    <>
      <Head
        icon={ICONS[r.stage]}
        kicker={r.kind.toUpperCase() + " · " + LIFECYCLE[r.stage].toUpperCase()}
        title={t?.n ?? r.n}
        color={r.kind === "Recovery" ? "#f5b84b" : "#22d3ee"}
      />
      <div className="mb-3 rounded-lg bg-tile px-2 pb-1 pt-2">
        <Stepper steps={LIFECYCLE.map((l) => ({ l }))} cur={r.stage} compact />
      </div>
      <H4>Intended operation</H4>
      <Note className="!text-ink">
        {t?.w ??
          (r.kind === "Recovery"
            ? "Prepare a message with the invoice reference for your approval."
            : "Prepare a timing request or internal task for your approval.")}
      </Note>
      <KV k="Responsible" v={t?.owner ?? "Asmaa Dawood (owner)"} />
      <KV
        k="Expected effect"
        v={
          t?.e ??
          (r.kind === "Recovery"
            ? "+" + fmt(r.amount) + " if the customer pays"
            : fmt(r.amount) + " moved later")
        }
      />
      <KV
        k="Prerequisites"
        v={
          t?.prereq ??
          (r.ok ? "Include it in your plan" : "Confirm eligibility first")
        }
      />
      <H4>Supporting evidence</H4>
      <Note className="!text-ink">{r.evidence}</Note>
      <H4>Approval & execution</H4>
      <KV k="Prepared" v={time(t?.createdAt)} />
      <KV
        k="Approved"
        v={
          t?.approvedAt
            ? time(t.approvedAt) + " · Asmaa Dawood"
            : "Not approved"
        }
        tone={t?.approvedAt ? "cyan" : undefined}
      />
      <KV
        k="Executed"
        v={
          t?.executedAt
            ? time(t.executedAt)
            : t?.s === "Running"
              ? "Running…"
              : "Not executed"
        }
        tone={t?.executedAt ? "ok" : undefined}
      />
      {t?.executedAt && (
        <KV
          k="Projected low at execution"
          v={fmt(t.before!) + " → " + fmt(t.after!)}
        />
      )}
      <KV
        k="Outcome"
        v={
          t?.o
            ? t.res
            : t?.executedAt
              ? "Not yet achieved: no real result recorded"
              : "—"
        }
        tone={t?.o ? "gold" : undefined}
      />
      <div className="mt-2 rounded-lg border border-line bg-[#071027] px-2.5 py-2 text-[11px] text-mut">
        <b className="text-ink">Prepared ≠ Approved ≠ Executed ≠ Achieved.</b>{" "}
        Execution re-checks the approved action before it changes data. A
        recovery executes as a <i>likely</i> item; it becomes committed only
        when the payment is recorded in Outcomes.
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <StageButton r={r} />
        {r.stage >= 4 && (
          <button
            className="btn"
            onClick={() => act.nav("world", t?.add?.id ?? t?.item)}
          >
            Show in Cash World
          </button>
        )}
      </div>
      {s.RPL != null && (
        <Note className="mt-2 text-violet">
          Approvals and execution are paused during replay.
        </Note>
      )}
    </>
  )
}

function Activity() {
  const s = useApp(),
    R = s.RUNS.filter((r) => /Plan|Action|Outcome/.test(r.type))
      .slice()
      .reverse()
  if (!R.length)
    return (
      <Note className="px-3 py-3">
        No decisions yet. Prepare an opportunity and send it for approval.
      </Note>
    )
  return (
    <table className="w-full text-[11.5px]">
      <tbody>
        {R.map((r) => (
          <tr key={r.id} className="border-t border-line/60 first:border-0">
            <td className="num px-3 py-1.5 text-mut">
              {new Date(r.at).toLocaleTimeString("en-GB")}
            </td>
            <td className="px-3">
              <Pill
                tone={
                  r.type === "Action executed"
                    ? "ok"
                    : r.type === "Action approved"
                      ? "cyan"
                      : r.type === "Outcome recorded"
                        ? "gold"
                        : "violet"
                }
              >
                {r.type}
              </Pill>
            </td>
            <td className="px-3">{r.note}</td>
            <td className="px-3 text-mut">{r.actor}</td>
            <td className="px-3">
              <button
                className="btn !py-0.5"
                onClick={() => act.nav("audit", String(r.id))}
              >
                Run #{r.id}
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
