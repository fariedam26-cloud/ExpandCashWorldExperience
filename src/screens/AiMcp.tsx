import { useState } from "react"
import { act, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { Head, H4, Icon, KV, Kpi, Note, Pill, type Tone } from "../ui/kit"

type Kind = "read" | "scenario" | "prepare" | "blocked"
const KIND: Record<Kind, { l: string, tone: Tone, d: string }> = {
  read: {
    l: "Read-only",
    tone: "ok",
    d: "Reads your Cash Path and evidence. Cannot change anything.",
  },
  scenario: {
    l: "Scenario",
    tone: "orange",
    d: "Runs private what-ifs on a copy. Results are hypothetical and never change your data.",
  },
  prepare: {
    l: "Action preparation",
    tone: "violet",
    d: "Drafts actions for your approval. Nothing leaves Thirvive until you approve and execute.",
  },
  blocked: {
    l: "Owner only",
    tone: "red",
    d: "Not available to AI. Only the owner can approve, execute or change confirmed records.",
  },
}
const TOOLS: {
  id: string
  kind: Kind
  n: string
  d: string
  reads: string
  ex: string
}[] = [
  {
    id: "get_safe_to_spend",
    kind: "read",
    n: "Safe to spend",
    d: "Amount you can spend today and stay above your buffer for 13 weeks.",
    reads: "Cash Path · Safety Path",
    ex: "How much can I safely spend?",
  },
  {
    id: "explain_pressure",
    kind: "read",
    n: "Explain pressure",
    d: "Why and when cash drops below your buffer, with cited references.",
    reads: "Cash Path · records",
    ex: "Why is cash tight?",
  },
  {
    id: "list_excluded_items",
    kind: "read",
    n: "Excluded money",
    d: "Money in not counted on the Safety Path, with evidence status.",
    reads: "Records · evidence",
    ex: "What is excluded from my Safety Path?",
  },
  {
    id: "check_obligation",
    kind: "read",
    n: "Check an obligation",
    d: "Whether a required payment like payroll is covered.",
    reads: "Records · Cash Path",
    ex: "Can I afford payroll?",
  },
  {
    id: "list_recoverable",
    kind: "read",
    n: "Recoverable money",
    d: "Opportunities found, clearly separated from actual cash.",
    reads: "Recovery evidence",
    ex: "What is owed to me?",
  },
  {
    id: "get_data_findings",
    kind: "read",
    n: "Data findings",
    d: "Missing, stale and uncertain information.",
    reads: "Data Health",
    ex: "What is still missing?",
  },
  {
    id: "get_change_log",
    kind: "read",
    n: "Change log",
    d: "What changed and how it moved your figures.",
    reads: "Audit runs",
    ex: "What changed?",
  },
  {
    id: "run_scenario",
    kind: "scenario",
    n: "Run scenario",
    d: "Compares a what-if with the baseline.",
    reads: "Copy of Cash Path",
    ex: "What if Customer A pays late?",
  },
  {
    id: "find_best_plan",
    kind: "scenario",
    n: "Find best plan",
    d: "Searches recovery and protection combinations for the lowest-friction plan.",
    reads: "Copy of Cash Path · options",
    ex: "What are my best options?",
  },
  {
    id: "prepare_actions",
    kind: "prepare",
    n: "Prepare actions",
    d: "Turns your selected plan into draft actions awaiting approval.",
    reads: "Selected plan",
    ex: "Triggered by Ready for action",
  },
  {
    id: "execute_action",
    kind: "blocked",
    n: "Execute action",
    d: "Runs an approved action. Owner only.",
    reads: "—",
    ex: "Execute the supplier request",
  },
  {
    id: "modify_records",
    kind: "blocked",
    n: "Modify confirmed records",
    d: "AI can never silently change confirmed financial records.",
    reads: "—",
    ex: "—",
  },
]
const QS = [
  "Why is cash tight?",
  "What is excluded from my Safety Path?",
  "What are my best options?",
  "What if Customer A pays late?",
  "What is still missing?",
  "Can I afford payroll?",
  "What changed?",
  "Execute the supplier request",
]

export function AiMcp() {
  const s = useApp()
  const [q, setQ] = useState("")
  const sel = TOOLS.find((t) => t.id === s.sel.ai) ?? TOOLS[0]
  const ask = (x: string) => {
    act.ask(x)
    setQ("")
  }
  return (
    <Workspace
      id="ai"
      kpis={
        <>
          <Kpi
            icon="ai"
            label="Capabilities"
            value={TOOLS.length}
            sub="governed tools"
          />
          <Kpi
            icon="eye"
            label="Read-only"
            value={TOOLS.filter((t) => t.kind === "read").length}
            sub="cannot change data"
            tone="ok"
          />
          <Kpi
            icon="scenarios"
            label="Scenario"
            value={TOOLS.filter((t) => t.kind === "scenario").length}
            sub="hypothetical only"
            tone="orange"
          />
          <Kpi
            icon="layers"
            label="Action preparation"
            value={TOOLS.filter((t) => t.kind === "prepare").length}
            sub="needs your approval"
            tone="violet"
          />
          <Kpi
            icon="terminal"
            label="Tool calls"
            value={s.tools.length}
            sub="this workspace"
            tone="cyan"
          />
          <Kpi
            icon="lock"
            label="Blocked attempts"
            value={s.tools.filter((t) => t.kind === "blocked").length}
            sub="owner-only operations"
            tone="red"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="sparkle" size={15} className="text-cyan" />
          Ask Thirvive
        </span>
      }
      toolbar={
        <span className="text-[10.5px] text-mut">
          Answers come only from your Cash Path, count the Safety Path and cite
          sources. They never change your numbers.
        </span>
      }
      rightTitle="Tool permissions"
      right={<ToolDetail t={sel} />}
      bottomTitle="Tool execution history"
      bottom={
        s.tools.length ? (
          <table className="w-full text-[11.5px]">
            <thead className="sticky top-0 bg-[#0a1531] text-left text-[10px] uppercase tracking-wider text-dim">
              <tr>
                {[
                  "#",
                  "Time",
                  "Tool",
                  "Permission",
                  "Request",
                  "Effect on data",
                ].map((h) => (
                  <th key={h} className="px-3 py-1.5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.tools
                .slice()
                .reverse()
                .map((t) => (
                  <tr key={t.id} className="border-t border-line/60">
                    <td className="num px-3 py-1.5 text-mut">{t.id}</td>
                    <td className="num px-3 text-mut">
                      {new Date(t.at).toLocaleTimeString("en-GB")}
                    </td>
                    <td className="px-3 font-mono text-[11px]">{t.tool}</td>
                    <td className="px-3">
                      <Pill tone={KIND[t.kind].tone}>{KIND[t.kind].l}</Pill>
                    </td>
                    <td className="px-3">{t.summary}</td>
                    <td className="px-3 text-mut">
                      {t.kind === "prepare"
                        ? "Drafts created · awaiting owner"
                        : t.kind === "blocked"
                          ? "Refused"
                          : "None"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <Note className="px-3 py-3">
            No tool activity yet. Ask a question to see which governed tool
            answered it.
          </Note>
        )
      }
    >
      <div className="absolute inset-0 grid grid-cols-1 xl:grid-cols-[1fr_340px]">
        <div className="flex min-h-0 flex-col">
          <div className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2">
            {QS.map((x) => (
              <button key={x} className="btn !py-1" onClick={() => ask(x)}>
                {x}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-auto px-4 py-3">
            {!s.AQ.length && (
              <div className="mx-auto mt-6 max-w-md text-center text-[12px] text-mut">
                <Icon
                  name="sparkle"
                  size={22}
                  className="mx-auto mb-2 text-cyan"
                />
                Ask about your cash. Every answer shows the tool that produced
                it and what data it read.
              </div>
            )}
            {s.AQ.map((m, i) => (
              <div key={i} className="space-y-1.5">
                <div className="ml-auto w-fit max-w-[80%] rounded-xl rounded-br-sm bg-[#12306e] px-3 py-2 text-[12px]">
                  {m.q}
                </div>
                <div className="max-w-[88%] rounded-xl rounded-bl-sm border border-line bg-tile/70 px-3 py-2 text-[12px] leading-relaxed">
                  <button
                    onClick={() => act.select("ai", m.tool)}
                    className="mb-1 flex items-center gap-1.5 text-[10.5px] font-bold text-mut hover:text-ink"
                  >
                    <Icon name="terminal" size={11} />
                    <span className="font-mono">{m.tool}</span>
                    {TOOLS.find((t) => t.id === m.tool) && (
                      <Pill
                        tone={
                          KIND[TOOLS.find((t) => t.id === m.tool)!.kind].tone
                        }
                      >
                        {KIND[TOOLS.find((t) => t.id === m.tool)!.kind].l}
                      </Pill>
                    )}
                  </button>
                  {m.a}
                </div>
              </div>
            ))}
          </div>
          <form
            className="flex gap-2 border-t border-line p-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              ask(q)
            }}
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ask a question about your cash"
              className="flex-1"
              aria-label="Ask Thirvive"
            />
            <button className="btn btn-primary" disabled={!q.trim()}>
              <Icon name="send" size={12} />
              Ask
            </button>
          </form>
        </div>
        <div className="min-h-0 overflow-auto border-l border-line p-2.5">
          <div className="label-xs mb-1.5 px-1">Capabilities</div>
          {(Object.keys(KIND) as Kind[]).map((k) => (
            <div key={k} className="mb-2">
              <div className="mb-1 flex items-center gap-1.5 px-1">
                <Pill tone={KIND[k].tone}>{KIND[k].l}</Pill>
              </div>
              {TOOLS.filter((t) => t.kind === k).map((t) => (
                <button
                  key={t.id}
                  onClick={() => act.select("ai", t.id)}
                  className={`mb-0.5 flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[11.5px] row-hover ${
                    sel.id === t.id ? "row-sel" : ""
                  }`}
                >
                  <span>
                    {t.n}
                    <span className="block font-mono text-[10px] text-dim">
                      {t.id}
                    </span>
                  </span>
                  <span className="num text-[10.5px] text-mut">
                    {s.tools.filter((x) => x.tool === t.id).length || ""}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Workspace>
  )
}

function ToolDetail({ t }: { t: typeof TOOLS[number] }) {
  const s = useApp(),
    calls = s.tools.filter((x) => x.tool === t.id)
  return (
    <>
      <Head
        icon={
          t.kind === "blocked"
            ? "lock"
            : t.kind === "prepare"
              ? "layers"
              : t.kind === "scenario"
                ? "scenarios"
                : "eye"
        }
        kicker={KIND[t.kind].l.toUpperCase()}
        title={t.n}
        color={
          t.kind === "read"
            ? "#38f0a8"
            : t.kind === "scenario"
              ? "#ff9a3c"
              : t.kind === "prepare"
                ? "#a78bfa"
                : "#ff5a5f"
        }
        sub={<span className="font-mono">{t.id}</span>}
      />
      <Note className="!text-ink">{t.d}</Note>
      <H4>Permission</H4>
      <Note>{KIND[t.kind].d}</Note>
      <KV k="Reads" v={t.reads} />
      <KV
        k="Can change records"
        v={t.kind === "blocked" ? "Owner only" : "No"}
        tone={t.kind === "blocked" ? "red" : "ok"}
      />
      <KV
        k="Needs approval"
        v={
          t.kind === "prepare"
            ? "Yes, before execution"
            : t.kind === "blocked"
              ? "Not available to AI"
              : "No"
        }
      />
      <KV k="Calls this workspace" v={calls.length} />
      {t.ex !== "—" && (
        <>
          <H4>Example</H4>
          <button
            className="btn"
            onClick={() => act.ask(t.ex)}
            disabled={t.ex.startsWith("Triggered")}
          >
            {t.ex}
          </button>
        </>
      )}
      {calls.length > 0 && (
        <>
          <H4>Recent activity</H4>
          {calls
            .slice(-5)
            .reverse()
            .map((c) => (
              <div
                key={c.id}
                className="flex justify-between border-b border-line/70 py-1 text-[11px]"
              >
                <span className="truncate">{c.summary}</span>
                <span className="num text-mut">
                  {new Date(c.at).toLocaleTimeString("en-GB")}
                </span>
              </div>
            ))}
        </>
      )}
      <div className="mt-3 rounded-lg border border-line bg-[#071027] px-2.5 py-2 text-[11px] text-mut">
        AI recommendations never silently change confirmed records or present
        hypothetical outcomes as actual results.
      </div>
    </>
  )
}
