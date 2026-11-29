import { useState } from "react"
import { H } from "../model/data"
import { dt, sh, wkn } from "../model/engine"
import { useSize } from "./kit"

export interface Line {
  data: number[]
  color: string
  dash?: string
  width?: number
  label: string
  area?: boolean
}
export interface Ev {
  id: string
  d: number
  t: "in" | "out"
  a: number
  counted: boolean
  label: string
}
export interface WeekFlow {
  inflow: number
  outflow: number
}

// 13-week cash path: daily lines, safety buffer, low point, breach, week bands and weekly flows.
export function CashChart({
  lines,
  buf,
  day,
  weeks,
  events,
  selWeek,
  selItem,
  onWeek,
  onEvent,
  low,
  dip,
}: {
  lines: Line[]
  buf: number
  day: number
  weeks: WeekFlow[]
  events: Ev[]
  selWeek: number | null
  selItem: string | null
  onWeek: (w: number) => void
  onEvent: (id: string) => void
  low: { d: number, v: number }
  dip: number
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>()
  const [hov, setHov] = useState<number | null>(null)
  const ml = 58,
    mr = 14,
    mt = 16,
    gap = 26
  const flowH = Math.max(46, h * 0.2),
    lineH = Math.max(80, h - mt - gap - flowH - 22)
  const all = lines.flatMap((l) => l.data)
  const mn = Math.min(buf * 0.5, ...all, 0),
    mx = Math.max(...all, buf * 1.4)
  const X = (d: number) => ml + (d / H) * (w - ml - mr)
  const Y = (v: number) => mt + lineH - ((v - mn) / (mx - mn || 1)) * lineH
  const fY0 = mt + lineH + gap,
    fMid = fY0 + flowH / 2
  const fMax = Math.max(1, ...weeks.flatMap((x) => [x.inflow, x.outflow]))
  const path = (d: number[]) =>
    d.map(
      (v, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1),
    ).join("")
  const ticks = 5,
    step = (mx - mn) / ticks
  const ww = (w - ml - mr) / 13
  if (!w) return <div ref={ref} className="absolute inset-2" />
  return (
    <div ref={ref} className="absolute inset-2 select-none">
      <svg
        width={w}
        height={h}
        role="img"
        aria-label="Thirteen-week cash path with safety buffer, weekly flows and cash events"
      >
        <defs>
          <linearGradient id="cc-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2f7bff" stopOpacity=".28" />
            <stop offset="1" stopColor="#2f7bff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cc-red" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff5a5f" stopOpacity=".05" />
            <stop offset="1" stopColor="#ff5a5f" stopOpacity=".22" />
          </linearGradient>
          <filter id="cc-glow" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* week bands */}
        {Array.from({ length: 13 }, (_, i) => {
          const on = selWeek === i + 1,
            hv = hov === i
          return (
            <g
              key={i}
              onMouseEnter={() => setHov(i)}
              onMouseLeave={() => setHov(null)}
              onClick={() => onWeek(i + 1)}
              className="cursor-pointer"
            >
              <rect
                x={ml + i * ww}
                y={mt}
                width={ww}
                height={fY0 + flowH - mt}
                fill={
                  on
                    ? "rgba(34,211,238,.09)"
                    : hv
                      ? "rgba(47,123,255,.06)"
                      : i % 2
                        ? "rgba(255,255,255,.012)"
                        : "transparent"
                }
                stroke={on ? "#22d3ee" : "none"}
                strokeOpacity=".5"
              />
              <text
                x={ml + i * ww + ww / 2}
                y={h - 6}
                textAnchor="middle"
                fontSize="10"
                fill={on ? "#22d3ee" : "#8ea3cb"}
                fontWeight={on ? 800 : 600}
              >
                W{i + 1}
              </text>
            </g>
          )
        })}
        {/* y grid */}
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const v = mn + step * i
          return (
            <g key={i} pointerEvents="none">
              <line
                x1={ml}
                x2={w - mr}
                y1={Y(v)}
                y2={Y(v)}
                stroke="#17306b"
                strokeOpacity=".7"
              />
              <text
                x={ml - 8}
                y={Y(v) + 3}
                textAnchor="end"
                fontSize="10"
                fill="#5d7099"
                className="num"
              >
                {sh(v)}
              </text>
            </g>
          )
        })}
        <g pointerEvents="none">
          {/* below-buffer zone */}
          <rect
            x={ml}
            y={Y(buf)}
            width={w - ml - mr}
            height={Math.max(0, mt + lineH - Y(buf))}
            fill="url(#cc-red)"
          />
          <line
            x1={ml}
            x2={w - mr}
            y1={Y(buf)}
            y2={Y(buf)}
            stroke="#f5b02e"
            strokeDasharray="5 4"
            strokeWidth="1.5"
          />
          <text
            x={w - mr - 4}
            y={Y(buf) - 5}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fill="#f5b02e"
          >
            Safety buffer {sh(buf)}
          </text>
          {mn < 0 && (
            <line
              x1={ml}
              x2={w - mr}
              y1={Y(0)}
              y2={Y(0)}
              stroke="#ff5a5f"
              strokeOpacity=".6"
            />
          )}
          {lines
            .filter((l) => l.area)
            .map((l) => (
              <path
                key={l.label + "a"}
                d={
                  path(l.data) + `L${X(H)},${mt + lineH}L${X(0)},${mt + lineH}Z`
                }
                fill="url(#cc-area)"
              />
            ))}
          {lines.map((l) => (
            <path
              key={l.label}
              d={path(l.data)}
              fill="none"
              stroke={l.color}
              strokeWidth={l.width ?? 2}
              strokeDasharray={l.dash}
              filter={l.area ? "url(#cc-glow)" : undefined}
              strokeLinejoin="round"
            />
          ))}
          {/* today / time cursor */}
          <line
            x1={X(day)}
            x2={X(day)}
            y1={mt}
            y2={fY0 + flowH}
            stroke="#22d3ee"
            strokeOpacity=".7"
            strokeDasharray="2 3"
          />
          <text
            x={X(day) + 4}
            y={mt + 9}
            fontSize="9.5"
            fontWeight="800"
            fill="#22d3ee"
          >
            {day ? dt(day) : "TODAY"}
          </text>
          {/* low point + breach */}
          <circle
            cx={X(low.d)}
            cy={Y(low.v)}
            r="5"
            fill="#030917"
            stroke={low.v < buf ? "#ff5a5f" : "#38f0a8"}
            strokeWidth="2.5"
          />
          <g
            transform={`translate(${Math.min(w - mr - 120, Math.max(ml + 4, X(low.d) - 60))},${Math.min(mt + lineH - 24, Y(low.v) + 10)})`}
          >
            <rect
              width="120"
              height="20"
              rx="5"
              fill="#0a1836"
              stroke={low.v < buf ? "#ff5a5f" : "#38f0a8"}
              strokeOpacity=".6"
            />
            <text
              x="60"
              y="13.5"
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill={low.v < buf ? "#ff8a8d" : "#38f0a8"}
            >
              Low {sh(low.v)} · {dt(low.d)}
            </text>
          </g>
          {dip >= 0 && (
            <g>
              <line
                x1={X(dip)}
                x2={X(dip)}
                y1={mt}
                y2={mt + lineH}
                stroke="#ff5a5f"
                strokeWidth="1.5"
              />
              <rect
                x={X(dip) - 44}
                y={mt - 2}
                width="88"
                height="16"
                rx="4"
                fill="#5a1018"
              />
              <text
                x={X(dip)}
                y={mt + 9.5}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="800"
                fill="#ffb3b5"
              >
                Breach {dt(dip)}
              </text>
            </g>
          )}
          {/* weekly flow bars */}
          <line x1={ml} x2={w - mr} y1={fMid} y2={fMid} stroke="#17306b" />
          <text
            x={ml - 8}
            y={fY0 + 8}
            textAnchor="end"
            fontSize="9"
            fill="#38f0a8"
          >
            in
          </text>
          <text
            x={ml - 8}
            y={fY0 + flowH}
            textAnchor="end"
            fontSize="9"
            fill="#ff9a3c"
          >
            out
          </text>
          {weeks.map((x, i) => {
            const bw = Math.min(26, ww * 0.42),
              cx = ml + i * ww + ww / 2,
              hi = (x.inflow / fMax) * (flowH / 2 - 2),
              ho = (x.outflow / fMax) * (flowH / 2 - 2)
            return (
              <g key={i}>
                <rect
                  x={cx - bw - 1}
                  y={fMid - hi}
                  width={bw}
                  height={hi}
                  rx="2"
                  fill="#22e0a0"
                  opacity={i + 1 < wkn(day) ? 0.3 : 0.85}
                />
                <rect
                  x={cx + 1}
                  y={fMid}
                  width={bw}
                  height={ho}
                  rx="2"
                  fill="#ff8a45"
                  opacity={i + 1 < wkn(day) ? 0.3 : 0.85}
                />
              </g>
            )
          })}
        </g>
        {/* event markers on the main line */}
        {events.map((e) => {
          const on = selItem === e.id,
            y = mt + lineH - 4
          return (
            <g
              key={e.id}
              className="cursor-pointer"
              onClick={() => onEvent(e.id)}
            >
              <title>{e.label}</title>
              <circle
                cx={X(e.d)}
                cy={y}
                r={on ? 7 : 5}
                fill={
                  e.counted ? (e.t === "in" ? "#22e0a0" : "#ff8a45") : "#030917"
                }
                stroke={e.t === "in" ? "#22e0a0" : "#ff8a45"}
                strokeWidth="2"
                strokeDasharray={e.counted ? undefined : "2 2"}
              />
              {on && (
                <circle
                  cx={X(e.d)}
                  cy={y}
                  r="11"
                  fill="none"
                  stroke="#fff"
                  strokeOpacity=".8"
                />
              )}
            </g>
          )
        })}
      </svg>
      <div className="pointer-events-none absolute left-[62px] top-1 flex gap-3 text-[10.5px] font-bold">
        {lines.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5">
            <svg width="16" height="6">
              <line
                x1="0"
                x2="16"
                y1="3"
                y2="3"
                stroke={l.color}
                strokeWidth="2"
                strokeDasharray={l.dash}
              />
            </svg>
            <span className="text-mut">{l.label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
