import { PP, PRESETS, RC } from "./data"
import {
  A,
  BUF,
  cash,
  counts,
  dt,
  fmt,
  live,
  recOk,
  recValue,
  solve,
  statsX,
} from "./engine"
import type { State, ToolCall } from "./store"
import { ctxOf, openFindings } from "./store"

// Answers come only from the Cash Path data, count the Safety Path and cite references.
// They never change numbers. Each maps to one governed tool so tool activity is auditable.
export function answer(
  s: State,
  q: string,
): { a: string, tool: string, kind: ToolCall["kind"] } {
  const c = ctxOf(s),
    t = q.toLowerCase(),
    sS = statsX(c, "safe"),
    src = " (Safety Path)"
  if (/execute|approve|pay |send /.test(t))
    return {
      a: "I can prepare actions, but only you can approve or execute them. Open Actions to review drafts.",
      tool: "execute_action",
      kind: "blocked",
    }
  if (/exclud/.test(t)) {
    const e = live(c).filter((x) => x.t === "in" && !counts(x, "safe"))
    return {
      a: e.length
        ? "Not counted in your Safety Path: " +
          e
            .map(
              (x) =>
                `${x.n} ${fmt(A(c, x))} [${x.r}, ${x.c}, evidence ${x.ev} / ${x.fr}]`,
            )
            .join("; ") +
          "."
        : "Every money-in item is already counted.",
      tool: "list_excluded_items",
      kind: "read",
    }
  }
  if (/option|best|what can i/.test(t)) {
    const b = solve(c),
      nm = [...RC, ...PP]
        .filter((x) => b.P[x.id])
        .map((x) => x.n)
        .join(", ")
    return {
      a:
        (b.ok
          ? "Lowest-friction combination that keeps cash above your buffer: "
          : "Best available, still below buffer: ") +
        (nm || "nothing needed") +
        ". Projected low becomes " +
        fmt(b.s.min) +
        ". Open Revenue Recovery or Protection to select it yourself.",
      tool: "find_best_plan",
      kind: "scenario",
    }
  }
  if (/late/.test(t)) {
    const a = statsX(c, "exp"),
      b = statsX(c, "exp", PRESETS[0].o)
    return {
      a:
        "On the Expected Path your projected low moves from " +
        fmt(a.min) +
        " to " +
        fmt(b.min) +
        " if Customer A pays 14 days later. Open Scenarios to compare.",
      tool: "run_scenario",
      kind: "scenario",
    }
  }
  if (/missing/.test(t))
    return {
      a:
        "Open findings: " +
        openFindings(s).filter((f) => f.kind !== "optional").length +
        ". Open Data Health to see which ones can move your projected low.",
      tool: "get_data_findings",
      kind: "read",
    }
  if (/why|tight|short|low|dip|buffer/.test(t)) {
    if (sS.dip < 0)
      return {
        a: `Nothing is tight in the next 13 weeks if only sure money arrives. Your lowest cash is ${fmt(sS.min)}, above your buffer of ${fmt(BUF(c))}.`,
        tool: "explain_pressure",
        kind: "read",
      }
    const d = sS.dip,
      o = live(c).filter((x) => x.t === "out" && x.d <= d),
      i = live(c).filter(
        (x) => x.t === "in" && x.d <= d && x.c === "committed",
      ),
      l = (a: typeof o) =>
        a.map((x) => `${x.n} ${fmt(A(c, x))} [${x.r}]`).join(", ") || "none"
    return {
      a: `On ${dt(d)} cash drops to ${fmt(cash(c, d, "safe"))}, below your buffer of ${fmt(BUF(c))}${src}. Payments out by then: ${l(o)}. Sure money in: ${l(i)}.`,
      tool: "explain_pressure",
      kind: "read",
    }
  }
  if (/payroll|salar|wage/.test(t)) {
    const p = live(c).find(
      (x) => /payroll/i.test(x.n) && x.t === "out" && x.d >= s.day,
    )
    if (!p)
      return {
        a: "I cannot find a payroll payment in your Cash Path. Add one in Connections → Manual entry and ask again.",
        tool: "check_obligation",
        kind: "read",
      }
    const v = cash(c, p.d, "safe")
    return {
      a: `Payroll of ${fmt(A(c, p))} is due ${dt(p.d)} [${p.r}]. After it you would have ${fmt(v)}${src}, which is ${
        v >= BUF(c) ? "above" : "below"
      } your buffer of ${fmt(BUF(c))}.`,
      tool: "check_obligation",
      kind: "read",
    }
  }
  if (/spend|afford|safe/.test(t))
    return {
      a: `You can safely spend ${fmt(sS.safe)} today and stay above your buffer for 13 weeks${src}.`,
      tool: "get_safe_to_spend",
      kind: "read",
    }
  if (/owed|recover|collect|overdue/.test(t)) {
    const ok = RC.filter((r) => recOk(c, r)),
      w = RC.filter((r) => !recOk(c, r))
    return {
      a: `Recoverable now: ${fmt(ok.reduce((a, r) => a + recValue(c, r), 0))} across ${ok.length} items, plus ${fmt(w.reduce((a, r) => a + recValue(c, r), 0))} that needs review. None of it is counted until it is real. Open Revenue Recovery to add them to a plan.`,
      tool: "list_recoverable",
      kind: "read",
    }
  }
  if (/change|different|happen/.test(t)) {
    const L = s.LOG[s.LOG.length - 1]
    return {
      a:
        s.chg ||
        (L
          ? `${s.LOG.length} action(s) done. Latest: ${L.n}, safe to spend ${fmt(L.b)} to ${fmt(L.a)}.`
          : "Nothing has changed yet in this session."),
      tool: "get_change_log",
      kind: "read",
    }
  }
  return {
    a: "I cannot conclude that from your Cash Path data. Try: why is cash tight, can I afford payroll, how much can I safely spend, what is owed to me, or what changed.",
    tool: "no_tool",
    kind: "read",
  }
}
