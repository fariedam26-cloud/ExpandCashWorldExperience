import { RC, type Recovery as Rec } from "../model/data"
import {
  dt,
  fmt,
  planOverrides,
  recOk,
  recValue,
  sh,
  statsX,
  wkn,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import {
  Bar,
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

export const LIFECYCLE = [
  "Detected",
  "Prepared",
  "Awaiting owner",
  "Approved",
  "Executed",
  "Outcome",
]
export function lifeStage(s: ReturnType<typeof useApp>, id: string) {
  const t = s.TK.find((q) => q.src === id)
  if (t)
    return t.o
      ? 5
      : t.s === "Executed"
        ? 4
        : t.s === "Approved" || t.s === "Running"
          ? 3
          : 2
  return s.PL[id] ? 1 : 0
}
const stageTone: Tone[] = ["mute", "violet", "blue", "cyan", "ok", "gold"]

export function Recovery() {
  const s = useApp(),
    D = derive(s),
    { c } = D
  const urg = (r: Rec) =>
    Math.max(0.3, 1 - Math.abs(r.d - Math.max(0, D.baseSafe.dip)) / 60)
  const score = (r: Rec) =>
    recValue(c, r) * r.feasibility * urg(r) * (recOk(c, r) ? 1 : 0.5)
  const ranked = RC.slice().sort((a, b) => score(b) - score(a))
  const sel = RC.find((r) => r.id === s.sel.recovery) ?? ranked[0]
  const ok = RC.filter((r) => recOk(c, r)),
    n = Object.keys(s.PL).filter((k) => s.PL[k]).length
  const po = planOverrides(c, s.PL),
    b = statsX(c, "safe"),
    a = statsX(c, "safe", po.o, po.add)
  const dp = (v: number) => (v >= 0 ? "Wk " + wkn(v) + " · " + dt(v) : "none")
  return (
    <Workspace
      id="recovery"
      kpis={
        <>
          <Kpi
            icon="coins"
            label="Recoverable now"
            value={fmt(ok.reduce((q, r) => q + recValue(c, r), 0))}
            sub="not counted until real"
            tone="gold"
          />
          <Kpi
            icon="clock"
            label="Needs review"
            value={fmt(
              RC.filter((r) => !recOk(c, r)).reduce(
                (q, r) => q + recValue(c, r),
                0,
              ),
            )}
            sub="unconfirmed eligibility"
            tone="warn"
          />
          <Kpi
            icon="flag"
            label="Opportunities"
            value={RC.length}
            sub={RC.filter((r) => s.PL[r.id]).length + " in your plan"}
            tone="blue"
          />
          <Kpi
            icon="low"
            label="Projected low with plan"
            value={fmt(a.min)}
            delta={
              n
                ? (a.min - b.min >= 0 ? "+" : "") + sh(a.min - b.min)
                : undefined
            }
            sub={"now " + fmt(b.min) + " · preview only"}
            tone={a.min < D.buf ? "orange" : "ok"}
          />
          <Kpi
            icon="outcomes"
            label="Realisation rate"
            value={Math.round(s.LR * 100) + "%"}
            sub={
              s.RS.length
                ? "learned from " + s.RS.length + " outcome(s)"
                : "no outcomes yet"
            }
            tone="cyan"
          />
          <Kpi
            icon="actions"
            label="In actions"
            value={s.TK.filter((t) => t.src.startsWith("r")).length}
            sub="handed off for approval"
            tone="violet"
            onClick={() => act.nav("actions")}
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="recovery" size={15} className="text-gold" />
          Recovery opportunities · prioritised
        </span>
      }
      toolbar={
        <span className="text-[10.5px] text-mut">
          Priority = amount × feasibility × timing, halved while eligibility is
          unconfirmed
        </span>
      }
      rightTitle="Opportunity"
      right={<OppDetail r={sel} />}
      bottomTitle="Recovery pipeline"
      bottom={<Pipeline />}
      centerClass="flex flex-col"
    >
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full whitespace-nowrap text-[11.5px]">
          <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
            <tr>
              {[
                "#",
                "Type",
                "Opportunity",
                "Amount",
                "Expected",
                "Evidence",
                "Feasibility",
                "Priority",
                "Stage",
                "",
              ].map((h) => (
                <th key={h} className="px-3 py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranked.map((r, i) => {
              const st = lifeStage(s, r.id),
                okr = recOk(c, r)
              return (
                <tr
                  key={r.id}
                  onClick={() => act.select("recovery", r.id)}
                  className={`cursor-pointer border-t border-line/60 row-hover ${
                    sel.id === r.id ? "row-sel" : ""
                  }`}
                >
                  <td className="num px-3 py-2.5 font-extrabold text-mut">
                    {i + 1}
                  </td>
                  <td className="px-3">
                    <Pill
                      tone={
                        r.k === "Collect"
                          ? "gold"
                          : r.k === "Deposit"
                            ? "cyan"
                            : "violet"
                      }
                    >
                      {r.k}
                    </Pill>
                  </td>
                  <td className="min-w-[230px] whitespace-normal px-3">
                    <b className="block">{r.n}</b>
                    <span className="text-[10.5px] text-mut">{r.s}</span>
                  </td>
                  <td className="num px-3 font-bold text-gold">
                    {fmt(recValue(c, r))}
                  </td>
                  <td className="px-3 text-mut">
                    {dt(r.d)} · wk {wkn(r.d)}
                  </td>
                  <td
                    className="max-w-[200px] truncate px-3 text-mut"
                    title={r.evidence}
                  >
                    {r.evidence}
                  </td>
                  <td className="w-24 px-3">
                    <Bar
                      pct={r.feasibility * 100}
                      tone={r.feasibility > 0.75 ? "ok" : "warn"}
                    />
                    <span className="text-[10px] text-mut">
                      {Math.round(r.feasibility * 100)}%
                    </span>
                  </td>
                  <td className="num px-3 font-bold">{sh(score(r))}</td>
                  <td className="px-3">
                    <Pill tone={stageTone[st]}>{LIFECYCLE[st]}</Pill>
                  </td>
                  <td className="px-3" onClick={(e) => e.stopPropagation()}>
                    {okr ? (
                      <button
                        className={`btn !py-0.5 ${
                          s.PL[r.id] ? "btn-primary" : ""
                        }`}
                        onClick={() => act.planToggle(r.id)}
                        disabled={st >= 2}
                      >
                        {s.PL[r.id] ? "Included" : "Include"}
                      </button>
                    ) : (
                      <button
                        className="btn !py-0.5"
                        onClick={() => act.planToggle("rv3")}
                      >
                        Confirm delivered
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-line bg-[#071027] px-3 py-2.5">
        <div className="text-[11.5px]">
          <span className="label-xs mr-2">
            Selected plan · {n} item{n === 1 ? "" : "s"}
          </span>
          Projected low <b className="num">{fmt(b.min)}</b>
          {n ? (
            <>
              {" "}
              →{" "}
              <b
                className="num"
                style={{ color: a.min >= D.buf ? "#38f0a8" : "#ff9a3c" }}
              >
                {fmt(a.min)}
              </b>
            </>
          ) : null}{" "}
          · First pressure <b>{dp(b.dip)}</b>
          {n ? (
            <>
              {" "}
              → <b>{dp(a.dip)}</b>
            </>
          ) : null}
        </div>
        <div className="ml-auto flex gap-1.5">
          <button className="btn" onClick={() => act.optimize()}>
            <Icon name="sparkle" size={12} />
            Find best combination
          </button>
          <button
            className="btn btn-primary"
            onClick={act.handoff}
            disabled={!n || s.RPL != null}
          >
            Ready for action
          </button>
        </div>
        {s.msg3 && <Note className="w-full">{s.msg3}</Note>}
        <Note className="w-full">
          Suggestions count for nothing until you include them. This preview is
          conditional: your Cash Path does not change. The best combination also
          weighs Protection options.
        </Note>
      </div>
    </Workspace>
  )
}

function OppDetail({ r }: { r: Rec }) {
  const s = useApp(),
    D = derive(s),
    { c } = D,
    okr = recOk(c, r),
    st = lifeStage(s, r.id)
  const b = statsX(c, "safe"),
    a = statsX(c, "safe", {}, [{ d: r.d, a: recValue(c, r) }])
  return (
    <>
      <Head
        icon="recovery"
        kicker={
          r.k.toUpperCase() + " · " + (okr ? "RECOVERABLE" : "NEEDS REVIEW")
        }
        title={r.n}
        color="#f5b84b"
        right={<Pill tone={stageTone[st]}>{LIFECYCLE[st]}</Pill>}
      />
      <div className="mb-2 rounded-lg border border-dashed border-gold/50 bg-[#2a1f08]/50 px-2.5 py-2 text-[11px] text-[#ffe2a8]">
        <b>Not counted as cash.</b> A suggested recovery becomes money in only
        after an approved action runs, and counts as committed only when the
        payment is recorded.
      </div>
      <KV
        k="Amount (realisation-adjusted)"
        v={fmt(recValue(c, r))}
        tone="gold"
      />
      <KV k="Gross amount" v={fmt(r.a * c.k)} />
      <KV k="Expected timing" v={dt(r.d) + " · week " + wkn(r.d)} />
      <KV k="Feasibility" v={Math.round(r.feasibility * 100) + "%"} />
      <H4>Supporting evidence</H4>
      <Note className="!text-ink">{r.evidence}</Note>
      <H4>Eligibility</H4>
      <Note className="!text-ink">{r.eligibility}</Note>
      <H4>Assumptions</H4>
      <Note>
        {s.LR < 1
          ? `Discounted to ${Math.round(s.LR * 100)}% because past recoveries landed below plan.`
          : "Full amount assumed until outcomes teach Thirvive otherwise."}{" "}
        Arrives no earlier than {dt(r.d)}.
      </Note>
      <H4>Potential cash impact · if it arrives</H4>
      <KV
        k="Projected low"
        v={fmt(b.min) + " → " + fmt(a.min)}
        tone={a.min > b.min ? "ok" : undefined}
      />
      <KV
        k="First pressure"
        v={
          (b.dip >= 0 ? dt(b.dip) : "none") +
          " → " +
          (a.dip >= 0 ? dt(a.dip) : "none")
        }
      />
      <H4>Recovery action</H4>
      <Note className="!text-ink">{r.action}</Note>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {okr ? (
          <button
            className={`btn ${s.PL[r.id] ? "" : "btn-primary"}`}
            onClick={() => act.planToggle(r.id)}
            disabled={st >= 2}
          >
            {s.PL[r.id] ? "Remove from plan" : "Include in my plan"}
          </button>
        ) : (
          <button
            className="btn btn-primary"
            onClick={() => act.planToggle("rv3")}
          >
            Confirm it was delivered
          </button>
        )}
        {st >= 2 && (
          <button
            className="btn"
            onClick={() => act.nav("actions", "h" + r.id)}
          >
            Open action
          </button>
        )}
      </div>
    </>
  )
}

function Pipeline() {
  const s = useApp(),
    D = derive(s)
  return (
    <div className="divide-y divide-line/60">
      {RC.map((r) => (
        <div
          key={r.id}
          className="grid grid-cols-[240px_1fr_90px] items-center gap-4 px-3 py-2"
        >
          <span className="truncate text-[11.5px] font-bold">{r.n}</span>
          <Stepper
            steps={LIFECYCLE.map((l) => ({ l }))}
            cur={lifeStage(s, r.id)}
            compact
          />
          <span className="num text-right text-[11.5px] text-gold">
            {sh(recValue(D.c, r))}
          </span>
        </div>
      ))}
    </div>
  )
}
