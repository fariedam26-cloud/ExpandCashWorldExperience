import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import type { Cert } from "../model/data"

// Compact stroke icon set (24px grid) so the UI has one consistent icon language.
const P: Record<string, string> = {
  world: "M12 2 3 7v10l9 5 9-5V7zM12 22V12M3 7l9 5 9-5",
  now: "M3 12h4l3-8 4 16 3-8h4",
  ahead:
    "M8 2v4M16 2v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 14h3M13 14h3M8 17h3",
  outlook: "M3 17l6-6 4 4 8-8M15 7h6v6",
  evidence:
    "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h5M14 2l6 6M14 2v6h6M16.5 19.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM21 22l-2.4-2.4",
  health:
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8zM3.5 12h4l2-3 3 6 2-3h6",
  audit: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2",
  scenarios:
    "M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9",
  recovery: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  protection: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  actions:
    "M10 6h11M10 12h11M10 18h11M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17",
  outcomes:
    "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  connections: "M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4",
  ai: "M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM9 9h6v6H9z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  bell: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0",
  down: "M6 9l6 6 6-6",
  right: "M9 18l6-6-6-6",
  left: "M15 18l-6-6 6-6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  rotl: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  rotr: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  home: "M3 10l9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z",
  focus: "M12 2v4M12 18v4M2 12h4M18 12h4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  x: "M18 6 6 18M6 6l12 12",
  panel:
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM15 3v18",
  play: "M6 4l14 8-14 8z",
  pause: "M7 4h3v16H7zM14 4h3v16h-3z",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  check: "M20 6 9 17l-5-5",
  alert:
    "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01",
  in: "M17 7 7 17M17 17H7V7",
  out: "M7 17 17 7M7 7h10v10",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  flag: "M4 22V4M4 4h13l-2 4 2 4H4",
  low: "M22 17l-8.5-8.5-5 5L2 7M16 17h6v-6",
  wallet:
    "M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-4a2 2 0 0 0 0 4h4v4a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V5",
  coins:
    "M8 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM18.1 10.4A6 6 0 1 1 10.3 18M7 6h1v4M16.7 13.9l.7.7-2.8 2.8",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  layers: "M12 2 2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  filter: "M22 3H2l8 9.5V19l4 2v-8.5z",
  sliders:
    "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  refresh:
    "M21 2v6h-6M3 12a9 9 0 0 1 15-6.7L21 8M3 22v-6h6M21 12a9 9 0 0 1-15 6.7L3 16",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  trace: "M3 3v18h18M7 14l4-4 4 4 5-5",
  truck:
    "M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  building:
    "M4 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18M16 9h2a2 2 0 0 1 2 2v11M2 22h20M8 6h4M8 10h4M8 14h4M8 18h4",
  users:
    "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  landmark: "M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 5H3z",
  receipt:
    "M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2zM8 8h8M8 12h8M8 16h5",
  anchor:
    "M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 22V8M5 12H2a10 10 0 0 0 20 0h-3",
  sparkle: "M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z",
  terminal: "M4 17l6-6-6-6M12 19h8",
  hash: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18",
  database:
    "M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  menu: "M3 6h18M3 12h18M3 18h18",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  zap: "M13 2 3 14h9l-1 8 10-12h-9z",
}
export type IconName = keyof typeof P
export const iconSvg = (n: string, s = 14) =>
  `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n] || P.info}"/></svg>`
export function Icon({
  name,
  size = 16,
  className = "",
  stroke = 2,
}: {
  name: IconName | string
  size?: number
  className?: string
  stroke?: number
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={"shrink-0 " + className}
      aria-hidden="true"
    >
      <path d={P[name] || P.info} />
    </svg>
  )
}

export type Tone = "ok" | "warn" | "orange" | "red" | "blue" | "cyan" | "mute" | "dashed" | "violet" | "gold"
const TONE: Record<Tone, string> = {
  ok: "bg-[#0c5a40]/80 text-ok",
  warn: "bg-[#5a4a0c]/80 text-warn",
  orange: "bg-[#5a320c]/80 text-orange",
  red: "bg-[#5a1018]/80 text-red",
  blue: "bg-[#12306e] text-[#9cc0ff]",
  cyan: "bg-[#0c3f52] text-cyan",
  mute: "bg-tile-2 text-mut",
  dashed: "border border-dashed border-mut text-mut",
  violet: "bg-[#2c225e] text-violet",
  gold: "bg-[#5a430c]/80 text-gold",
}
export const toneHex: Record<Tone, string> = {
  ok: "#38f0a8",
  warn: "#f5d34a",
  orange: "#ff9a3c",
  red: "#ff5a5f",
  blue: "#2f7bff",
  cyan: "#22d3ee",
  mute: "#8ea3cb",
  dashed: "#8ea3cb",
  violet: "#a78bfa",
  gold: "#f5b84b",
}
export function Pill({
  tone = "mute",
  children,
  className = "",
}: {
  tone?: Tone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-[2px] text-[10.5px] font-bold leading-tight ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
export const certTone = (c: Cert): Tone =>
  c === "committed" ? "ok" : c === "likely" ? "warn" : "dashed"
export function CertPill({ c }: { c: Cert }) {
  return (
    <Pill tone={certTone(c)}>
      {c === "committed"
        ? "Committed"
        : c === "likely"
          ? "Likely"
          : "Uncertain"}
    </Pill>
  )
}
export function Dot({
  color,
  className = "",
}: {
  color: string
  className?: string
}) {
  return (
    <span
      className={"inline-block size-[7px] shrink-0 rounded-full " + className}
      style={{ background: color, boxShadow: `0 0 8px ${color}` }}
    />
  )
}

export function Kpi({
  icon,
  label,
  value,
  delta,
  deltaTone = "ok",
  sub,
  tone = "cyan",
  onClick,
  active,
}: {
  icon: IconName | string
  label: string
  value: ReactNode
  delta?: ReactNode
  deltaTone?: Tone
  sub?: ReactNode
  tone?: Tone
  onClick?: () => void
  active?: boolean
}) {
  const C = onClick ? "button" : "div"
  return (
    <C
      onClick={onClick}
      className={`panel glass flex min-w-0 items-center gap-2.5 px-3 py-2 text-left ${
        onClick ? "transition hover:border-line-2" : ""
      } ${active ? "!border-cyan" : ""}`}
    >
      <span
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#12306e]"
        style={{
          color: toneHex[tone],
          boxShadow: `0 0 10px ${toneHex[tone]}33`,
        }}
      >
        <Icon name={icon} size={16} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[10.5px] font-semibold text-mut">
          {label}
        </span>
        <span className="flex items-baseline gap-1.5">
          <b className="num truncate text-[17px] font-extrabold leading-tight">
            {value}
          </b>
          {delta != null && (
            <span
              className="num text-[10.5px] font-bold"
              style={{ color: toneHex[deltaTone] }}
            >
              {delta}
            </span>
          )}
        </span>
        {sub && (
          <span className="block truncate text-[10.5px] text-dim">{sub}</span>
        )}
      </span>
    </C>
  )
}

export function KV({ k, v, tone }: { k: ReactNode, v: ReactNode, tone?: Tone }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/70 py-[5px] text-[12px] last:border-0">
      <span className="text-mut">{k}</span>
      <b
        className="num text-right font-semibold"
        style={tone ? { color: toneHex[tone] } : undefined}
      >
        {v}
      </b>
    </div>
  )
}
export function Tile({
  k,
  v,
  sub,
  tone,
}: {
  k: ReactNode
  v: ReactNode
  sub?: ReactNode
  tone?: Tone
}) {
  return (
    <div className="rounded-lg bg-tile px-2.5 py-2">
      <div className="text-[10.5px] text-mut">{k}</div>
      <div
        className="num text-[15px] font-extrabold leading-tight"
        style={tone ? { color: toneHex[tone] } : undefined}
      >
        {v}
      </div>
      {sub && <div className="text-[10.5px] text-dim">{sub}</div>}
    </div>
  )
}
export function Bar({
  pct,
  tone = "ok",
  className = "",
}: {
  pct: number
  tone?: Tone
  className?: string
}) {
  return (
    <div
      className={"h-[5px] overflow-hidden rounded-full bg-line " + className}
    >
      <i
        className="block h-full rounded-full"
        style={{
          width: Math.max(0, Math.min(100, pct)) + "%",
          background:
            tone === "ok"
              ? "linear-gradient(90deg,#22e0a0,#22d3ee)"
              : toneHex[tone],
        }}
      />
    </div>
  )
}
export function H4({
  children,
  right,
}: {
  children: ReactNode
  right?: ReactNode
}) {
  return (
    <div className="mb-1 mt-3 flex items-center justify-between">
      <h4 className="label-xs">{children}</h4>
      {right}
    </div>
  )
}
export function Note({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <p className={"text-[11.5px] leading-snug text-mut " + className}>
      {children}
    </p>
  )
}
export function Head({
  icon,
  kicker,
  title,
  color = "#22d3ee",
  right,
  sub,
}: {
  icon: IconName | string
  kicker: string
  title: ReactNode
  color?: string
  right?: ReactNode
  sub?: ReactNode
}) {
  return (
    <div className="mb-2 flex items-start gap-2.5">
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full text-[#06122b]"
        style={{ background: color, boxShadow: `0 0 14px ${color}55` }}
      >
        <Icon name={icon} size={17} stroke={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        <div
          className="text-[10px] font-extrabold tracking-wider"
          style={{ color }}
        >
          {kicker}
        </div>
        <div className="text-[15px] font-bold leading-tight">{title}</div>
        {sub && <div className="mt-0.5 text-[11px] text-mut">{sub}</div>}
      </div>
      {right}
    </div>
  )
}

export function Stepper({
  steps,
  cur,
  compact,
}: {
  steps: { l: string, s?: string }[]
  cur: number
  compact?: boolean
}) {
  return (
    <div className="flex flex-1 items-start">
      {steps.map((st, i) => {
        const done = i < cur,
          now = i === cur
        return (
          <div
            key={st.l}
            className={`relative flex-1 text-center text-[10px] ${
              now ? "font-bold text-ink" : "text-mut"
            }`}
          >
            {i < steps.length - 1 && (
              <span
                className="absolute left-1/2 top-[10px] h-[2px] w-full"
                style={{ background: done ? "#2f7bff" : "#17306b" }}
              />
            )}
            <i
              className={`relative z-[1] mx-auto mb-1 grid ${
                compact ? "size-[18px]" : "size-[21px]"
              } place-items-center rounded-full not-italic`}
              style={{
                background: done || now ? "#2f7bff" : "#17306b",
                color: "#fff",
                boxShadow: now
                  ? "0 0 0 4px #12306e, 0 0 12px #2f7bff"
                  : undefined,
              }}
            >
              {done ? (
                <Icon name="check" size={11} stroke={3} />
              ) : (
                <span className="text-[9.5px]">{i + 1}</span>
              )}
            </i>
            <span className="block leading-tight">{st.l}</span>
            {st.s && (
              <span className="block text-[9.5px] text-dim">{st.s}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T
  onChange: (v: T) => void
  items: { v: T, l: ReactNode, n?: number }[]
}) {
  return (
    <div className="flex items-center gap-1" role="tablist">
      {items.map((it) => (
        <button
          key={it.v}
          role="tab"
          aria-selected={value === it.v}
          onClick={() => onChange(it.v)}
          className={`rounded-md px-2 py-1 text-[11.5px] font-bold transition ${
            value === it.v
              ? "bg-[#12306e] text-ink shadow-[inset_0_0_0_1px_#2f62d6]"
              : "text-mut hover:text-ink"
          }`}
        >
          {it.l}
          {it.n != null && <span className="ml-1 text-dim">{it.n}</span>}
        </button>
      ))}
    </div>
  )
}

export function Empty({
  icon = "info",
  title,
  children,
}: {
  icon?: IconName | string
  title: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="grid size-10 place-items-center rounded-full bg-tile-2 text-mut">
        <Icon name={icon} size={18} />
      </span>
      <b className="text-[13px]">{title}</b>
      {children && (
        <div className="max-w-xs text-[12px] text-mut">{children}</div>
      )}
    </div>
  )
}

export function useSize<T extends HTMLElement>() {
  const [s, setS] = useState({ w: 0, h: 0 })
  const ro = useRef<ResizeObserver | null>(null)
  // callback ref: keeps observing whichever element is currently mounted
  const ref = useCallback((el: T | null) => {
    ro.current?.disconnect()
    if (!el) return
    ro.current = new ResizeObserver(([e]) =>
      setS({
        w: Math.round(e.contentRect.width),
        h: Math.round(e.contentRect.height),
      }),
    )
    ro.current.observe(el)
  }, [])
  return [ref, s] as const
}

export function useEsc(fn: () => void, on = true) {
  useEffect(() => {
    if (!on) return
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") fn()
    }
    addEventListener("keydown", h)
    return () => removeEventListener("keydown", h)
  }, [fn, on])
}
