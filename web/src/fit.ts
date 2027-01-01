import {mass,stockBoard} from './defaults.ts'
import type {Design, Fit, Gap, XY} from './types.ts'

export {boardData as boards} from './board-data.ts'

type Interval = [number, number]
type Rect = {width: number; length: number; y: number}
type Radial = {inner: number; outer: number; z: Interval}
type PointRange = {near: number; far: number}

function rectangle({width, length, y}: Rect): XY[] {
  return [
    [-width / 2, y - length / 2], [width / 2, y - length / 2],
    [width / 2, y + length / 2], [-width / 2, y + length / 2],
  ]
}

function height(z: number, h: number): Interval {
  return [z - h / 2, z + h / 2]
}

function intervalGap(a: Interval, b: Interval): number {
  return Math.max(a[0] - b[1], b[0] - a[1])
}

// Each solid is a Cartesian product of an XY footprint and a Z interval.
// Separation along both dimensions contributes to the Euclidean gap.
function solidGap(planar: number, vertical: number): number {
  if (planar > 0 || vertical > 0) return Math.hypot(Math.max(0, planar), Math.max(0, vertical))
  return Math.max(planar, vertical)
}

function pointRect([x, y]: XY, rect: Rect): PointRange {
  const u = Math.abs(x)
  const v = Math.abs(y - rect.y)
  const dx = u - rect.width / 2
  const dy = v - rect.length / 2
  return {
    near: dx > 0 || dy > 0 ? Math.hypot(Math.max(0, dx), Math.max(0, dy)) : Math.max(dx, dy),
    far: Math.hypot(u + rect.width / 2, v + rect.length / 2),
  }
}

function pointPolygon([x, y]: XY, outline: XY[]): PointRange & {edge: XY} {
  let nearSquared = Infinity
  let farSquared = 0
  const edge:XY = [0,0]
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j]
    const [bx, by] = outline[i]
    const dx = bx - ax, dy = by - ay
    const lengthSquared = dx * dx + dy * dy
    const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared))
    const px = ax + t * dx, py = ay + t * dy
    const dist = (x-px)**2 + (y-py)**2
    if(dist < nearSquared){nearSquared=dist;edge[0]=px;edge[1]=py}
    farSquared = Math.max(farSquared, (x - bx) ** 2 + (y - by) ** 2)
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside
  }
  return {near: (inside ? -1 : 1) * Math.sqrt(nearSquared), far: Math.sqrt(farSquared), edge}
}

// Identical rotor radii cancel when balancing fore and aft edge clearances.
// A rectangle is symmetric. So is the turned PCB along its new fore/aft axis.
// In the + layout the two end rotors face the straight ends of the board.
export function centerOffsets(d: Design) {
  if (d.board !== stockBoard.id || d.layout === 'plus' || d.boardRotate) {
    return {boardY: 0, packY: 0}
  }
  const x = d.spanX / 2, y = d.spanY / 2
  const nearest = (v: number) => Math.min(
    pointPolygon([x, v], stockBoard.outline).near,
    pointPolygon([-x, v], stockBoard.outline).near,
  )
  // Between the rotor rows one gap grows as the other shrinks. Balance the
  // tighter pair on the actual polygon, including where the scallops end.
  let low = -y, high = y, offset = 0
  for (let i = 0; i < 26; i++) {
    offset = (low + high) / 2
    const difference = nearest(-y - offset) - nearest(y - offset)
    if (Math.abs(difference) < 1e-8) break
    if (difference < 0) low = offset
    else high = offset
  }
  return {boardY: Math.round(offset * 1000) / 1000, packY: 0}
}

function radialFootprintGap(shape: Radial, points: PointRange): number {
  const outerGap = points.near - shape.outer
  if (shape.inner === 0) return outerGap
  return Math.max(outerGap, shape.inner - points.far)
}

function radialPairGap(a: Radial, b: Radial, distance: number): number {
  let planar = distance - a.outer - b.outer
  if (a.inner > 0 && a.inner >= b.outer) planar = Math.max(planar, a.inner - b.outer - distance)
  if (b.inner > 0 && b.inner >= a.outer) planar = Math.max(planar, b.inner - a.outer - distance)
  return solidGap(planar, intervalGap(a.z, b.z))
}

// Project the portion of an edge within a slab onto the other axis.
function edgeInSlab(a: XY, b: XY, axis: 0 | 1, crossLo: number, crossHi: number): Interval | undefined {
  const cross = axis === 0 ? 1 : 0
  const step = b[cross] - a[cross]
  if (step === 0) {
    if (a[cross] < crossLo || a[cross] > crossHi) return
    return [Math.min(a[axis], b[axis]), Math.max(a[axis], b[axis])]
  }
  const t0 = (crossLo - a[cross]) / step
  const t1 = (crossHi - a[cross]) / step
  const lo = Math.max(0, Math.min(t0, t1))
  const hi = Math.min(1, Math.max(t0, t1))
  if (lo > hi) return
  const start = a[axis] + lo * (b[axis] - a[axis])
  const end = a[axis] + hi * (b[axis] - a[axis])
  return [Math.min(start, end), Math.max(start, end)]
}

// Find the translations that overlap the polygon while sliding the rectangle
// along one axis. Edge projections alone miss filled cross-sections.
function rectTranslationDepth(rect: Rect, outline: XY[], axis: 0 | 1): number {
  const cross = axis === 0 ? 1 : 0
  const center = axis === 0 ? 0 : rect.y
  const half = (axis === 0 ? rect.width : rect.length) / 2
  const slab = axis === 0 ? height(rect.y, rect.length) : height(0, rect.width)
  const hits: Interval[] = []
  const cuts: [number[], number[]] = [[], []]
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[j]
    const b = outline[i]
    const hit = edgeInSlab(a, b, axis, slab[0], slab[1])
    if (hit) hits.push([hit[0] - half, hit[1] + half])
    for (const side of [0, 1] as const) {
      const edge = slab[side]
      if ((a[cross] > edge) !== (b[cross] > edge)) {
        cuts[side].push(a[axis] + (b[axis] - a[axis]) * (edge - a[cross]) / (b[cross] - a[cross]))
      }
    }
  }
  for (const cut of cuts) {
    cut.sort((a, b) => a - b)
    for (let i = 0; i + 1 < cut.length; i += 2) hits.push([cut[i] - half, cut[i + 1] + half])
  }
  hits.sort((a, b) => a[0] - b[0])
  let low = Infinity
  let high = -Infinity
  for (const [start, end] of hits) {
    if (start > high) {
      if (high >= center) break
      low = start
    }
    high = Math.max(high, end)
  }
  return Math.max(0, Math.min(center - low, high - center))
}

function rectanglePolygonGap(rect: Rect, outline: XY[], vertical: number): number {
  const [front, rear] = height(rect.y, rect.length)
  const halfWidth = rect.width / 2
  const edgeHitsRect = outline.some((a, index) => {
    const b = outline[(index + 1) % outline.length]
    const hit = edgeInSlab(a, b, 0, front, rear)
    return hit !== undefined && hit[0] <= halfWidth && hit[1] >= -halfWidth
  })
  if (edgeHitsRect || pointPolygon([0, rect.y], outline).near <= 0) {
    // Exact along X, Y and Z. Diagonal translation can reduce the penetration.
    if (vertical >= 0) return vertical
    return Math.max(vertical, -Math.min(rectTranslationDepth(rect, outline, 0), rectTranslationDepth(rect, outline, 1)))
  }
  // For disjoint polygons, the closest pair includes a vertex of one polygon.
  let planar = Infinity
  for (const vertex of outline) planar = Math.min(planar, pointRect(vertex, rect).near)
  for (const corner of rectangle(rect)) planar = Math.min(planar, pointPolygon(corner, outline).near)
  return solidGap(planar, vertical)
}

// Integrate triangles for sections inside the disk and circular sectors for
// the rest. The signed boundary integral also works for the scalloped outlines.
function diskPolygonFraction([x, y]: XY, radius: number, outline: XY[], range: PointRange): number {
  if (radius === 0 || range.near >= radius) return 0
  if (range.near <= -radius) return 1
  const r2 = radius * radius
  let twiceArea = 0
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const ax = outline[j][0] - x
    const ay = outline[j][1] - y
    const dx = outline[i][0] - x - ax
    const dy = outline[i][1] - y - ay
    const edgeLengthSquared = dx * dx + dy * dy
    if (edgeLengthSquared === 0) continue
    const dot = ax * dx + ay * dy
    const disc = dot * dot - edgeLengthSquared * (ax * ax + ay * ay - r2)
    const cuts = [0]
    if (disc > 0) {
      const first = (-dot - Math.sqrt(disc)) / edgeLengthSquared
      const last = (-dot + Math.sqrt(disc)) / edgeLengthSquared
      if (first > 0 && first < 1) cuts.push(first)
      if (last > 0 && last < 1) cuts.push(last)
    }
    cuts.push(1)
    for (let k = 1; k < cuts.length; k++) {
      const t0 = cuts[k - 1]
      const t1 = cuts[k]
      const px = ax + t0 * dx
      const py = ay + t0 * dy
      const qx = ax + t1 * dx
      const qy = ay + t1 * dy
      const cross = px * qy - py * qx
      if (((px + qx) / 2) ** 2 + ((py + qy) / 2) ** 2 < r2) {
        twiceArea += cross
      } else {
        twiceArea += r2 * Math.atan2(cross, px * qx + py * qy)
      }
    }
  }
  return Math.min(1, Math.abs(twiceArea) / (2 * Math.PI * r2))
}

function balance(
  d: Design, centers: XY[], board: Rect, pack: Rect, rotor: Radial, motor: Radial,
): Pick<Fit, 'cg' | 'cgZ' | 'loads' | 'rollI' | 'pitchI'> {
  const total = mass(d)
  const cg: XY = [0, total ? (d.boardG * board.y + d.batteryG * pack.y + d.payloadG * d.payloadY) / total : 0]
  const a = d.spanX / 2
  const b = d.spanY / 2
  const lateral = cg[0] === 0 ? 0 : total * cg[0] / a
  const longitudinal = cg[1] === 0 ? 0 : total * cg[1] / b
  // Both alternating spin groups must lift half the weight for zero yaw.
  const loads = d.layout === 'x'
    ? centers.map(([x, y]) => (total + (x === a ? lateral : -lateral) + (y === b ? longitudinal : -longitudinal)) / 4)
    : [total / 4 - longitudinal / 2, total / 4 + lateral / 2, total / 4 + longitudinal / 2, total / 4 - lateral / 2]

  const motorZ = (motor.z[0] + motor.z[1]) / 2
  const cgZ = total ? (d.boardG * d.boardZ + d.batteryG * d.packZ + 4 * (d.motorG * motorZ + d.propG * d.propZ)) / total : 0
  let rollI = 0
  let pitchI = 0
  function add(g: number, x: number, y: number, z: number, rollPerG = 0, pitchPerG = 0) {
    const dzSquared = (z - cgZ) ** 2
    // Roll is about the longitudinal Y axis. Pitch is about the lateral X axis.
    rollI += g * ((x - cg[0]) ** 2 + dzSquared + rollPerG)
    pitchI += g * ((y - cg[1]) ** 2 + dzSquared + pitchPerG)
  }
  const boardMomentZ = d.boardH ** 2
  const packMomentZ = d.packH ** 2
  add(d.boardG, 0, board.y, d.boardZ, (board.width ** 2 + boardMomentZ) / 12, (board.length ** 2 + boardMomentZ) / 12)
  add(d.batteryG, 0, pack.y, d.packZ, (pack.width ** 2 + packMomentZ) / 12, (pack.length ** 2 + packMomentZ) / 12)
  add(d.frameG + d.hardwareG, 0, 0, 0)
  add(d.payloadG, 0, d.payloadY, 0)
  const motorMoment = (3 * motor.outer ** 2 + d.motorH ** 2) / 12
  const propMoment = rotor.outer ** 2 / 4
  for (const [x, y] of centers) {
    add(d.motorG, x, y, motorZ, motorMoment, motorMoment)
    add(d.propG, x, y, d.propZ, propMoment, propMoment)
  }
  return {cg, cgZ, loads, rollI, pitchI}
}

export function fit(d: Design, skipShadow = false): Fit {
  const a = d.spanX / 2
  const b = d.spanY / 2
  const centers: XY[] = d.layout === 'x'
    ? [[a, -b], [a, b], [-a, b], [-a, -b]]
    : [[0, -b], [a, 0], [0, b], [-a, 0]]
  const knownBoard = d.board===stockBoard.id ? stockBoard : undefined
  const boardW = knownBoard?.width ?? d.boardW
  const boardL = knownBoard?.length ?? d.boardL
  const board: Rect = d.boardRotate
    ? {width: boardL, length: boardW, y: d.boardY}
    : {width: boardW, length: boardL, y: d.boardY}
  const pack: Rect = d.packRotate
    ? {width: d.packL, length: d.packW, y: d.packY}
    : {width: d.packW, length: d.packL, y: d.packY}
  // Both rotation toggles turn positive 90° about +Z before applying the Y shift.
  const outline = knownBoard
    ? knownBoard.outline.map(([x, y]): XY => d.boardRotate ? [-y, x + board.y] : [x, y + board.y])
    : rectangle(board)
  const packOutline=rectangle(pack)
  const packZ = height(d.packZ, d.packH)
  const boardZ = height(d.boardZ, d.boardH)
  const rotor: Radial = {inner: 0, outer: d.diameter / 2, z: height(d.propZ, 2 * d.bladeHalf)}
  const motorZ = d.mount === 'top'
    ? rotor.z[0] - 0.5 - d.motorH / 2
    : rotor.z[1] + 0.5 + d.motorH / 2
  const motor: Radial = {inner: 0, outer: d.motorD / 2, z: height(motorZ, d.motorH)}
  const guard: Radial | undefined = d.guard > 0
    ? {inner: rotor.outer + d.guard, outer: rotor.outer + d.guard + 1, z: height(d.propZ, 2 * (d.bladeHalf + 1))}
    : undefined
  const gaps: Gap[] = []
  let shadow = skipShadow ? NaN : 0
  let packShadow = skipShadow ? NaN : 0
  function add(name: string, gap: number, rotorIndex: number) {
    gaps.push({name, gap: gap === 0 ? 0 : gap, rotor: rotorIndex})
  }
  function bladeClearance(name:string, rotorIndex:number, planar:number, vertical:number, edge:XY) {
    gaps.push({name, rotor:rotorIndex, gap:solidGap(planar, vertical), planar, vertical, edge})
  }
  for (const [i, center] of centers.entries()) {
    const distances = centers.map(([x, y],j) => i===j ? Infinity : Math.hypot(x - center[0], y - center[1]))
    const closest = Math.min(...distances)
    const other=distances.indexOf(closest)
    const packRange = pointPolygon(center, packOutline)
    const boardRange = pointPolygon(center, outline)
    gaps.push({name:'Propeller / propeller',gap:closest-2*rotor.outer,rotor:i,other})
    bladeClearance('Propeller / battery', i, radialFootprintGap(rotor, packRange), intervalGap(rotor.z, packZ),packRange.edge)
    bladeClearance('Propeller / PCB', i, radialFootprintGap(rotor, boardRange), intervalGap(rotor.z, boardZ),boardRange.edge)
    add('Motor / battery', solidGap(radialFootprintGap(motor, packRange), intervalGap(motor.z, packZ)), i)
    add('Motor / PCB', solidGap(radialFootprintGap(motor, boardRange), intervalGap(motor.z, boardZ)), i)
    add('Motor / motor', radialPairGap(motor, motor, closest), i)
    gaps.push({name:'Propeller / motor',gap:radialPairGap(rotor, motor, closest),rotor:i,other})
    if (guard) {
      const withOwnRotor = distances.map((v,j)=>i===j?0:v)
      const ringGaps=withOwnRotor.map(distance => radialPairGap(rotor, guard, distance))
      const gap=Math.min(...ringGaps)
      gaps.push({name:'Propeller / guard',gap,rotor:i,other:ringGaps.indexOf(gap)})
      add('Guard / guard', radialPairGap(guard, guard, closest), i)
      add('Guard / battery', solidGap(radialFootprintGap(guard, packRange), intervalGap(guard.z, packZ)), i)
      add('Guard / PCB', solidGap(radialFootprintGap(guard, boardRange), intervalGap(guard.z, boardZ)), i)
      add('Guard / motor', Math.min(...withOwnRotor.map(distance => radialPairGap(guard, motor, distance))), i)
    }
    if (!skipShadow) {
      shadow = Math.max(shadow, diskPolygonFraction(center, rotor.outer, outline, boardRange))
      packShadow = Math.max(packShadow, diskPolygonFraction(center, rotor.outer, packOutline, packRange))
    }
  }
  add('Battery / PCB', rectanglePolygonGap(pack, outline, intervalGap(packZ, boardZ)), -1)

  // Decimal inputs can leave a few ulps of daylight at exact tangency.
  // Use the same contact decision for the plot, search and flight screen.
  for(const g of gaps){
    if(Math.abs(g.gap)<1e-9)g.gap=0
    if(g.planar!==undefined&&Math.abs(g.planar)<1e-9)g.planar=0
    if(g.vertical!==undefined&&Math.abs(g.vertical)<1e-9)g.vertical=0
  }

  const outer = Math.max(rotor.outer, motor.outer, guard?.outer ?? 0)
  const envelopePoints = [...outline, ...packOutline, [0, 0] as XY]
  if (d.payloadG > 0) envelopePoints.push([0, d.payloadY])
  // The external PCB package box can extend beyond the bare outline.
  for (const [left, front, right, rear] of knownBoard?.packages ?? []) {
    if (d.boardRotate) envelopePoints.push([-rear, left + board.y], [-front, right + board.y], [-rear, right + board.y], [-front, left + board.y])
    else envelopePoints.push([left, front + board.y], [right, rear + board.y], [left, rear + board.y], [right, front + board.y])
  }
  let xmin = -a - outer
  let xmax = a + outer
  let ymin = -b - outer
  let ymax = b + outer
  let turnRadius = outer + (d.layout === 'x' ? Math.hypot(a, b) : Math.max(a, b))
  for (const [x, y] of envelopePoints) {
    xmin = Math.min(xmin, x)
    xmax = Math.max(xmax, x)
    ymin = Math.min(ymin, y)
    ymax = Math.max(ymax, y)
    turnRadius = Math.max(turnRadius, Math.hypot(x, y))
  }
  const assemblyZ = [rotor.z, motor.z, packZ, boardZ, guard?.z ?? rotor.z]
  const zmin = Math.min(0, ...assemblyZ.map(z => z[0]))
  const zmax = Math.max(0, ...assemblyZ.map(z => z[1]))
  return {
    centers, outline, packOutline, gaps, shadow, packShadow, zmin, zmax,
    width: xmax - xmin, length: ymax - ymin, height: zmax - zmin, turning: turnRadius * 2,
    ...balance(d, centers, board, pack, rotor, motor),
  }
}
