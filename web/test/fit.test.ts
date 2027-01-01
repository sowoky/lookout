import assert from 'node:assert/strict'
import test from 'node:test'
import {boards, centerOffsets, fit} from '../src/fit.ts'
import {initial, mass} from '../src/defaults.ts'
import {applyEdit, decode, examples} from '../src/choices.ts'
import type {Design, Fit} from '../src/types.ts'

function design(changes: Partial<Design> = {}): Design {
  return {...initial, ...changes}
}

function near(actual: number, expected: number, tol = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} differs from ${expected}`)
}

function gap(result: Fit, name: string, rotor = 0) {
  const value = result.gaps.find(g => g.name === name && g.rotor === rotor)
  assert.ok(value, `${name} for index ${rotor}`)
  return value.gap
}

test('the stock assembly centers all four r0.7.2 mounts on the rotor pattern', () => {
  assert.deepEqual(boards.map(board => [board.id, board.mass]), [['r072', 11.5766]])
  const [pcb] = boards
  assert.deepEqual([initial.board,initial.boardG,initial.boardW,initial.boardL,initial.boardH],
    ['r072',11.5766,58,57,9.62])
  assert.deepEqual(pcb.holes.map(([x, y]) => [x, Number((y + initial.boardY).toFixed(4))]), [
    [13, 12.25], [-13, 12.25], [-13, -12.25], [13, -12.25],
  ])
  assert.equal(pcb.outline.length, 96)
  assert.equal(pcb.packages.length, 361)
  const result = fit(initial)
  assert.deepEqual(result.centers, [[43.5, -41.5], [43.5, 41.5], [-43.5, 41.5], [-43.5, -41.5]])
  assert.deepEqual(result.outline[0], [-12.668574, 29.6])
  near(result.width, 142.9)
  near(result.length, 138.9)
  near(result.height, 33.51)
  near(result.turning, 2 * Math.hypot(43.5, 41.5) + 55.9)
  near(gap(result, 'Propeller / propeller'), 83 - 55.9)
  assert.ok(result.gaps.every(g => g.gap > 0))
  near(result.shadow, 0)
  near(result.packShadow, 0)
})

test('disjoint XY and Z distances each contribute to propeller-to-battery clearance', () => {
  const changes = {spanX: 20, spanY: 20, diameter: 4, propZ: 10, bladeHalf: 1, packW: 8, packL: 8, packH: 2, packY: 0, packZ: 0}
  near(gap(fit(design(changes)), 'Propeller / battery'), Math.hypot(Math.hypot(6, 6) - 2, 8))
  near(gap(fit(design({...changes, packZ: 10})), 'Propeller / battery'), Math.hypot(6, 6) - 2)
  near(gap(fit(design({...changes, packZ: 10, packY: -10, packW: 16})), 'Propeller / battery'), 0)
  near(gap(fit(design({...changes, packZ: 10, packY: -10, packW: 18})), 'Propeller / battery'), -1)
})

test('r0.7.2 matches KiCad and clears all four 45 mm disks at its design spacing', () => {
  const [pcb] = boards
  assert.deepEqual(pcb.rotorLayout, {diameter: 45, spanX: 74.3, spanY: 76.8, boardY: 1.1})
  const area = pcb.outline.reduce((sum, [x, y], i, ring) => {
    const [u, v] = ring[(i + 1) % ring.length]
    return sum + x * v - y * u
  }, 0)
  near(Math.abs(area) / 2, 2694.927, .001)
  const result = fit(design({...pcb.rotorLayout, propZ: 0, boardZ: 0}))
  near(result.shadow, 0)
  for (let rotor = 0; rotor < 4; rotor++) near(gap(result, 'Propeller / PCB', rotor), 3.5125, .001)
})

test('starting layouts maximize the tightest plan-view gap to each part independently', () => {
  for(const {d} of examples) {
    assert.equal(d.board, 'r072')
    assert.equal(d.packY, 0)
    near(d.boardY, 1.1)
    for(const [field,pair] of [['boardY','Propeller / PCB'],['packY','Propeller / battery']] as const) {
      const gaps=(delta:number)=>fit({...d,[field]:d[field]+delta}).gaps.filter(g=>g.name===pair).map(g=>g.planar!)
      const centered=gaps(0)
      assert.equal(centered.length, 4)
      near(Math.min(...centered), Math.max(...centered), .001)
      for (const shift of [-1, 1]) assert.ok(Math.min(...gaps(shift)) < Math.min(...centered))
    }
  }
})

test('automatic offsets follow the layout until moved manually',()=>{
  const tall=applyEdit(initial,{spanX:64,spanY:140})
  near(tall.boardY,.206,.001)
  assert.equal(applyEdit(tall,{boardRotate:true}).boardY,0)
  assert.equal(applyEdit(tall,{layout:'plus'}).boardY,0)
  const moved=applyEdit(initial,{boardY:-8,packY:6})
  const next=applyEdit(moved,{spanX:64,spanY:140})
  assert.deepEqual([next.boardY,next.packY],[-8,6])
  assert.deepEqual(applyEdit(next,centerOffsets(next)),tall)
})

test('retired board files reopen on the current board with manual layout edits intact',()=>{
  for (const [board,boardG] of Object.entries({C:12.861,D:12.709,E:12.5,F:13.187,r03:11.8768})) {
    const old=design({board,boardG,boardH:7.8,boardY:5,packY:3,boardW:60,boardL:72})
    assert.deepEqual(decode({name:'starter',d:old}).d,initial)
    const edited=decode({name:'mine',d:{...old,boardY:7,packY:-4,boardH:11,boardG:14}}).d
    assert.deepEqual(edited,design({boardY:7,packY:-4,boardH:11,boardG:14}))
  }
})

test('exact projected disk fraction is independent of the 3D PCB gap', () => {
  const base = design({
    board: 'custom', boardW: 20, boardL: 40, boardY: 0, boardZ: -1, boardH: 2,
    spanX: 20, spanY: 20, diameter: 6, propZ: 10, bladeHalf: 1,
  })
  const above = fit(base)
  near(above.shadow, 0.5)
  near(gap(above, 'Propeller / PCB'), 9)
  const intersect = fit({...base, boardZ: 10})
  near(intersect.shadow, 0.5)
  near(gap(intersect, 'Propeller / PCB'), -2)
  assert.ok(Number.isNaN(fit(base, true).shadow))
  assert.deepEqual(fit(base, true).gaps, above.gaps)
})

test('PCB gap keeps the scalloped outline instead of treating its bounding box as solid', () => {
  const base = design({spanX: 54, spanY: 55, diameter: 2, propZ: 0, bladeHalf: 1, boardY: 0, boardZ: 0, boardH: 2})
  const scalloped = fit(base)
  const boundingBox = fit({...base, board: 'custom'})
  assert.ok(gap(scalloped, 'Propeller / PCB') > 5)
  near(gap(boundingBox, 'Propeller / PCB'), -2)
  near(scalloped.shadow, 0)
  near(boundingBox.shadow, 1)
})

test('installed 90 degree turns preserve centers and rotate asymmetric geometry', () => {
  const baseline = design({
    boardY: 6, layout: 'plus', spanX: 30, spanY: 40, diameter: 20,
    packW: 7, packL: 30, packY: 0, packZ: initial.propZ,
  })
  const [pcb] = boards
  const result = fit({...baseline, packRotate: true, boardRotate: true})
  assert.deepEqual(result.outline[0], [-pcb.outline[0][1], pcb.outline[0][0] + baseline.boardY])
  assert.deepEqual(result.centers, [[0, -20], [15, 0], [0, 20], [-15, 0]])
  near(gap(result, 'Propeller / propeller'), Math.hypot(15, 20) - baseline.diameter)
  assert.ok(gap(result, 'Propeller / battery', 0) > gap(fit(baseline), 'Propeller / battery', 0))
  assert.ok(gap(result, 'Propeller / battery', 1) < gap(fit(baseline), 'Propeller / battery', 1))
})

test('motor is beneath the sweep with top mount and above it with bottom mount', () => {
  const base = design({
    layout: 'plus', spanX: 30, spanY: 40, diameter: 8, propZ: -3, bladeHalf: 1,
    motorH: 6, motorD: 4, packW: 2, packL: 2, packH: 2, packY: -20, packZ: -7.5,
  })
  near(gap(fit({...base, mount: 'top'}), 'Motor / battery'), -3)
  near(gap(fit({...base, mount: 'bottom'}), 'Motor / battery'), 5)
})

test('propeller can clear its own annulus while nearby guards collide', () => {
  const base = design({
    layout: 'plus', spanX: 40, spanY: 40, diameter: 8, guard: 2, propZ: 2, bladeHalf: 1,
    packW: 2, packL: 2, packH: 2, packY: -20, packZ: 2, motorD: 14,
  })
  const wide = fit(base)
  near(gap(wide, 'Propeller / guard'), 2)
  near(gap(wide, 'Guard / battery'), 6 - Math.sqrt(2))
  near(gap(wide, 'Guard / motor'), -0.5)
  const narrow = fit({...base, spanX: 18, spanY: 18})
  near(gap(narrow, 'Guard / guard'), Math.max(Math.hypot(9, 9) - 14, -4))
  assert.ok(gap(narrow, 'Propeller / guard') > 0)
  assert.ok(fit({...base, guard: 0}).gaps.every(g => !g.name.toLowerCase().includes('guard')))
})

test('battery-to-board gap handles diagonal separation, contact and deep crossing', () => {
  const base = design({
    board: 'custom', boardW: 4, boardL: 6, boardY: 0, boardZ: 0, boardH: 2,
    packW: 2, packL: 4, packY: 9, packZ: 5, packH: 2,
  })
  near(gap(fit(base), 'Battery / PCB', -1), 5)
  near(gap(fit({...base, packZ: 0, packY: 5}), 'Battery / PCB', -1), 0)
  near(gap(fit({...base, packZ: 0, packY: 4}), 'Battery / PCB', -1), -1)
  near(gap(fit({...base, packZ: 0, packY: 0, packW: 10, boardL: 10, packH: 20, boardH: 20}), 'Battery / PCB', -1), -7)
})

test('hover loads preserve total, pitch, roll and alternating yaw balance for both layouts', () => {
  for (const layout of ['x', 'plus'] as const) {
    const d = design({layout, boardY: 18, packY: 22, payloadY: 35})
    const result = fit(d)
    const sum = (term: (load: number, index: number) => number) =>
      result.loads.reduce((total, load, i) => total + term(load, i), 0)
    near(result.cg[1] * mass(d), d.boardG * d.boardY + d.batteryG * d.packY + d.payloadG * d.payloadY)
    near(sum(load => load), mass(d))
    near(sum((load, i) => load * result.centers[i][0]), result.cg[0] * mass(d))
    near(sum((load, i) => load * result.centers[i][1]), result.cg[1] * mass(d))
    near(sum((load, i) => load * (i % 2 ? -1 : 1)), 0)
    assert.ok(fit({...d, payloadY: 1000}).loads.some(load => load < 0))
  }
})

test('isolated battery inertia uses its dimensions after rotation and its own CG', () => {
  const result = fit(design({
    frameG: 0, hardwareG: 0, payloadG: 0, boardG: 0, propG: 0, motorG: 0,
    batteryG: 30, packW: 10, packL: 20, packH: 4, packY: -12, packZ: 10, packRotate: true,
  }))
  assert.deepEqual(result.cg, [0, -12])
  near(result.rollI, 30 * (20 ** 2 + 4 ** 2) / 12)
  near(result.pitchI, 30 * (10 ** 2 + 4 ** 2) / 12)
})
