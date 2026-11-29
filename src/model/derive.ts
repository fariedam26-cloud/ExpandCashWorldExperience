import { RC } from "./data"
import { BUF, cashX, recOk, recValue, statsX, statusOf } from "./engine"
import { type State, ctxOf, simOf } from "./store"

const cache = new WeakMap<State, ReturnType<typeof compute>>()
function compute(s: State) {
  const c = ctxOf(s),
    sim = simOf(s)
  const st = statsX(c, s.mode, sim),
    safe = statsX(c, "safe", sim)
  const base = statsX(c, s.mode),
    baseSafe = statsX(c, "safe")
  const now = cashX(c, s.day, s.mode, sim)
  const status = statusOf(safe)
  const recTotal = RC.filter((r) => recOk(c, r)).reduce(
    (a, r) => a + recValue(c, r),
    0,
  )
  return {
    c,
    sim,
    st,
    safe,
    base,
    baseSafe,
    now,
    status,
    recTotal,
    buf: BUF(c),
  }
}
export function derive(s: State) {
  let d = cache.get(s)
  if (!d) {
    d = compute(s)
    cache.set(s, d)
  }
  return d
}
