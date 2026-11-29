import { DISTRICTS, H, districtOf } from "../model/data"
import {
  A,
  SOURCE_TYPE,
  certLabel,
  countsIn,
  dt,
  fmt,
  verification,
  wkn,
} from "../model/engine"
import { derive } from "../model/derive"
import { act, useApp } from "../model/store"
import { Bar, CertPill, Head, H4, Icon, KV, Note, Pill } from "./kit"

export const verTone = (v: string) =>
  (v === "Verified"
    ? "ok"
    : v === "Self-reported"
      ? "blue"
      : v === "Needs review"
        ? "warn"
        : "dashed") as "ok" | "blue" | "warn" | "dashed"

export function ItemDetail({ id, from }: { id: string, from?: string }) {
  const s = useApp(),
    { c } = derive(s)
  const x = s.items.find((i) => i.id === id)
  if (!x) return <Note>This record is not in the current data.</Note>
  const v = verification(x),
    left = x.d - s.day
  return (
    <>
      <Head
        icon={x.t === "in" ? "in" : "out"}
        kicker={(x.t === "in" ? "MONEY IN" : "MONEY OUT") + " · " + x.r}
        title={x.n}
        color={x.t === "in" ? "#2eefc8" : "#ff8a45"}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <CertPill c={x.c} />
        <Pill tone={verTone(v)}>{v}</Pill>
        {x.hid && c.fog && <Pill tone="violet">Hidden: not added yet</Pill>}
      </div>
      <Bar
        pct={Math.max(4, 100 - (Math.max(0, left) / H) * 100)}
        className="my-2"
      />
      <KV k="Amount" v={(x.t === "in" ? "+" : "−") + fmt(A(c, x)) + " EGP"} />
      <KV
        k="Due"
        v={
          dt(x.d) +
          " · week " +
          wkn(x.d) +
          (left > 0
            ? " · in " + left + "d"
            : left < 0
              ? " · settled"
              : " · today")
        }
      />
      <KV k="Reliability" v={certLabel[x.c]} />
      <KV k="Counts in" v={countsIn(x)} />
      <KV k="Business entity" v={DISTRICTS[districtOf(x)].n} />
      <H4>Evidence</H4>
      <KV k="Source type" v={SOURCE_TYPE[x.ev || "Owner-confirmed"] ?? x.ev} />
      <KV k="Basis" v={x.ev || "Owner-confirmed"} />
      <KV
        k="Freshness"
        v={x.fr || "Current"}
        tone={x.fr && x.fr !== "Current" ? "warn" : "ok"}
      />
      <Note className="mt-1.5">
        {x.t === "out"
          ? "Payments going out are always counted."
          : x.c === "committed"
            ? "Agreed money: counted in Safety and Expected Path."
            : x.c === "likely"
              ? "Probably will happen: counted in Expected Path only."
              : "Still a hope: never counted until committed."}
      </Note>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {from !== "evidence" && (
          <button className="btn" onClick={() => act.nav("evidence", x.id)}>
            <Icon name="evidence" size={12} />
            Evidence
          </button>
        )}
        <button className="btn" onClick={() => act.nav("world", x.id)}>
          <Icon name="world" size={12} />
          Show in Cash World
        </button>
        {x.fr && x.fr !== "Current" && (
          <button
            className="btn"
            onClick={() => act.nav("health", "f-fr-" + x.id)}
          >
            Resolve in Data Health
          </button>
        )}
      </div>
    </>
  )
}
