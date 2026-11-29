import type { Page } from "../model/store"

export const NAV: {
  g: string
  items: { p: Page, l: string, icon: string, d: string }[]
}[] = [
  {
    g: "OPERATE",
    items: [
      {
        p: "world",
        l: "Cash World",
        icon: "world",
        d: "Interactive digital twin of your cash network",
      },
      {
        p: "now",
        l: "Cash Now",
        icon: "now",
        d: "13-week operational cash command center",
      },
      {
        p: "ahead",
        l: "Cash Ahead",
        icon: "ahead",
        d: "12-month planning workspace",
      },
      {
        p: "outlook",
        l: "Strategic Outlook",
        icon: "outlook",
        d: "24–36 month planning, hypothetical by design",
      },
    ],
  },
  {
    g: "PROVE",
    items: [
      {
        p: "evidence",
        l: "Evidence",
        icon: "evidence",
        d: "Source records behind every figure",
      },
      {
        p: "health",
        l: "Data Health",
        icon: "health",
        d: "Missing, stale and uncertain information ranked by impact",
      },
      {
        p: "audit",
        l: "Audit",
        icon: "audit",
        d: "Decision history with reproducible runs",
      },
    ],
  },
  {
    g: "GROW",
    items: [
      {
        p: "scenarios",
        l: "Scenarios",
        icon: "scenarios",
        d: "Simulation command center",
      },
      {
        p: "recovery",
        l: "Revenue Recovery",
        icon: "recovery",
        d: "Money you may be able to recover",
      },
      {
        p: "protection",
        l: "Protection",
        icon: "protection",
        d: "Cash resilience and legitimate outflow options",
      },
    ],
  },
  {
    g: "MANAGE",
    items: [
      {
        p: "actions",
        l: "Actions",
        icon: "actions",
        d: "Action lifecycle from detection to outcome",
      },
      {
        p: "outcomes",
        l: "Outcomes",
        icon: "outcomes",
        d: "Planned versus actual results",
      },
      {
        p: "connections",
        l: "Connections",
        icon: "connections",
        d: "Data sources and access",
      },
      {
        p: "ai",
        l: "AI / MCP",
        icon: "ai",
        d: "Governed tools and Ask Thirvive",
      },
    ],
  },
]
export const PAGE: Record<Page, {
  l: string
  icon: string
  g: string
  d: string
}> = Object.fromEntries(
  NAV.flatMap((g) =>
    g.items.map((i) => [i.p, { l: i.l, icon: i.icon, g: g.g, d: i.d }]),
  ),
) as Record<Page, { l: string, icon: string, g: string, d: string }>
// pages where Live / Simulate / Replay apply to what is shown
export const MODE_PAGES: Page[] = ["world", "now", "ahead"]
export const PATH_PAGES: Page[] = ["world", "now", "scenarios"]
