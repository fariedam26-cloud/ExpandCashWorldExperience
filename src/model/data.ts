// Source data ported from the Thirvive Cash World prototype. Amounts are base EGP and are
// multiplied by the selected business scale factor (k) everywhere they are displayed.

export type Cert = "committed" | "likely" | "uncertain"
export type Flow = "in" | "out"

export interface Item {
  id: string
  t: Flow
  n: string
  r: string
  a: number
  d: number
  c: Cert
  ev?: string
  fr?: string
  hid?: 1
}

export const H = 91
export const BIZ = [
  { n: "Delta Creative Agency", c: "DC", k: 1 },
  { n: "Cairo Clinic Group", c: "CC", k: 1.7 },
  { n: "Nile Distribution", c: "ND", k: 0.6 },
]

const E = (
  id: string,
  t: Flow,
  n: string,
  r: string,
  a: number,
  d: number,
  c: Cert,
  ev: string,
  fr: string,
  x: Partial<Item> = {},
): Item => ({ id, t, n, r, a, d, c, ev, fr, ...x })
// references concatenate the index like the prototype: PAY-0100, PAY-0101, ...
const Qr = (
  l: [string, number][],
  name: string,
  ref: string,
  a: number,
  ev: string,
  fr: string,
) =>
  l.map(([id, d], k) => E(id, "out", name, ref + k, a, d, "committed", ev, fr))

export const BASE: Item[] = [
  E(
    "i1",
    "in",
    "Customer B retainer",
    "INV-1031",
    60000,
    5,
    "committed",
    "Source-linked",
    "Current",
  ),
  E(
    "i2",
    "in",
    "Customer A · Invoice #1042",
    "INV-1042",
    80000,
    31,
    "likely",
    "Document-supported",
    "Stale",
  ),
  E(
    "i3",
    "in",
    "Project Orion milestone",
    "INV-1077",
    45000,
    52,
    "uncertain",
    "Assumption",
    "Needs review",
  ),
  E(
    "i4",
    "in",
    "Customer C retainer",
    "INV-1090",
    90000,
    46,
    "committed",
    "Owner-confirmed",
    "Current",
  ),
  E(
    "i5",
    "in",
    "Customer D milestone",
    "INV-1102",
    50000,
    62,
    "committed",
    "Source-linked",
    "Current",
  ),
  E(
    "i6",
    "in",
    "Customer C retainer",
    "INV-1118",
    90000,
    76,
    "committed",
    "Owner-confirmed",
    "Current",
  ),
  ...Qr(
    [
      ["o1", 8],
      ["o1b", 38],
      ["o1c", 68],
    ],
    "Payroll",
    "PAY-010",
    65000,
    "Derived",
    "Needs review",
  ),
  ...Qr(
    [
      ["o3", 3],
      ["o3b", 33],
      ["o3c", 63],
    ],
    "Office rent",
    "PAY-011",
    25000,
    "Document-supported",
    "Current",
  ),
  ...Qr(
    [
      ["o8", 20],
      ["o8b", 50],
      ["o8c", 80],
    ],
    "Subscriptions",
    "PAY-012",
    8000,
    "Imported",
    "Current",
  ),
  E(
    "o2",
    "out",
    "Supplier A",
    "PAY-0112",
    30000,
    12,
    "committed",
    "Imported",
    "Current",
  ),
  E(
    "o5",
    "out",
    "Supplier B",
    "PAY-0131",
    40000,
    36,
    "committed",
    "Imported",
    "Stale",
  ),
  E(
    "o6",
    "out",
    "Marketing campaign",
    "PAY-0120",
    38000,
    30,
    "likely",
    "Owner-confirmed",
    "Current",
  ),
  E(
    "o7",
    "out",
    "Equipment lease + onboarding",
    "PAY-0122",
    60000,
    34,
    "committed",
    "Document-supported",
    "Current",
  ),
  E(
    "o9",
    "out",
    "Supplier C",
    "PAY-0140",
    35000,
    60,
    "committed",
    "Imported",
    "Current",
  ),
  E(
    "o4",
    "out",
    "Tax payment",
    "PAY-0124",
    20000,
    40,
    "committed",
    "Document-supported",
    "Current",
    { hid: 1 },
  ),
]

export interface Recovery {
  id: string
  k: "Collect" | "Deposit" | "Bill"
  n: string
  s: string
  a: number
  d: number
  rv?: 1
  evidence: string
  eligibility: string
  feasibility: number
  action: string
}
export const RC: Recovery[] = [
  {
    id: "r1",
    k: "Collect",
    n: "Customer E · INV-1018",
    s: "Overdue 12 days, no payment recorded",
    a: 25000,
    d: 30,
    evidence: "Invoice INV-1018 issued 23 Aug · no matching bank receipt",
    eligibility: "Invoice past due under net-30 terms",
    feasibility: 0.85,
    action: "Send a reminder with the invoice reference",
  },
  {
    id: "r2",
    k: "Deposit",
    n: "Project Orion · required deposit",
    s: "Deposit due under contract, not yet requested",
    a: 15000,
    d: 33,
    evidence: "Signed contract clause 4.2: 30% deposit on kickoff",
    eligibility: "Contract requires a deposit before work continues",
    feasibility: 0.7,
    action: "Request the contractual deposit",
  },
  {
    id: "r3",
    k: "Bill",
    n: "Atlas rollout · earned milestone",
    s: "Work delivered, no invoice found",
    a: 10000,
    d: 34,
    rv: 1,
    evidence:
      "Delivery log shows milestone 2 completed · no invoice in records",
    eligibility: "Needs owner confirmation that the work was delivered",
    feasibility: 0.6,
    action: "Send invoice for the delivered milestone",
  },
]

export interface Protect {
  id: string
  n: string
  v: number
  s: string
  x: Record<string, number>
  relief: string
  cost: string
  tradeoff: string
  risk: string
}
export const PP: Protect[] = [
  {
    id: "p1",
    n: "Supplier B paid 14 days later",
    v: 40000,
    s: "Timing request on a payable with a legitimate change path. Payroll, rent and tax have none.",
    x: { o5: 14 },
    relief: "Moves 40K out of the pressure window by two weeks",
    cost: "No fee under current terms; may use goodwill",
    tradeoff: "Supplier must agree; future terms may tighten",
    risk: "Medium: supplier can decline",
  },
  {
    id: "p2",
    n: "Defer marketing campaign 30 days",
    v: 38000,
    s: "Discretionary and eligible to move.",
    x: { o6: 30 },
    relief: "Moves 38K a full month later",
    cost: "Campaign launches later; possible lost leads",
    tradeoff: "Slower pipeline growth in the next quarter",
    risk: "Low: fully within your control",
  },
]

export const SOLVE_W: Record<string, number> = {
  r1: 1,
  r2: 2,
  r3: 2,
  p1: 3,
  p2: 2,
}

export interface Assumptions {
  custDelay: number // days all money-in arrives later
  supShift: number // days supplier payments move later
  revenue: number // daily sales factor
  costs: number // money-out factor
  discretionary: number // share of marketing + subscriptions removed
  hireDay: number | null // day a new hire starts (monthly cost from then)
  hireCost: number
  fundingDay: number | null // hypothetical facility drawdown day
  fundingAmt: number
  sh: Record<string, number> // per-item day shifts
}
export const NO_ASSUMPTIONS: Assumptions = {
  custDelay: 0,
  supShift: 0,
  revenue: 1,
  costs: 1,
  discretionary: 0,
  hireDay: null,
  hireCost: 18000,
  fundingDay: null,
  fundingAmt: 50000,
  sh: {},
}

export const PRESETS: {
  id: string
  n: string
  w: string
  o: Partial<Assumptions>
}[] = [
  {
    id: "late",
    n: "Customer A pays 14 days later",
    o: { sh: { i2: 14 } },
    w: "Customer A's 80K moves 14 days later. It only counts in the Expected Path, so switch to Expected Path to see the change.",
  },
  {
    id: "sup",
    n: "Supplier B pays 14 days later",
    o: { sh: { o5: 14 } },
    w: "The 40K payment to Supplier B moves two weeks later.",
  },
  {
    id: "cost",
    n: "Costs rise 10%",
    o: { costs: 1.1 },
    w: "Every payment going out is 10% larger.",
  },
  {
    id: "sales",
    n: "Daily sales fall 15%",
    o: { revenue: 0.85 },
    w: "Daily sales add 15% less each day.",
  },
  {
    id: "hire",
    n: "Hire a designer in week 5",
    o: { hireDay: 28 },
    w: "A new monthly salary of 18K starts on day 28 and repeats every 30 days.",
  },
  {
    id: "fund",
    n: "Draw a 50K facility in week 6",
    o: { fundingDay: 35 },
    w: "A hypothetical 50K facility is drawn on day 35. It is never counted in your real Cash Path.",
  },
]

export const SEASON = [1, 1, 1, 0.9, 0.85, 0.8, 0.9, 1, 1.1, 1.15, 1.1, 1]
export const MONTHS = [
  "Oct",
  "Nov",
  "Dec",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
]

export type DistrictId = "d:cust" | "d:sup" | "d:pay" | "d:tax" | "d:fin" | "d:ops" | "d:rec"
export const DISTRICTS: Record<DistrictId, {
  n: string
  sg: "+" | "−"
  e: string
  color: string
  role: string
}> = {
  "d:cust": {
    n: "Customers",
    sg: "+",
    e: "No money-in items.",
    color: "#34e0a1",
    role: "Retainers, invoices and milestones owed to you",
  },
  "d:sup": {
    n: "Suppliers",
    sg: "−",
    e: "No supplier payments.",
    color: "#ff5a4d",
    role: "Supplier payables and their terms",
  },
  "d:ops": {
    n: "Operations",
    sg: "−",
    e: "No operating costs.",
    color: "#8b7dff",
    role: "Rent, subscriptions, equipment and marketing",
  },
  "d:pay": {
    n: "Payroll",
    sg: "−",
    e: "No payroll items.",
    color: "#ffc933",
    role: "Salaries: a required obligation",
  },
  "d:tax": {
    n: "Taxes",
    sg: "−",
    e: "No tax payment added yet. Add one in Data Health.",
    color: "#ff9a3c",
    role: "Tax obligations: required, fixed dates",
  },
  "d:fin": {
    n: "Financing",
    sg: "+",
    e: "Funding is scenario-only: a hypothetical facility never counts in your cash path.",
    color: "#35d2ff",
    role: "Credit facilities and funding alternatives",
  },
  "d:rec": {
    n: "Recovery Dock",
    sg: "+",
    e: "No recoverable money found.",
    color: "#f5b84b",
    role: "Money you may be able to recover. Never counted until it is real.",
  },
}

export const districtOf = (x: Item): DistrictId => {
  if (x.t === "in") return x.r.startsWith("REC-") ? "d:rec" : "d:cust"
  if (/payroll|salary/i.test(x.n)) return "d:pay"
  if (/tax/i.test(x.n)) return "d:tax"
  if (/supplier|packaging/i.test(x.n)) return "d:sup"
  return "d:ops"
}
export const isSupplier = (x: Item) =>
  x.t === "out" && /supplier|packaging/i.test(x.n)
export const isDiscretionary = (x: Item) =>
  x.t === "out" && /marketing|subscription/i.test(x.n)
export const isRequired = (x: Item) =>
  x.t === "out" && /payroll|rent|tax/i.test(x.n)
