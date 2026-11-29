import { act, awaiting, openFindings, useApp } from "../model/store"
import { Icon } from "../ui/kit"
import { LOGO_URL } from "../ui/logo"
import { NAV } from "./nav"

export function Sidebar({
  collapsed,
  onToggle,
}: {
  collapsed: boolean
  onToggle: () => void
}) {
  const s = useApp()
  const badges: Partial<Record<string, { n: number, tone: string }>> = {
    health: {
      n: openFindings(s).filter((f) => f.kind !== "optional").length,
      tone: "#f5d34a",
    },
    actions: { n: awaiting(s), tone: "#2f7bff" },
    outcomes: {
      n: s.TK.filter((t) => t.s === "Executed" && !t.o).length,
      tone: "#22d3ee",
    },
  }
  return (
    <aside
      className={`relative z-20 flex h-full shrink-0 flex-col border-r border-line bg-[linear-gradient(180deg,#071230,#040a1c)] transition-[width] duration-200 ${
        collapsed ? "w-[60px]" : "w-[212px]"
      }`}
    >
      <div
        className={`flex h-[52px] items-center gap-2.5 border-b border-line ${
          collapsed ? "justify-center px-0" : "px-4"
        }`}
      >
        <img
          src={LOGO_URL}
          width={26}
          height={26}
          alt=""
          className="rounded-[7px] shadow-[0_0_14px_rgba(129,140,248,.45)]"
        />
        {!collapsed && (
          <div className="leading-tight">
            <div className="text-[15px] font-extrabold tracking-tight">
              Thirvive
            </div>
            <div className="text-[9.5px] font-semibold text-mut">
              Financial digital twin
            </div>
          </div>
        )}
      </div>
      <nav
        className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-2"
        aria-label="Main"
      >
        {NAV.map((g) => (
          <div key={g.g} className="mb-2">
            {collapsed ? (
              <div className="mx-auto my-2 h-px w-6 bg-line" />
            ) : (
              <div className="label-xs px-2 pb-1 pt-2 !text-[9.5px] !text-dim">
                {g.g}
              </div>
            )}
            {g.items.map((it) => {
              const on = s.page === it.p,
                b = badges[it.p]
              return (
                <button
                  key={it.p}
                  onClick={() => act.nav(it.p)}
                  title={collapsed ? it.l : it.d}
                  aria-current={on ? "page" : undefined}
                  className={`group relative mb-[2px] flex w-full items-center gap-2.5 rounded-lg py-[7px] text-[12.5px] font-semibold transition ${
                    collapsed ? "justify-center px-0" : "px-2.5"
                  } ${
                    on
                      ? "bg-[linear-gradient(90deg,rgba(47,123,255,.28),rgba(47,123,255,.06))] text-white shadow-[inset_0_0_0_1px_rgba(61,111,232,.55)]"
                      : "text-mut hover:bg-white/[.03] hover:text-ink"
                  }`}
                >
                  {on && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-cyan shadow-[0_0_10px_#22d3ee]" />
                  )}
                  <Icon
                    name={it.icon}
                    size={16}
                    className={on ? "text-cyan" : ""}
                  />
                  {!collapsed && (
                    <span className="flex-1 truncate text-left">{it.l}</span>
                  )}
                  {b &&
                    b.n > 0 &&
                    (collapsed ? (
                      <span
                        className="absolute right-2 top-1 size-2 rounded-full"
                        style={{ background: b.tone }}
                      />
                    ) : (
                      <span
                        className="num rounded-md px-1.5 text-[10px] font-extrabold text-[#06122b]"
                        style={{ background: b.tone }}
                      >
                        {b.n}
                      </span>
                    ))}
                </button>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-2">
        {collapsed ? (
          <div
            className="grid place-items-center py-1 text-ok"
            title="Private workspace · saved only in this browser · Owner access"
          >
            <Icon name="lock" size={15} />
          </div>
        ) : (
          <div className="rounded-lg border border-[#0c5a40] bg-[#06281e]/60 p-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-ok">
              <Icon name="lock" size={13} /> Private workspace
            </div>
            <div className="mt-0.5 text-[10px] leading-snug text-mut">
              Saved only in this browser. Connected ≠ Shared ≠ Discoverable.
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 border-t border-[#0c5a40]/70 pt-1.5 text-[10px] text-mut">
              <Icon name="user" size={12} /> Owner access · full control
            </div>
          </div>
        )}
        <button
          onClick={onToggle}
          className="btn-ghost btn mt-1.5 w-full justify-center !text-[11px] !text-mut"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <Icon name={collapsed ? "right" : "left"} size={14} />
          {!collapsed && "Collapse"}
        </button>
      </div>
    </aside>
  )
}
