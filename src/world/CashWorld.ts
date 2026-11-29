import * as THREE from "three"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import type { Cert, DistrictId } from "../model/data"
import { LOGO_SVG } from "../ui/logo"

export interface WorldItem {
  id: string
  t: "in" | "out"
  c: Cert
  u: number
  district: DistrictId
  amount: string
  ref: string
  soon: boolean
}
export interface WorldDistrict {
  v: string
  s: string
  c: string
  warn: boolean
  name: string
  icon: string
}
export interface WorldView {
  sel: string | null
  items: WorldItem[]
  districts: Record<DistrictId, WorldDistrict>
  core: {
    name: string
    cash: string
    status: string
    color: string
    low: boolean
    buffer: number
    spend: number
  }
  fog: boolean
  sales: string
  pressure: DistrictId[]
  running: DistrictId | null
  mode: "live" | "simulate" | "replay"
  alert: boolean
}

// Block grid: 45-unit city blocks separated by roads at ±22.5, ±67.5, ±112.5 …
const B = 45
export const LAYOUT: Record<DistrictId, { p: [number, number], h: number }> = {
  "d:ops": { p: [-B, -B], h: 26 },
  "d:sup": { p: [0, -B], h: 16 },
  "d:cust": { p: [-B, 0], h: 24 },
  "d:fin": { p: [B, 0], h: 22 },
  "d:pay": { p: [-B, B], h: 24 },
  "d:tax": { p: [0, B], h: 18 },
  "d:rec": { p: [2 * B, B], h: 16 },
}
const FOG_P: [number, number] = [-B, 2 * B]
const SALES_PATH: [number, number][] = [
  [160, -22.5],
  [60, -22.5],
  [26, -22.5],
  [14, -14],
]
// Routes run district → Cash Core along the road grid
const ROUTES: Record<DistrictId, [number, number][]> = {
  "d:cust": [
    [-31, 0],
    [-22.5, 0],
    [-15, 0],
  ],
  "d:sup": [
    [0, -31],
    [0, -22.5],
    [0, -15],
  ],
  "d:fin": [
    [31, 0],
    [22.5, 0],
    [15, 0],
  ],
  "d:tax": [
    [0, 31],
    [0, 22.5],
    [0, 15],
  ],
  "d:ops": [
    [-B, -31],
    [-B, -24.5],
    [-41, -22.5],
    [-26, -22.5],
    [-22, -20],
    [-12, -12],
  ],
  "d:pay": [
    [-B, 31],
    [-B, 24.5],
    [-41, 22.5],
    [-26, 22.5],
    [-22, 20],
    [-12, 12],
  ],
  "d:rec": [
    [2 * B, 33],
    [2 * B, 24.5],
    [86, 22.5],
    [40, 22.5],
    [26, 22.5],
    [22, 20],
    [12, 12],
  ],
}
const IN_ROUTES: DistrictId[] = ["d:cust", "d:fin", "d:rec"]

type Pick = THREE.Object3D & { userData: { id?: string } }

export class CashWorld {
  private R: THREE.WebGLRenderer
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private S = new THREE.Scene()
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -800, 1200)
  private W = 1
  private Hh = 1
  private ro: ResizeObserver
  private raf = 0
  private alive = true
  private picks: Pick[] = []
  private labels: HTMLDivElement
  private L: Record<string, HTMLElement> = {}
  private html: Record<string, string> = {}
  private view: WorldView | null = null
  // camera state (goal + current, eased each frame)
  private tgt = new THREE.Vector3()
  private tgtGoal = new THREE.Vector3()
  private theta = Math.PI / 4
  private thetaGoal = Math.PI / 4
  private zoom = 0.92
  private zoomGoal = 0.92
  private phi = 0.6
  private insets = { left: 0, right: 0, top: 0, bottom: 0 }
  private ptrs = new Map<number, { x: number, y: number }>()
  private drag: {
    x: number
    y: number
    rot: boolean
    moved: boolean
    pinch?: number
  } | null = null
  private curves = {} as Record<DistrictId, THREE.CatmullRomCurve3>
  private tubes =
    {} as Record<DistrictId, THREE.Mesh<THREE.TubeGeometry, THREE.MeshBasicMaterial>>
  private packets = {} as Record<DistrictId, THREE.Mesh[]>
  private pads = {} as Record<DistrictId, {
    pad: THREE.Mesh
    glow: THREE.Sprite
    group: THREE.Group
  }>
  private trucks: Record<string, {
    g: THREE.Group
    mats: THREE.Material[]
    edge: THREE.LineSegments
    u: number
    lane: number
    vis: boolean
  }> = {}
  private salesCurve!: THREE.CatmullRomCurve3
  private salesDots: THREE.Mesh[] = []
  private cars: {
    m: THREE.Mesh
    axis: "x" | "z"
    line: number
    dir: number
    pos: number
    speed: number
  }[] = []
  private orbs: THREE.Mesh[] = []
  private ring!: THREE.Mesh
  private coreRing!: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  private roof!: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>
  private crates = new THREE.Group()
  private crateKey = ""
  private fogMesh!: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>
  private dispatch!: THREE.Mesh
  private dispatchT = -1
  private edge!: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>
  private leds: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = []
  private hoverId: string | null = null
  private canvas: HTMLCanvasElement

  constructor(
    private host: HTMLElement,
    private onSelect: (id: string) => void,
  ) {
    this.canvas = document.createElement("canvas")
    this.canvas.className = "absolute inset-0 h-full w-full block touch-none"
    this.canvas.setAttribute(
      "aria-label",
      "Cash World: interactive isometric map of your cash network. Drag to pan, right-drag or shift-drag to rotate, scroll to zoom, click a building to inspect it.",
    )
    this.canvas.setAttribute("role", "img")
    host.appendChild(this.canvas)
    this.labels = document.createElement("div")
    this.labels.className = "wl-layer"
    host.appendChild(this.labels)
    this.labels.addEventListener("click", (e) => {
      const el = (e.target as HTMLElement).closest(
        "[data-id]",
      ) as HTMLElement | null
      if (el) this.onSelect(el.dataset.id!)
    })

    this.R = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    })
    this.R.shadowMap.enabled = true
    this.R.shadowMap.type = THREE.PCFSoftShadowMap
    this.R.setPixelRatio(Math.min(2, devicePixelRatio))
    this.composer = new EffectComposer(this.R)
    this.composer.addPass(new RenderPass(this.S, this.cam))
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(256, 256),
      0.7,
      0.45,
      0.6,
    )
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())

    this.build()
    this.bindInput()
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(host)
    this.resize()
    this.loop()
  }

  // ---------- public camera API ----------
  zoomBy(f: number) {
    this.zoomGoal = THREE.MathUtils.clamp(this.zoomGoal * f, 0.55, 3.6)
  }
  rotate(dir: number) {
    this.thetaGoal += (dir * Math.PI) / 4
  }
  reset() {
    this.tgtGoal.set(0, 0, 0)
    this.thetaGoal =
      Math.PI / 4 +
      Math.round((this.thetaGoal - Math.PI / 4) / (2 * Math.PI)) * 2 * Math.PI
    this.zoomGoal = 0.92
  }
  focus(id: string) {
    const p = this.posOf(id)
    if (!p) return
    this.tgtGoal.set(p.x, 0, p.z)
    this.zoomGoal = Math.max(this.zoomGoal, id === "vault" ? 1.6 : 2)
  }
  setInsets(i: Partial<typeof this.insets>) {
    Object.assign(this.insets, i)
    this.applyFrustum()
  }
  get zoomLevel() {
    return this.zoomGoal
  }

  update(v: WorldView) {
    this.view = v
    const sel = v.sel
    // core
    const cc = v.core.low ? 0xff6a5a : 0x3d8bff
    this.roof.material.color.set(cc)
    this.roof.material.emissive.set(cc)
    this.coreRing.material.color.set(v.core.color)
    const key = v.core.buffer + "," + v.core.spend
    if (key !== this.crateKey) {
      this.crateKey = key
      while (this.crates.children.length)
        this.crates.remove(this.crates.children[0])
      for (let k = 0; k < v.core.buffer + v.core.spend; k++) {
        const i = k % 4,
          j = Math.floor(k / 4)
        this.box(
          2.6,
          2,
          2.6,
          k < v.core.buffer ? 0x3d73e0 : 0xe2c2a0,
          12 + i * 3.1,
          1,
          4 + j * 3.1,
          this.crates,
        )
      }
    }
    // districts
    for (const k of Object.keys(LAYOUT) as DistrictId[]) {
      const d = v.districts[k],
        P = this.pads[k]
      const col = new THREE.Color(d.c)
      ;(P.pad.material as THREE.MeshBasicMaterial).color.copy(col)
      ;(P.pad.material as THREE.MeshBasicMaterial).opacity =
        sel === k ? 0.42 : 0.2
      P.glow.material.color.copy(col)
      const focusRoute =
        !sel || sel === "vault" || !(sel in LAYOUT) ? true : sel === k
      const itemRoute = v.items.find((x) => x.id === sel)?.district
      const bright = itemRoute ? itemRoute === k : focusRoute
      const tm = this.tubes[k].material
      tm.opacity = bright ? 1 : 0.22
      this.tubes[k].scale.setScalar(1)
      this.packets[k].forEach((p) => {
        p.visible = bright
      })
    }
    this.fogMesh.visible = v.fog
    const ec =
      v.mode === "simulate"
        ? 0xff9a3c
        : v.mode === "replay"
          ? 0xa78bfa
          : 0x22d3ee
    this.edge.material.color.set(ec)
    // trucks
    const seen = new Set<string>()
    const byRoute: Record<string, WorldItem[]> = {}
    for (const it of v.items) (byRoute[it.district] ||= []).push(it)
    for (const list of Object.values(byRoute)) {
      list.sort((a, b) => a.u - b.u)
      list.forEach((it, i) => {
        seen.add(it.id)
        let o = this.trucks[it.id]
        if (!o) o = this.trucks[it.id] = this.mkTruck(it)
        o.lane = i % 2 ? 1 : -1
        o.vis = true
        o.g.visible = true
        const op = it.c === "committed" ? 1 : it.c === "likely" ? 0.62 : 0.38
        o.mats.forEach((m) => {
          m.transparent = op < 1
          m.opacity = op
        })
        o.edge.visible = it.c === "uncertain" || sel === it.id
        ;(o.edge.material as THREE.LineBasicMaterial).color.set(
          sel === it.id ? 0x22d3ee : 0x8ea3cb,
        )
        o.g.userData.u = it.u
      })
    }
    for (const [id, o] of Object.entries(this.trucks))
      if (!seen.has(id)) {
        o.vis = false
        o.g.visible = false
      }
    if (v.running && this.dispatchT < 0) this.dispatchT = 0
    this.syncLabels()
  }

  dispose() {
    this.alive = false
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    this.S.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose()
    })
    this.composer.dispose()
    this.R.dispose()
    this.canvas.remove()
    this.labels.remove()
  }

  // ---------- scene construction ----------
  private M(c: number) {
    return new THREE.MeshLambertMaterial({ color: c })
  }
  private box(
    w: number,
    h: number,
    d: number,
    c: number,
    x: number,
    y: number,
    z: number,
    p?: THREE.Object3D,
    cast = true,
  ) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.M(c))
    m.position.set(x, y, z)
    m.castShadow = cast
    m.receiveShadow = true
    ;(p || this.S).add(m)
    return m
  }
  private winTex = (() => {
    let sd = 11
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
    const c = document.createElement("canvas")
    c.width = 64
    c.height = 128
    const g = c.getContext("2d")!
    g.fillStyle = "#c9b796"
    g.fillRect(0, 0, 64, 128)
    for (let y = 6; y < 124; y += 10)
      for (let x = 5; x < 60; x += 9) {
        g.fillStyle =
          rnd() < 0.55 ? (rnd() < 0.2 ? "#ffe9b8" : "#ffd98a") : "#38466a"
        g.fillRect(x, y, 5, 6)
      }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  private winMat = new THREE.MeshLambertMaterial({
    map: this.winTex,
    emissiveMap: this.winTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.55,
  })
  private roofMats: Record<number, THREE.MeshLambertMaterial> = {}
  private nb(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    g?: THREE.Object3D,
    rc = 0x20305f,
    mat?: THREE.Material,
  ) {
    const rm = (this.roofMats[rc] ||= new THREE.MeshLambertMaterial({
        color: rc,
      })),
      m = mat || this.winMat
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
      m,
      m,
      rm,
      rm,
      m,
      m,
    ])
    b.position.set(x, y, z)
    b.castShadow = b.receiveShadow = true
    ;(g || this.S).add(b)
    return b
  }
  private glowTex = (() => {
    const c = document.createElement("canvas")
    c.width = c.height = 64
    const g = c.getContext("2d")!,
      r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, "rgba(255,255,255,1)")
    r.addColorStop(0.3, "rgba(255,255,255,.35)")
    r.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  })()
  private gs(
    x: number,
    y: number,
    z: number,
    c: number,
    sc: number,
    o = 0.7,
    p?: THREE.Object3D,
  ) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: c,
        transparent: true,
        opacity: o,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    s.position.set(x, y, z)
    s.scale.setScalar(sc)
    ;(p || this.S).add(s)
    return s
  }
  private tree(x: number, z: number, s = 1, p?: THREE.Object3D) {
    const tm = (this.treeMats ||= [
      this.M(0x1f8f6a),
      this.M(0x2a9d6e),
      this.M(0x187a5c),
    ])
    const tg = (this.treeGeo ||= new THREE.IcosahedronGeometry(2.2, 0))
    const trunk = (this.trunkGeo ||= new THREE.BoxGeometry(0.6, 2.4, 0.6))
    const g = new THREE.Group()
    const t = new THREE.Mesh(trunk, this.M(0x3a2a40))
    t.position.y = 1.2
    g.add(t)
    const c = new THREE.Mesh(tg, tm[Math.floor(((x * 7 + z * 13) % 3) + 3) % 3])
    c.position.y = 3.8
    c.castShadow = true
    g.add(c)
    g.position.set(x, 0, z)
    g.scale.setScalar(s)
    ;(p || this.S).add(g)
  }
  private treeMats?: THREE.MeshLambertMaterial[]
  private treeGeo?: THREE.IcosahedronGeometry
  private trunkGeo?: THREE.BoxGeometry
  private carMats = [
    0xe8eefc, 0x2f6fe0, 0xd8453a, 0x3a3f4e, 0xf2c14e, 0x35c28a, 0xb9c2d6,
  ].map((c) => new THREE.MeshLambertMaterial({ color: c }))
  private carGeo = new THREE.BoxGeometry(2.4, 1, 1.2)
  private parked(
    g: THREE.Object3D,
    x: number,
    z: number,
    w: number,
    d: number,
    n: number,
  ) {
    this.box(w, 0.12, d, 0x1c2744, x, 0.08, z, g, false)
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(this.carGeo, this.carMats[(i * 5) % 7])
      c.position.set(
        x - w / 2 + 2 + (i % 7) * 2.8,
        0.55,
        z - d / 2 + 1.8 + Math.floor(i / 7) * 3.2,
      )
      g.add(c)
    }
  }
  private cols(g: THREE.Object3D, x: number, z: number, n: number, h = 7) {
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, h, 10),
        this.M(0xcfd8ff),
      )
      c.position.set(x + i * 3, h / 2, z)
      c.castShadow = true
      g.add(c)
    }
  }
  private mkTruckModel(c: number) {
    const g = new THREE.Group(),
      mats: THREE.Material[] = []
    const add = (
      w: number,
      h: number,
      d: number,
      col: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const b = this.box(w, h, d, col, x, y, z, g)
      mats.push(b.material as THREE.Material)
      return b
    }
    add(5.6, 2.8, 2.6, 0xf7f9fc, -0.8, 2.1, 0)
    const stripe = add(5.7, 0.35, 2.7, c, -0.8, 3.6, 0)
    ;(stripe.material as THREE.MeshLambertMaterial).emissive.set(c)
    ;(stripe.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.6
    add(2, 2.2, 2.5, 0x2657cf, 2.7, 1.7, 0)
    for (const [x, z] of [
      [-2.6, 1.4],
      [-2.6, -1.4],
      [2.8, 1.4],
      [2.8, -1.4],
    ]) {
      const w = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.6, 0.5, 12),
        this.M(0x232b41),
      )
      w.rotation.x = Math.PI / 2
      w.position.set(x, 0.6, z)
      g.add(w)
      mats.push(w.material as THREE.Material)
    }
    return { g, mats }
  }
  private mkTruck(it: WorldItem) {
    const { g, mats } = this.mkTruckModel(it.t === "in" ? 0x2eefc8 : 0xff8a45)
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(9.6, 4.6, 3.6)),
      new THREE.LineBasicMaterial({ color: 0x8ea3cb }),
    )
    edge.position.set(0.2, 2.4, 0)
    g.add(edge)
    g.scale.setScalar(0.62)
    g.userData.id = it.id
    this.S.add(g)
    this.picks.push(g)
    const curve = this.curves[it.district]
    const u0 = it.t === "in" ? it.u : 1 - it.u
    const p = curve.getPoint(THREE.MathUtils.clamp(u0, 0, 1))
    g.position.set(p.x, 0, p.z)
    return { g, mats, edge, u: it.u, lane: 1, vis: true }
  }

  private build() {
    const S = this.S,
      bg = 0x060d22
    S.background = new THREE.Color(bg)
    S.fog = new THREE.Fog(bg, 420, 900)
    S.add(new THREE.HemisphereLight(0x7d93e8, 0x0a1024, 2.4))
    const sun = new THREE.DirectionalLight(0xa9bcff, 1.6)
    sun.position.set(-80, 140, 60)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, {
      left: -170,
      right: 170,
      top: 170,
      bottom: -170,
      far: 500,
    })
    sun.shadow.bias = -0.0005
    S.add(sun)
    sun.shadow.camera.updateProjectionMatrix()

    // diorama plate with a glowing rim (colour follows Live / Simulate / Replay)
    const PW = 340
    const plate = this.box(PW, 8, PW, 0x0e1a3a, 0, -4, 0, S, false)
    ;(plate.material as THREE.MeshLambertMaterial).color.set(0x111e40)
    this.edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(PW + 0.4, 8.2, PW + 0.4)),
      new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.9,
      }),
    )
    this.edge.position.y = -4
    S.add(this.edge)
    const grid = new THREE.GridHelper(1400, 140, 0x1a2a5a, 0x0e1838)
    grid.position.y = -8.1
    S.add(grid)

    // water along the east edge
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(48, 0.4, PW),
      new THREE.MeshLambertMaterial({ color: 0x0d3a7a, emissive: 0x08245a }),
    )
    water.position.set(PW / 2 - 24, 0.05, 0)
    S.add(water)
    for (let z = -150; z <= 150; z += 30)
      this.gs(PW / 2 - 24, 1, z, 0x2a6bff, 26, 0.25)

    // roads
    const roadM = new THREE.MeshLambertMaterial({ color: 0x1d2847 }),
      dashM = new THREE.MeshBasicMaterial({ color: 0x4e6bd8 })
    const lines = [-157.5, -112.5, -67.5, -22.5, 22.5, 67.5, 112.5].filter(
      (v) => v < PW / 2 - 48 || v < 0,
    )
    for (const v of lines) {
      const rx = new THREE.Mesh(new THREE.BoxGeometry(PW - 50, 0.1, 7), roadM)
      rx.position.set(-25, 0.06, v)
      rx.receiveShadow = true
      S.add(rx)
      const rz = new THREE.Mesh(new THREE.BoxGeometry(7, 0.1, PW), roadM)
      rz.position.set(v, 0.07, 0)
      rz.receiveShadow = true
      S.add(rz)
    }
    const dash = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.4, 0.06, 0.24),
      dashM,
      2000,
    )
    let di = 0
    const mtx = new THREE.Matrix4(),
      rotY = new THREE.Matrix4().makeRotationY(Math.PI / 2)
    for (const v of lines)
      for (let t = -165; t < 140; t += 6) {
        if (di < 1998) {
          mtx.makeTranslation(t, 0.13, v)
          dash.setMatrixAt(di++, mtx)
        }
        if (di < 1998) {
          mtx.makeTranslation(v, 0.14, t).multiply(rotY)
          dash.setMatrixAt(di++, mtx)
        }
      }
    dash.count = di
    S.add(dash)

    // street lamps
    const poleG = new THREE.BoxGeometry(0.3, 4, 0.3),
      poleM = this.M(0x3a4666)
    for (const v of lines)
      for (let t = -150; t < 130; t += 22) {
        for (const [x, z] of [
          [t, v + 4.6],
          [v + 4.6, t],
        ]) {
          const pm = new THREE.Mesh(poleG, poleM)
          pm.position.set(x, 2, z)
          S.add(pm)
          this.gs(x, 4.2, z, 0xffd98a, 4.5, 0.75)
        }
      }

    // Cash Core plaza + tower
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(19, 64),
      new THREE.MeshLambertMaterial({ color: 0x1a2c55, emissive: 0x0a1a3a }),
    )
    plaza.rotation.x = -Math.PI / 2
    plaza.position.y = 0.12
    S.add(plaza)
    ;([
      [13, 0x22e4ff],
      [15.4, 0x3d73ff],
      [17.8, 0x35e8a0],
    ] as [number, number][]).forEach(([r, c]) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(r, r + 0.45, 96),
        new THREE.MeshBasicMaterial({ color: c, side: 2 }),
      )
      m.rotation.x = -Math.PI / 2
      m.position.y = 0.16
      S.add(m)
    })
    this.coreRing = new THREE.Mesh(
      new THREE.RingGeometry(19.6, 20.6, 96),
      new THREE.MeshBasicMaterial({
        color: 0x34e0a1,
        side: 2,
        transparent: true,
        opacity: 0.8,
      }),
    )
    this.coreRing.rotation.x = -Math.PI / 2
    this.coreRing.position.y = 0.2
    S.add(this.coreRing)
    this.orbs = [0x34e0a1, 0x3d73ff, 0xff9a3c].map((c) => {
      const o = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 12, 8),
        new THREE.MeshBasicMaterial({ color: c }),
      )
      S.add(o)
      return o
    })
    const VG = new THREE.Group()
    VG.userData.id = "vault"
    S.add(VG)
    this.picks.push(VG)
    const bm = new THREE.MeshLambertMaterial({
      map: this.winTex,
      emissiveMap: this.winTex,
      emissive: 0x4a8bff,
      emissiveIntensity: 1.25,
      color: 0x8fb4ff,
    })
    this.nb(15, 13, 13, 0, 6.5, -2, VG, 0x1b2a5e, bm)
    this.nb(11, 9, 10, 0, 17.5, -2, VG, 0x1b2a5e, bm)
    this.nb(6.6, 6, 6.6, 0, 25, -2, VG, 0x1b2a5e, bm)
    this.roof = (this.box(
      7,
      0.7,
      7,
      0x3d8bff,
      0,
      28.3,
      -2,
      VG,
    ) as THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>)
    this.roof.material.emissive.set(0x3d8bff)
    ;[-4.5, 0, 4.5].forEach((x) =>
      (this.box(3.2, 4.4, 0.4, 0x3d8bff, x, 2.2, 4.6, VG)
        .material as THREE.MeshLambertMaterial).emissive.set(0x3d8bff),
    )
    {
      const lc = document.createElement("canvas")
      lc.width = lc.height = 256
      const lt = new THREE.CanvasTexture(lc)
      lt.colorSpace = THREE.SRGBColorSpace
      const img = new Image()
      img.onload = () => {
        lc.getContext("2d")!.drawImage(img, 0, 0, 256, 256)
        lt.needsUpdate = true
      }
      img.src = "data:image/svg+xml;utf8," + encodeURIComponent(LOGO_SVG)
      const lp = new THREE.Mesh(
        new THREE.PlaneGeometry(5.8, 5.8),
        new THREE.MeshBasicMaterial({
          map: lt,
          transparent: true,
          alphaTest: 0.5,
        }),
      )
      lp.rotation.x = -Math.PI / 2
      const lg = new THREE.Group()
      lg.rotation.y = Math.PI / 4
      lg.position.set(0, 28.7, -2)
      lg.add(lp)
      VG.add(lg)
    }
    S.add(this.crates)
    this.gs(0, 2, 0, 0x22e4ff, 70, 0.4)
    this.gs(0, 29, -2, 0x3d8bff, 18, 0.85)

    // routes
    for (const k of Object.keys(ROUTES) as DistrictId[]) {
      const pts = ROUTES[k].map(([x, z]) => new THREE.Vector3(x, 0.5, z))
      const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.15)
      this.curves[k] = curve
      const col = new THREE.Color(DCOL[k])
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 80, 0.55, 8),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 1,
        }),
      )
      S.add(tube)
      this.tubes[k] = tube
      this.packets[k] = [0, 1, 2, 3].map(() => {
        const p = new THREE.Mesh(
          new THREE.BoxGeometry(2, 1, 1.2),
          new THREE.MeshBasicMaterial({
            color: col.clone().multiplyScalar(1.4),
          }),
        )
        S.add(p)
        return p
      })
    }
    this.salesCurve = new THREE.CatmullRomCurve3(
      SALES_PATH.map(([x, z]) => new THREE.Vector3(x, 0.8, z)),
      false,
      "catmullrom",
      0.15,
    )
    const salesTube = new THREE.Mesh(
      new THREE.TubeGeometry(this.salesCurve, 60, 0.3, 6),
      new THREE.MeshBasicMaterial({
        color: 0x2eb2b1,
        transparent: true,
        opacity: 0.55,
      }),
    )
    salesTube.userData.id = "sales"
    S.add(salesTube)
    this.picks.push(salesTube)
    for (let i = 0; i < 16; i++) {
      const d = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x6ff7e0 }),
      )
      S.add(d)
      this.salesDots.push(d)
    }
    this.dispatch = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    )
    this.dispatch.visible = false
    S.add(this.dispatch)

    // districts
    for (const k of Object.keys(LAYOUT) as DistrictId[]) {
      const g = new THREE.Group()
      g.userData.id = k
      const [x, z] = LAYOUT[k].p
      g.position.set(x, 0, z)
      S.add(g)
      this.picks.push(g)
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(34, 0.16, 32),
        new THREE.MeshBasicMaterial({
          color: 0x34e0a1,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
        }),
      )
      pad.position.y = 0.12
      g.add(pad)
      const glow = this.gs(0, 3, 0, 0x34e0a1, 40, 0.32, g)
      this.pads[k] = { pad, glow, group: g }
      DBUILD[k](this, g)
    }

    // fog of the unexplored area (taxes and loans)
    this.fogMesh = new THREE.Mesh(
      new THREE.CircleGeometry(19, 48),
      new THREE.MeshBasicMaterial({
        color: 0x6d5bd0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    )
    this.fogMesh.rotation.x = -Math.PI / 2
    this.fogMesh.position.set(FOG_P[0], 0.4, FOG_P[1])
    this.fogMesh.userData.id = "fog"
    S.add(this.fogMesh)
    this.picks.push(this.fogMesh)
    for (let i = 0; i < 5; i++)
      this.gs(
        FOG_P[0] + Math.cos(i * 1.3) * 8,
        4 + i,
        FOG_P[1] + Math.sin(i * 1.3) * 8,
        0x8b7dff,
        22,
        0.28,
        this.fogMesh,
      )

    // the surrounding city (seeded, deterministic)
    let sd = 7
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
    const taken = new Set([
      ...Object.values(LAYOUT).map((l) => l.p.join(",")),
      "0,0",
      FOG_P.join(","),
    ])
    const roofCols = [0x59627a, 0x1b2a5e, 0x6b4a3a, 0x3d4a6e]
    for (let bx = -3; bx <= 2; bx++)
      for (let bz = -3; bz <= 3; bz++) {
        const cx = bx * B,
          cz = bz * B
        if (taken.has(cx + "," + cz) || cx > 100) continue
        const kind = rnd()
        if (kind < 0.22) {
          // park
          const pk = new THREE.Mesh(
            new THREE.BoxGeometry(36, 0.2, 36),
            this.M(0x163a35),
          )
          pk.position.set(cx, 0.1, cz)
          pk.receiveShadow = true
          this.S.add(pk)
          for (let i = 0; i < 9; i++)
            this.tree(
              cx + (rnd() - 0.5) * 30,
              cz + (rnd() - 0.5) * 30,
              0.8 + rnd() * 0.5,
            )
        } else if (kind < 0.5) {
          // houses
          for (let i = 0; i < 3; i++)
            for (let j = 0; j < 3; j++) {
              if (rnd() < 0.2) {
                this.tree(cx - 12 + i * 12, cz - 12 + j * 12)
                continue
              }
              const hx = cx - 12 + i * 12,
                hz = cz - 12 + j * 12
              this.nb(6, 3.4, 6, hx, 1.7, hz, undefined, 0x6b4a3a)
              const r = new THREE.Mesh(
                new THREE.ConeGeometry(4.8, 2.4, 4),
                this.M(0xa9502e),
              )
              r.rotation.y = Math.PI / 4
              r.position.set(hx, 4.6, hz)
              r.castShadow = true
              this.S.add(r)
            }
        } else {
          // mixed towers
          for (let i = 0; i < 2; i++)
            for (let j = 0; j < 2; j++) {
              const h = 6 + rnd() * rnd() * 30,
                w = 9 + rnd() * 6
              this.nb(
                w,
                h,
                9 + rnd() * 6,
                cx - 9 + i * 18,
                h / 2,
                cz - 9 + j * 18,
                undefined,
                roofCols[Math.floor(rnd() * 4)],
              )
            }
        }
      }
    // trees around districts
    for (const l of Object.values(LAYOUT))
      for (let i = 0; i < 6; i++)
        this.tree(l.p[0] + (i % 2 ? -16 : 16), l.p[1] - 13 + i * 5.2, 0.8)

    // traffic
    for (let i = 0; i < 46; i++) {
      const axis = i % 2 ? "x" : "z",
        line = lines[Math.floor(rnd() * lines.length)],
        dir = rnd() < 0.5 ? 1 : -1
      const m = new THREE.Mesh(this.carGeo, this.carMats[i % 7])
      S.add(m)
      this.cars.push({
        m,
        axis,
        line: line + dir * 1.7,
        dir,
        pos: -160 + rnd() * 300,
        speed: 6 + rnd() * 8,
      })
    }

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1, 64),
      new THREE.MeshBasicMaterial({
        color: 0x9fe8ff,
        side: 2,
        transparent: true,
        opacity: 0.85,
      }),
    )
    this.ring.rotation.x = -Math.PI / 2
    S.add(this.ring)
  }

  addLed(m: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>) {
    this.leds.push(m)
  }
  // exposed for district builders
  B = {
    box: this.box.bind(this),
    nb: this.nb.bind(this),
    gs: this.gs.bind(this),
    tree: this.tree.bind(this),
    parked: this.parked.bind(this),
    cols: this.cols.bind(this),
    M: this.M.bind(this),
    truck: (c: number) => this.mkTruckModel(c).g,
  }

  // ---------- labels ----------
  private mk(id: string, cls: string) {
    let l = this.L[id]
    if (!l) {
      l = document.createElement("div")
      l.className = cls
      this.labels.appendChild(l)
      this.L[id] = l
    }
    return l
  }
  private setHTML(id: string, el: HTMLElement, h: string) {
    if (this.html[id] !== h) {
      this.html[id] = h
      el.innerHTML = h
    }
  }
  private syncLabels() {
    const v = this.view!
    const core = this.mk("vault", "wl-card")
    core.dataset.id = "vault"
    core.classList.toggle("on", v.sel === "vault")
    core.classList.toggle("alert", v.alert)
    this.setHTML(
      "vault",
      core,
      `<i style="background:${v.core.color}">${ICON_CORE}</i><span><b>Cash Core · ${esc(v.core.name)}</b><em style="color:${v.core.color}">${v.core.cash} EGP</em><small>${v.core.status}</small></span>`,
    )
    for (const k of Object.keys(LAYOUT) as DistrictId[]) {
      const d = v.districts[k],
        e = this.mk(k, "wl-card")
      e.dataset.id = k
      e.classList.toggle("on", v.sel === k)
      this.setHTML(
        k,
        e,
        `<i style="background:${d.c}">${d.icon}</i>${
          d.warn ? "<u>!</u>" : ""
        }<span><b>${d.name}</b><em style="color:${d.c}">${d.v}</em><small>${d.s}</small></span>`,
      )
    }
    const f = this.mk("fog", "wl-tag fog")
    f.dataset.id = "fog"
    f.style.display = v.fog ? "" : "none"
    this.setHTML("fog", f, "Unexplored area · taxes and loans")
    const s = this.mk("sales", "wl-tag")
    s.dataset.id = "sales"
    this.setHTML("sales", s, "Market Street · daily sales ≈ " + v.sales)
    const ids = new Set(v.items.map((x) => x.id))
    for (const it of v.items) {
      const e = this.mk("t:" + it.id, "wl-pill")
      e.dataset.id = it.id
      e.className =
        "wl-pill " +
        (it.t === "in" ? "in" : "out") +
        (it.c !== "committed" ? " soft" : "") +
        (v.sel === it.id ? " on" : "")
      e.dataset.show =
        it.soon || v.sel === it.id || v.sel === it.district ? "1" : "0"
      this.setHTML(
        "t:" + it.id,
        e,
        (v.sel === it.id ? it.ref + " · " : "") + it.amount,
      )
    }
    for (const id of Object.keys(this.L))
      if (id.startsWith("t:") && !ids.has(id.slice(2)))
        this.L[id].style.display = "none"
  }
  private place(el: HTMLElement | undefined, x: number, y: number, z: number) {
    if (!el) return
    const V = this.tmp.set(x, y, z).project(this.cam)
    const off = V.x < -1.15 || V.x > 1.15 || V.y < -1.15 || V.y > 1.15
    el.style.transform = `translate3d(${((V.x * 0.5 + 0.5) * this.W).toFixed(1)}px, ${((-V.y * 0.5 + 0.5) * this.Hh).toFixed(1)}px, 0) translate(-50%, -100%)`
    el.style.visibility = off ? "hidden" : ""
  }
  private tmp = new THREE.Vector3()
  private placeCards(
    list: [HTMLElement | undefined, number, number, number][],
  ) {
    const P: {
      el: HTMLElement
      x: number
      y: number
      w: number
      h: number
      off: boolean
    }[] = []
    for (const [el, x, y, z] of list) {
      if (!el) continue
      const V = this.tmp.set(x, y, z).project(this.cam)
      P.push({
        el,
        x: (V.x * 0.5 + 0.5) * this.W,
        y: (-V.y * 0.5 + 0.5) * this.Hh,
        w: el.offsetWidth,
        h: el.offsetHeight,
        off: Math.abs(V.x) > 1.15 || Math.abs(V.y) > 1.15,
      })
    }
    for (let it = 0; it < 4; it++)
      for (let i = 0; i < P.length; i++)
        for (let j = i + 1; j < P.length; j++) {
          const a = P[i],
            b = P[j]
          if (Math.abs(a.x - b.x) > (a.w + b.w) / 2 + 4) continue
          const ca = a.y - a.h / 2,
            cb = b.y - b.h / 2,
            need = (a.h + b.h) / 2 + 4,
            d = Math.abs(ca - cb)
          if (d >= need) continue
          const push = (need - d) / 2,
            up = ca <= cb ? a : b,
            dn = up === a ? b : a
          up.y -= push
          dn.y += push
        }
    for (const p of P) {
      p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`
      p.el.style.visibility = p.off ? "hidden" : ""
    }
  }

  // ---------- input ----------
  private wpp() {
    return (2 * (this.cam.top - this.cam.bottom)) / 2 / this.cam.zoom / this.Hh
  }
  private ground(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect(),
      rc = new THREE.Raycaster()
    rc.setFromCamera(
      new THREE.Vector2(
        ((cx - r.left) / r.width) * 2 - 1,
        -((cy - r.top) / r.height) * 2 + 1,
      ),
      this.cam,
    )
    const p = new THREE.Vector3()
    return rc.ray.intersectPlane(
      new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      p,
    )
      ? p
      : null
  }
  private pick(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect(),
      rc = new THREE.Raycaster()
    rc.setFromCamera(
      new THREE.Vector2(
        ((cx - r.left) / r.width) * 2 - 1,
        -((cy - r.top) / r.height) * 2 + 1,
      ),
      this.cam,
    )
    for (const h of rc.intersectObjects(
      this.picks.filter((p) => p.visible),
      true,
    )) {
      let o: THREE.Object3D | null = h.object
      while (o && !o.userData.id) o = o.parent
      if (o) return o.userData.id as string
    }
    return null
  }
  private bindInput() {
    const c = this.canvas
    c.addEventListener("contextmenu", (e) => e.preventDefault())
    c.addEventListener("pointerdown", (e) => {
      c.setPointerCapture(e.pointerId)
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()]
        this.drag = {
          x: e.clientX,
          y: e.clientY,
          rot: false,
          moved: true,
          pinch: Math.hypot(a.x - b.x, a.y - b.y),
        }
      } else
        this.drag = {
          x: e.clientX,
          y: e.clientY,
          rot: e.button === 2 || e.shiftKey,
          moved: false,
        }
    })
    c.addEventListener("pointermove", (e) => {
      if (this.ptrs.has(e.pointerId))
        this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (!this.drag) {
        const id = this.pick(e.clientX, e.clientY)
        if (id !== this.hoverId) {
          this.hoverId = id
          c.style.cursor = id ? "pointer" : "grab"
        }
        return
      }
      if (this.drag.pinch && this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()],
          d = Math.hypot(a.x - b.x, a.y - b.y)
        this.zoomGoal = THREE.MathUtils.clamp(
          this.zoomGoal * (d / this.drag.pinch),
          0.55,
          3.6,
        )
        this.zoom = this.zoomGoal
        this.drag.pinch = d
        return
      }
      const dx = e.clientX - this.drag.x,
        dy = e.clientY - this.drag.y
      if (!this.drag.moved && Math.hypot(dx, dy) < 4) return
      this.drag.moved = true
      this.drag.x = e.clientX
      this.drag.y = e.clientY
      c.style.cursor = "grabbing"
      if (this.drag.rot) {
        this.thetaGoal -= dx * 0.006
        this.theta = this.thetaGoal
        return
      }
      const w = this.wpp(),
        right = new THREE.Vector3(
          Math.cos(this.theta),
          0,
          -Math.sin(this.theta),
        ),
        fwd = new THREE.Vector3(-Math.sin(this.theta), 0, -Math.cos(this.theta))
      this.tgtGoal
        .addScaledVector(right, -dx * w)
        .addScaledVector(fwd, (dy * w) / Math.sin(this.phi))
      this.clampTarget()
      this.tgt.copy(this.tgtGoal)
    })
    const up = (e: PointerEvent) => {
      this.ptrs.delete(e.pointerId)
      const d = this.drag
      if (this.ptrs.size === 0) this.drag = null
      c.style.cursor = this.hoverId ? "pointer" : "grab"
      if (d && !d.moved && e.type === "pointerup") {
        const id = this.pick(e.clientX, e.clientY)
        if (id) this.onSelect(id)
      }
    }
    c.addEventListener("pointerup", up)
    c.addEventListener("pointercancel", up)
    c.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault()
        const p = this.ground(e.clientX, e.clientY),
          z0 = this.zoomGoal
        this.zoomGoal = THREE.MathUtils.clamp(
          z0 * (e.deltaY < 0 ? 1.12 : 0.89),
          0.55,
          3.6,
        )
        if (p) {
          this.tgtGoal
            .sub(p)
            .multiplyScalar(z0 / this.zoomGoal)
            .add(p)
          this.tgtGoal.y = 0
          this.clampTarget()
        }
      },
      { passive: false },
    )
  }
  private clampTarget() {
    this.tgtGoal.x = THREE.MathUtils.clamp(this.tgtGoal.x, -170, 170)
    this.tgtGoal.z = THREE.MathUtils.clamp(this.tgtGoal.z, -170, 170)
  }

  private posOf(id: string): THREE.Vector3 | null {
    if (id === "vault") return new THREE.Vector3(0, 0, 0)
    if (id in LAYOUT) {
      const p = LAYOUT[(id as DistrictId)].p
      return new THREE.Vector3(p[0], 0, p[1])
    }
    if (id === "fog") return new THREE.Vector3(FOG_P[0], 0, FOG_P[1])
    if (id === "sales") return new THREE.Vector3(60, 0, -22.5)
    const t = this.trucks[id]
    return t && t.vis ? t.g.position.clone() : null
  }

  // ---------- frame ----------
  private resize() {
    const r = this.host.getBoundingClientRect()
    this.W = Math.max(1, r.width)
    this.Hh = Math.max(1, r.height)
    this.R.setSize(this.W, this.Hh, false)
    this.composer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.composer.setSize(this.W, this.Hh)
    this.bloom.resolution.set(this.W, this.Hh)
    this.applyFrustum()
  }
  private applyFrustum() {
    const a = this.W / this.Hh
    // keep the central districts framed regardless of aspect ratio
    const s = Math.max(78, 150 / a)
    Object.assign(this.cam, { left: -s * a, right: s * a, top: s, bottom: -s })
    const ox = (this.insets.right - this.insets.left) / 2,
      oy = (this.insets.bottom - this.insets.top) / 2
    this.cam.setViewOffset(this.W, this.Hh, ox, oy, this.W, this.Hh)
    this.cam.updateProjectionMatrix()
  }
  private loop = () => {
    if (!this.alive) return
    this.raf = requestAnimationFrame(this.loop)
    const tm = performance.now() / 1000,
      v = this.view
    // camera easing
    this.tgt.lerp(this.tgtGoal, 0.12)
    this.theta += (this.thetaGoal - this.theta) * 0.12
    this.zoom += (this.zoomGoal - this.zoom) * 0.15
    const r = 400
    this.cam.position.set(
      this.tgt.x + r * Math.cos(this.phi) * Math.sin(this.theta),
      r * Math.sin(this.phi),
      this.tgt.z + r * Math.cos(this.phi) * Math.cos(this.theta),
    )
    this.cam.lookAt(this.tgt)
    if (Math.abs(this.cam.zoom - this.zoom) > 1e-4) {
      this.cam.zoom = this.zoom
      this.cam.updateProjectionMatrix()
    }

    // ambient motion
    this.orbs.forEach((o, i) => {
      const a = tm * 0.6 * (i % 2 ? -1 : 1) + i * 2.1,
        rr = 13.2 + i * 2.4
      o.position.set(Math.cos(a) * rr, 0.8, Math.sin(a) * rr)
    })
    this.salesDots.forEach((d, i) =>
      d.position.copy(this.salesCurve.getPoint((tm * 0.07 + i / 16) % 1)),
    )
    for (const k of Object.keys(this.packets) as DistrictId[]) {
      const inn = IN_ROUTES.includes(k),
        cv = this.curves[k]
      this.packets[k].forEach((p, i) => {
        const u = (tm * 0.14 + i / 4) % 1,
          w = inn ? u : 1 - u
        const a = cv.getPoint(w),
          b = cv.getPoint(Math.min(1, Math.max(0, w + 0.01)))
        p.position.set(a.x, 0.8, a.z)
        p.lookAt(b.x, 0.8, b.z)
        p.rotateY(Math.PI / 2)
      })
      const tube = this.tubes[k]
      if (v && v.pressure.includes(k))
        tube.material.color
          .set(0xff4d5a)
          .multiplyScalar(0.75 + 0.35 * Math.sin(tm * 5))
      else tube.material.color.set(DCOL[k])
    }
    if (v?.alert)
      this.coreRing.material.opacity =
        0.45 + 0.45 * Math.abs(Math.sin(tm * 2.5))
    else this.coreRing.material.opacity = 0.8
    for (const c of this.cars) {
      c.pos += c.dir * c.speed * 0.016
      if (c.pos > 150) c.pos = -165
      if (c.pos < -165) c.pos = 150
      if (c.axis === "x") {
        c.m.position.set(c.pos, 0.6, c.line)
        c.m.rotation.y = 0
      } else {
        c.m.position.set(c.line, 0.6, c.pos)
        c.m.rotation.y = Math.PI / 2
      }
    }
    this.leds.forEach((l, i) => {
      l.material.color.setHSL(
        0.53,
        1,
        Math.sin(tm * 3 + i * 1.7) > 0.2 ? 0.6 : 0.2,
      )
    })
    // trucks ease toward their timeline position
    for (const [id, o] of Object.entries(this.trucks)) {
      if (!o.vis || !v) continue
      const it = v.items.find((x) => x.id === id)
      if (!it) continue
      o.u += (it.u - o.u) * 0.1
      const cv = this.curves[it.district],
        w = THREE.MathUtils.clamp(it.t === "in" ? o.u : 1 - o.u, 0, 1)
      const a = cv.getPoint(w),
        b = cv.getPoint(Math.min(1, w + 0.02)),
        tan = b.sub(a).normalize()
      const side = new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar(
        o.lane * 2.4,
      )
      o.g.position.set(a.x + side.x, 0, a.z + side.z)
      o.g.rotation.y = Math.atan2(-tan.z, tan.x) + (it.t === "in" ? 0 : Math.PI)
      this.place(this.L["t:" + id], o.g.position.x, 5, o.g.position.z)
      const pl = this.L["t:" + id]
      if (pl) pl.style.display = pl.dataset.show === "1" ? "" : "none"
    }
    // dispatch pulse for a running action
    if (v?.running && this.dispatchT >= 0) {
      this.dispatchT = Math.min(1, this.dispatchT + 0.012)
      const inn = IN_ROUTES.includes(v.running),
        p = this.curves[v.running].getPoint(
          inn ? 1 - this.dispatchT : this.dispatchT,
        )
      this.dispatch.visible = true
      this.dispatch.position.set(
        p.x,
        1.6 + Math.sin(this.dispatchT * Math.PI) * 6,
        p.z,
      )
      if (this.dispatchT >= 1) this.dispatchT = 0
    } else {
      this.dispatch.visible = false
      this.dispatchT = -1
    }
    // selection ring
    const sp = v?.sel ? this.posOf(v.sel) : null
    this.ring.visible = !!sp
    if (sp) {
      this.ring.position.set(sp.x, 0.32, sp.z)
      const sc =
        v!.sel === "vault"
          ? 21.5
          : v!.sel! in LAYOUT
            ? 19
            : v!.sel === "fog"
              ? 20
              : 4.2
      this.ring.scale.setScalar(sc * (1 + 0.03 * Math.sin(tm * 4)))
    }
    // labels (district cards are decluttered so they never stack on top of each other)
    this.placeCards([
      [this.L.vault, 0, 31, -2],
      ...(Object.keys(LAYOUT) as DistrictId[]).map(
        (k) =>
          [
            this.L[k],
            LAYOUT[k].p[0],
            LAYOUT[k].h,
            LAYOUT[k].p[1],
          ] as [HTMLElement, number, number, number],
      ),
    ])
    this.place(this.L.fog, FOG_P[0], 5, FOG_P[1])
    this.place(this.L.sales, 70, 3, -22.5)
    this.composer.render()
  }
}

const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  )
const ICON_CORE =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M12 22V12M3 7l9 5 9-5"/></svg>'
export const DCOL: Record<DistrictId, number> = {
  "d:cust": 0x34e0a1,
  "d:sup": 0xff5a4d,
  "d:pay": 0xffc933,
  "d:tax": 0xff9a3c,
  "d:fin": 0x35d2ff,
  "d:ops": 0x8b7dff,
  "d:rec": 0xf5b84b,
}

// District buildings: the prototype's designs, enlarged for the bigger world
type BuildFn = (w: CashWorld, g: THREE.Group) => void
const DBUILD: Record<DistrictId, BuildFn> = {
  "d:cust": (w, g) => {
    const { nb, box, parked } = w.B
    nb(12, 14, 10, -7, 7, -6, g, 0x8a7a62)
    nb(10, 9, 9, 6, 4.5, -6, g, 0x8a7a62)
    box(10, 0.5, 8, 0x3aa86a, -7, 14.2, -6, g)
    nb(7, 18, 7, 8, 9, 5, g, 0x8a7a62)
    parked(g, -4, 8, 20, 7, 18)
  },
  "d:sup": (w, g) => {
    const { nb, box, truck } = w.B
    nb(22, 7, 10, -3, 3.5, -7, g, 0x59627a)
    nb(13, 6, 9, 9, 3, 4, g, 0x59627a)
    for (let i = 0; i < 5; i++)
      box(22, 0.3, 0.5, 0x7d8bb0, -3, 7.2, -11 + i * 2, g)
    box(20, 0.12, 9, 0x1c2744, -5, 0.08, 7, g, false)
    ;[
      [-12, 0xd8453a],
      [-6, 0xf08a3c],
      [0, 0xe8eefc],
    ].forEach(([x, c], i) => {
      const t = truck(c)
      t.scale.setScalar(0.55)
      t.position.set(x, 0, 5 + (i % 2) * 4)
      t.rotation.y = Math.PI / 2
      g.add(t)
    })
  },
  "d:ops": (w, g) => {
    const { nb, box, gs } = w.B
    nb(14, 22, 11, -6, 11, -6, g, 0x3d4a6e)
    nb(10, 12, 9, 8, 6, -7, g, 0x3d4a6e)
    // server hall (subscriptions) with blinking status LEDs
    box(16, 5, 9, 0x1a2550, 2, 2.5, 7, g)
    for (let i = 0; i < 6; i++) {
      const l = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.5, 0.2),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      )
      l.position.set(-4.5 + i * 2.4, 3.4, 11.6)
      g.add(l)
      w.addLed(l)
    }
    // billboard (marketing)
    box(0.5, 9, 0.5, 0x3a4666, -12, 4.5, 8, g)
    const bb = box(9, 4.5, 0.5, 0x8b7dff, -12, 10, 8, g)
    ;(bb.material as THREE.MeshLambertMaterial).emissive.set(0x5b4dcf)
    gs(-12, 10, 8.6, 0x8b7dff, 14, 0.6, g)
  },
  "d:pay": (w, g) => {
    const { nb, parked } = w.B
    nb(11, 15, 10, -7, 7.5, -5, g, 0x8a7a62)
    nb(9, 10, 9, 6, 5, -4, g, 0x8a7a62)
    nb(8, 7, 8, 7, 3.5, 7, g, 0x8a7a62)
    parked(g, -5, 8, 18, 6, 9)
  },
  "d:tax": (w, g) => {
    const { nb, box, cols } = w.B
    nb(20, 10, 11, 0, 5, -3, g, 0x8a7a62)
    box(21, 1, 12, 0xd9cdb4, 0, 10.5, -3, g)
    box(17, 0.8, 3, 0xd9cdb4, 0, 0.4, 5.5, g)
    cols(g, -7.5, 3.6, 6)
  },
  "d:fin": (w, g) => {
    const { nb, box, cols, M } = w.B
    nb(14, 11, 10, 0, 5.5, -4, g, 0xe8eefc)
    box(16, 1, 11, 0xe8eefc, 0, 11.5, -4, g)
    const d = new THREE.Mesh(
      new THREE.SphereGeometry(4.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      M(0x7ea6ff),
    )
    d.position.set(0, 12, -4)
    d.castShadow = true
    g.add(d)
    ;(d.material as THREE.MeshLambertMaterial).emissive.set(0x1d4ba8)
    cols(g, -4.5, 3.5, 4)
  },
  "d:rec": (w, g) => {
    const { box, gs } = w.B
    box(30, 0.6, 12, 0x4a3f36, 0, 0.3, 6, g)
    const cc = [0xd8453a, 0x2f6fe0, 0xf5b84b, 0x35c28a, 0xe8eefc]
    for (let i = 0; i < 10; i++)
      box(
        5,
        2.4,
        2.4,
        cc[i % 5],
        -11 + (i % 5) * 5.5,
        1.2 + Math.floor(i / 5) * 2.4,
        -6,
        g,
      )
    box(1, 16, 1, 0xf5b84b, 10, 8, 2, g)
    box(14, 1, 1, 0xf5b84b, 5, 16, 2, g)
    box(0.3, 6, 0.3, 0xcfd8ff, 0, 13, 2, g)
    gs(10, 16, 2, 0xf5b84b, 10, 0.8, g)
    box(8, 4, 6, 0x59627a, -9, 2, 4, g)
  },
}
