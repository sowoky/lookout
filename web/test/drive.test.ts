import assert from 'node:assert/strict'
import test from 'node:test'
import { initial, mass } from '../src/defaults.ts'
import { makeDrive, motors, packs } from '../src/drive.ts'
import type { Design } from '../src/types.ts'

function near(actual: number, expected: number, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${expected}, got ${actual}`)
}

function native(id: string): Design {
  const motor = motors.find(m => m.id === id)
  assert.ok(motor)
  return {
    ...initial, motor: id, kv: motor.kv, motorG: motor.mass, motorD: motor.diameter, motorH: motor.height,
    diameter: motor.prop, pitch: motor.pitch, blades: motor.blades, propG: motor.propG,
  }
}

test('the matched Aquila input-power curve keeps its measured values at the loaded voltage floor', () => {
  const drive = makeDrive(initial)
  assert.equal(drive.kind, 'curve')
  near(mass(initial), 95.3666)
  near(drive.watts(mass(initial) / 4), 5.7443677)
  for (const [gf, watts] of [[11, 2.26], [26, 6.33], [42, 12.8], [60, 21.04],
    [80, 30.43], [97, 40.63], [113, 51.66], [128, 63.57], [142, 77.47]]) {
    near(drive.watts(gf), watts)
  }
  assert.equal(drive.watts(0), 0)
  assert.ok(Number.isNaN(drive.watts(10)))
  assert.ok(Number.isNaN(drive.watts(143)))
  assert.equal(drive.rpm(143), null)
  // Check the anchor exactly and compare the constant-CT fit with the other
  // eight measured speeds on the GF 2218-3 sheet (within 5% across the chart).
  near(drive.rpm(142)!,41219)
  for(const [gf,rpm] of [[11,11191],[26,16957],[42,21901],[60,26154],[80,30416],[97,33674],[113,36610],[128,39019]]){
    near(drive.rpm(gf)!/rpm,1,.05)
  }
})

test('the matched GEPRC and EX1404 entries use their own stand data', () => {
  const geprc = makeDrive(native('geprc'))
  assert.equal(geprc.kind, 'curve')
  near(geprc.watts(48), 11.33)
  near(geprc.rpm(1.15/.00980665)!,28927)
  near(geprc.torque(1.15/.00980665)!,7.6)
  const ex1404 = makeDrive(native('ex1404'))
  assert.equal(ex1404.kind, 'curve')
  near(ex1404.watts(76), 12.5)
})

test('independent prop and winding edits change the estimate and keep nearby edits continuous', () => {
  const hover = mass(initial) / 4
  const drive = makeDrive(initial)
  for (const overrides of [{ diameter: 52 }, { pitch: 2.4 }, { blades: 2 }, { kv: 9000 }]) {
    const changed = makeDrive({ ...initial, ...overrides })
    assert.equal(changed.kind, 'proxy')
    assert.ok(Number.isFinite(changed.watts(hover)))
    assert.ok(Math.abs(changed.watts(hover) - drive.watts(hover)) > 0.01)
    assert.ok(Math.abs(changed.peak - drive.peak) > 1)
  }
  const moreBlades = makeDrive({ ...initial, blades: 4 })
  assert.ok(moreBlades.rpm(hover)! < drive.rpm(hover)!)
  const slightlyLarger = makeDrive({ ...initial, diameter: initial.diameter + 0.00001 })
  near(slightlyLarger.watts(hover), drive.watts(hover), 0.00001)
  near(slightlyLarger.peak, drive.peak, 0.001)
  const heavier = { ...initial, motorG: initial.motorG + 1 }
  assert.ok(makeDrive(heavier).watts(mass(heavier) / 4) > drive.watts(hover))
})

test('the loaded voltage affects headroom and the per-leg cap uses ESC input watts', () => {
  const baseline = makeDrive(initial)
  const fresh = makeDrive({ ...initial, voltage: 8.4 })
  const limited = makeDrive({ ...initial, legAmps: 1.5 })
  assert.ok(fresh.peak > baseline.peak)
  near(fresh.watts(26), baseline.watts(26))
  assert.ok(limited.peak < baseline.peak)
  near(limited.watts(limited.peak) / (initial.voltage - 0.1), 1.5)
  assert.match(limited.peakReason, /ESC input current/)
  assert.equal(makeDrive({ ...initial, legAmps: 0 }).peak, 0)
})

test('the 1503 anchors reproduce the project model and malformed choices remain unknown', () => {
  const d = native('1503')
  const four = makeDrive(d)
  assert.equal(four.kind, 'model')
  near(four.watts(45), 5.3979, 0.0002)
  const six = makeDrive({ ...d, diameter: 152.4, pitch: 3.1, blades: 2 })
  near(six.rpm(1.129 / 9.80665 * 1000) ?? NaN, 7000)
  for (const overrides of [{ diameter: 160 }, { pitch: 6 }, { kv: NaN }, { motor: 'missing' }]) {
    const unknown = makeDrive({ ...initial, ...overrides })
    assert.ok(Number.isNaN(unknown.peak))
    assert.ok(Number.isNaN(unknown.watts(24)))
    assert.equal(unknown.rpm(24), null)
  }
})

test('the pack catalog preserves the separate delivered energy and reserve inputs', () => {
  assert.deepEqual(packs.map(p => p.id), ['gnb450', 'gnb550', 'gnb650', 'rt850', 'ol1300', 'p30b', 'p45d'])
  const p30b = packs.find(p => p.id === 'p30b')!
  const p45d = packs.find(p => p.id === 'p45d')!
  near(p30b.capacity / 1000 * 7.4 * p30b.delivered / 100, 16.96)
  near(p45d.capacity / 1000 * 7.4 * p45d.delivered / 100, 26.74)
})
