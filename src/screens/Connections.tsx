import { useState } from "react"
import { BIZ, H } from "../model/data"
import { fmt, dt } from "../model/engine"
import { act, bizName, useApp } from "../model/store"
import { Workspace } from "../shell/Workspace"
import { Head, H4, Icon, KV, Kpi, Note, Pill, type Tone } from "../ui/kit"

type Src = {
  id: string
  n: string
  icon: string
  status: "Connected" | "Sample" | "Not connected" | "Unavailable"
  tone: Tone
  sync: string
  perm: string
  cats: string[]
  d: string
  records: number
}

function useSources(): Src[] {
  const s = useApp(),
    man = s.items.filter((x) => x.r.startsWith("USER-")).length
  return [
    {
      id: "manual",
      n: "Owner entry",
      icon: "user",
      status: "Connected",
      tone: "ok",
      sync: "Live in this browser",
      perm: "Read & write (owner)",
      cats: [
        "Opening cash",
        "Safety buffer",
        "Daily sales estimate",
        "Manual items",
      ],
      d: "Numbers you enter yourself. Private by default and saved only in this browser.",
      records: man + 3,
    },
    {
      id: "sample",
      n: "Sample business data",
      icon: "database",
      status: "Sample",
      tone: "blue",
      sync: "Bundled with the prototype",
      perm: "Read only",
      cats: ["Invoices", "Payables", "Payroll", "Rent", "Subscriptions"],
      d:
        "Simulated records for " +
        BIZ.map((b) => b.n).join(", ") +
        ". Not a live integration.",
      records: s.items.filter(
        (x) =>
          !x.r.startsWith("USER-") &&
          !x.r.startsWith("CSV-") &&
          !x.r.startsWith("REC-"),
      ).length,
    },
    {
      id: "csv",
      n: "Spreadsheet import (CSV)",
      icon: "upload",
      status: s.csvDone ? "Connected" : "Not connected",
      tone: s.csvDone ? "ok" : "mute",
      sync: s.csvDone ? "Imported this session" : "Never imported",
      perm: "Import on approval only",
      cats: ["Invoices", "Payables"],
      d: "One-off import. Upload alone changes nothing; rows become records only when you approve them in Data Health.",
      records: s.items.filter((x) => x.r.startsWith("CSV-")).length,
    },
    {
      id: "bank",
      n: "Bank feed",
      icon: "landmark",
      status: "Unavailable",
      tone: "mute",
      sync: "—",
      perm: "None",
      cats: ["Balances", "Transactions"],
      d: "Not available in this prototype. Source-linked evidence is simulated.",
      records: 0,
    },
    {
      id: "acct",
      n: "Accounting system",
      icon: "receipt",
      status: "Unavailable",
      tone: "mute",
      sync: "—",
      perm: "None",
      cats: ["Invoices", "Bills", "Tax"],
      d: "Not available in this prototype.",
      records: 0,
    },
  ]
}

export function Connections() {
  const s = useApp(),
    S = useSources()
  const sel = S.find((x) => x.id === s.sel.connections) ?? S[0]
  return (
    <Workspace
      id="connections"
      kpis={
        <>
          <Kpi
            icon="link"
            label="Connected"
            value={S.filter((x) => x.status === "Connected").length}
            sub="sources feeding the Cash Path"
            tone="ok"
          />
          <Kpi
            icon="database"
            label="Simulated"
            value={S.filter((x) => x.status === "Sample").length}
            sub="sample data, not live"
            tone="blue"
          />
          <Kpi
            icon="x"
            label="Not connected"
            value={S.filter((x) => x.status === "Not connected").length}
            sub="optional"
            tone="warn"
          />
          <Kpi
            icon="lock"
            label="Unavailable"
            value={S.filter((x) => x.status === "Unavailable").length}
            sub="not in this prototype"
            tone="orange"
          />
          <Kpi
            icon="eye"
            label="Shared externally"
            value="None"
            sub="Connected ≠ Shared ≠ Discoverable"
            tone="cyan"
          />
          <Kpi
            icon="layers"
            label="Records"
            value={s.items.length}
            sub="across all sources"
            tone="violet"
          />
        </>
      }
      title={
        <span className="flex items-center gap-2">
          <Icon name="connections" size={15} className="text-cyan" />
          Data sources & access
        </span>
      }
      rightTitle={sel.id === "manual" ? "Owner entry" : "Source details"}
      right={sel.id === "manual" ? <ManualEntry /> : <SourceDetail x={sel} />}
      bottomTitle="Access model"
      bottom={
        <div className="grid grid-cols-3 gap-2 p-3 text-[11.5px]">
          {[
            [
              "Connected",
              "A source Thirvive can read to build your Cash Path.",
              "ok",
            ],
            [
              "Shared",
              "Nothing is shared with anyone. No other person or system sees your data.",
              "cyan",
            ],
            [
              "Discoverable",
              "Your business is not listed or searchable anywhere.",
              "violet",
            ],
          ].map(([a, b, t]) => (
            <div
              key={a}
              className="rounded-lg border border-line bg-tile/50 px-3 py-2"
            >
              <Pill tone={t as Tone}>{a}</Pill>
              <div className="mt-1 text-mut">{b}</div>
            </div>
          ))}
        </div>
      }
    >
      <div className="absolute inset-0 overflow-auto p-3">
        <div className="grid gap-2 xl:grid-cols-2">
          {S.map((x) => (
            <button
              key={x.id}
              onClick={() => act.select("connections", x.id)}
              className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                sel.id === x.id
                  ? "border-cyan bg-[#0c3f52]/25"
                  : "border-line bg-tile/40 hover:border-line-2"
              } ${x.status === "Unavailable" ? "opacity-60" : ""}`}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#12306e] text-cyan">
                <Icon name={x.icon} size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <b className="text-[13px]">{x.n}</b>
                  <Pill tone={x.tone}>{x.status}</Pill>
                </span>
                <span className="mt-0.5 block text-[11.5px] text-mut">
                  {x.d}
                </span>
                <span className="mt-2 flex flex-wrap gap-1">
                  {x.cats.map((k) => (
                    <span
                      key={k}
                      className="rounded bg-tile-2 px-1.5 py-0.5 text-[10px] text-mut"
                    >
                      {k}
                    </span>
                  ))}
                </span>
              </span>
              <span className="text-right text-[10.5px] text-mut">
                <span className="block">Last sync</span>
                <b className="text-ink">{x.sync}</b>
                <span className="mt-1 block">{x.records} records</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </Workspace>
  )
}

function SourceDetail({ x }: { x: Src }) {
  return (
    <>
      <Head
        icon={x.icon}
        kicker={"SOURCE · " + x.status.toUpperCase()}
        title={x.n}
        color={
          x.status === "Connected"
            ? "#38f0a8"
            : x.status === "Sample"
              ? "#2f7bff"
              : "#8ea3cb"
        }
      />
      <Note className="!text-ink">{x.d}</Note>
      <H4>Access</H4>
      <KV k="Status" v={x.status} />
      <KV k="Last synchronisation" v={x.sync} />
      <KV k="Permission" v={x.perm} />
      <KV k="Records supplied" v={x.records} />
      <H4>Data categories</H4>
      <div className="flex flex-wrap gap-1">
        {x.cats.map((k) => (
          <Pill key={k} tone="blue">
            {k}
          </Pill>
        ))}
      </div>
      {x.id === "csv" && (
        <button
          className="btn btn-primary mt-3"
          onClick={() => {
            act.fix("csv")
            act.nav("health")
          }}
        >
          Preview an import
        </button>
      )}
      {x.status === "Unavailable" && (
        <Note className="mt-3">
          This integration does not exist in the prototype. Thirvive will not
          pretend it is connected.
        </Note>
      )}
    </>
  )
}

function ManualEntry() {
  const s = useApp()
  const [f, setF] = useState({
    name: bizName(s, 0),
    O0: String(s.O0),
    B0: String(s.B0),
    S0: String(s.S0),
  })
  const [it, setIt] = useState({
    n: "",
    a: "",
    d: "",
    t: "in" as "in" | "out",
    c: "committed" as "committed" | "likely" | "uncertain",
  })
  const num = (v: string) => {
    const n = parseFloat(v)
    return isFinite(n) ? n : null
  }
  const mine = s.items.filter((x) => x.id[0] === "u")
  return (
    <>
      <Head
        icon="user"
        kicker="CASH PATH ESSENTIALS"
        title="Your numbers"
        color="#38f0a8"
      />
      <Note>
        Add what you know now. The world updates as you go. Private by default
        and saved only in this browser.
      </Note>
      <form
        className="mt-2 flex flex-col gap-1.5 text-[11.5px]"
        onSubmit={(e) => {
          e.preventDefault()
          act.saveSetup({
            name: f.name,
            O0: num(f.O0),
            B0: num(f.B0),
            S0: num(f.S0),
          })
        }}
      >
        {([
          ["name", "Business name", "text"],
          ["O0", "Cash available today", "number"],
          ["B0", "Safety buffer", "number"],
          ["S0", "Typical daily sales (estimate)", "number"],
        ] as const).map(([k, l, t]) => (
          <label key={k} className="flex flex-col gap-0.5 text-mut">
            {l}
            <input
              type={t}
              value={f[k]}
              onChange={(e) => setF({ ...f, [k]: e.target.value })}
            />
          </label>
        ))}
        <button className="btn btn-primary mt-1 self-start">
          Update my Cash Path
        </button>
      </form>
      <H4>Add money coming in or going out</H4>
      <form
        className="flex flex-col gap-1.5 text-[11.5px]"
        onSubmit={(e) => {
          e.preventDefault()
          act.addItem({
            n: it.n,
            a: parseFloat(it.a),
            d: parseInt(it.d, 10),
            t: it.t,
            c: it.c,
          })
          setIt({ ...it, n: "", a: "", d: "" })
        }}
      >
        <div className="flex gap-1.5">
          <select
            value={it.t}
            onChange={(e) =>
              setIt({ ...it, t: e.target.value as "in" | "out" })
            }
            aria-label="Direction"
          >
            <option value="in">Money in</option>
            <option value="out">Money out</option>
          </select>
          <select
            value={it.c}
            onChange={(e) => setIt({ ...it, c: e.target.value as "committed" })}
            disabled={it.t === "out"}
            aria-label="Reliability"
          >
            <option value="committed">Committed</option>
            <option value="likely">Likely</option>
            <option value="uncertain">Uncertain</option>
          </select>
        </div>
        <input
          placeholder="What is it? e.g. Rent"
          value={it.n}
          onChange={(e) => setIt({ ...it, n: e.target.value })}
          aria-label="Item name"
        />
        <div className="flex gap-1.5">
          <input
            type="number"
            placeholder="Amount"
            value={it.a}
            onChange={(e) => setIt({ ...it, a: e.target.value })}
            className="w-1/2"
            aria-label="Amount"
          />
          <input
            type="number"
            placeholder={`Days from today (0-${H})`}
            value={it.d}
            onChange={(e) => setIt({ ...it, d: e.target.value })}
            className="w-1/2"
            aria-label="Days from today"
          />
        </div>
        <button className="btn self-start">Add</button>
      </form>
      {s.msgS && <Note className="mt-1.5 text-cyan">{s.msgS}</Note>}
      {mine.map((x) => (
        <div
          key={x.id}
          className="mt-1 flex items-center justify-between border-b border-line/70 py-1 text-[11.5px]"
        >
          <span>
            {x.t === "in" ? "+" : "−"}
            {fmt(x.a)} · {x.n} · {dt(x.d)}
          </span>
          <button
            className="btn !py-0.5"
            onClick={() => act.removeItem(x.id)}
            aria-label={"Remove " + x.n}
          >
            Remove
          </button>
        </div>
      ))}
    </>
  )
}
