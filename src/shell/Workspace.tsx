import { type ReactNode, useState } from "react"
import { Icon } from "../ui/kit"

const openState: Record<string, boolean> = {}

export function useRightPanel(key: string, initial = true) {
  const [open, setOpen] = useState(openState[key] ?? initial)
  return [
    open,
    (v: boolean) => {
      openState[key] = v
      setOpen(v)
    },
  ] as const
}

// Shared command-center layout: KPI strip / central workspace + contextual right panel / bottom activity dock.
export function Workspace({
  id,
  kpis,
  children,
  right,
  rightTitle,
  bottom,
  bottomTitle,
  bottomRight,
  toolbar,
  title,
  centerClass = "",
}: {
  id: string
  kpis?: ReactNode
  children: ReactNode
  right?: ReactNode
  rightTitle?: ReactNode
  bottom?: ReactNode
  bottomTitle?: ReactNode
  bottomRight?: ReactNode
  toolbar?: ReactNode
  title?: ReactNode
  centerClass?: string
}) {
  const [open, setOpen] = useRightPanel(id)
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-2 lg:overflow-hidden">
      {kpis && (
        <div className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-[repeat(auto-fit,minmax(176px,1fr))]">
          {kpis}
        </div>
      )}
      <div className={`flex min-h-0 flex-1 flex-col gap-2 lg:flex-row`}>
        <section className="panel flex min-h-[420px] min-w-0 flex-1 flex-col overflow-hidden lg:min-h-0">
          {(title || toolbar) && (
            <div className="flex min-h-[44px] shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-1.5">
              {title && (
                <div className="mr-auto text-[13px] font-bold">{title}</div>
              )}
              {toolbar}
            </div>
          )}
          <div className={"relative min-h-0 flex-1 " + centerClass}>
            {children}
          </div>
        </section>
        {right &&
          (open ? (
            <aside
              className="panel flex min-h-0 shrink-0 flex-col overflow-hidden lg:w-[340px] xl:w-[368px]"
              aria-label="Details"
            >
              <div className="flex h-[38px] shrink-0 items-center justify-between border-b border-line px-3">
                <span className="label-xs">{rightTitle ?? "Details"}</span>
                <button
                  onClick={() => setOpen(false)}
                  className="grid size-6 place-items-center rounded-md text-mut hover:bg-tile hover:text-ink"
                  aria-label="Collapse details panel"
                >
                  <Icon name="panel" size={14} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">{right}</div>
            </aside>
          ) : (
            <button
              onClick={() => setOpen(true)}
              className="panel hidden w-[38px] shrink-0 flex-col items-center gap-2 py-3 text-mut hover:text-ink lg:flex"
              aria-label="Open details panel"
            >
              <Icon name="panel" size={15} />
              <span className="label-xs [writing-mode:vertical-rl]">
                {rightTitle ?? "Details"}
              </span>
            </button>
          ))}
      </div>
      {bottom && (
        <section className="panel shrink-0 overflow-hidden">
          {(bottomTitle || bottomRight) && (
            <div className="flex h-[34px] items-center gap-2 border-b border-line px-3">
              <span className="label-xs mr-auto">{bottomTitle}</span>
              {bottomRight}
            </div>
          )}
          <div className="max-h-[188px] overflow-auto">{bottom}</div>
        </section>
      )}
    </div>
  )
}
