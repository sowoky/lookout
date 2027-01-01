import assert from 'node:assert/strict'
import test from 'node:test'
import {decode} from '../src/choices.ts'
import {makeDrive,packs,slowRpm} from '../src/drive.ts'
import {solve} from '../src/model.ts'
import {gravity} from '../src/rotor.ts'
import {sizeDefaults,sizeMotors,sizeSweep} from '../src/sizing.ts'

const defaults=sizeDefaults()
function near(a:number,b:number,tol=1e-6){
  assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
}

test('APC static and moving models agree at each prop’s published 6000 rpm point',()=>{
  const raw=[
    [152.4,3.12,3,.829,4.914],
    [177.8,5.10,6,1.689,12.371],
    [203.2,7.09,14,2.856,23.139],
    [228.6,9.07,24,4.201,36.343],
    [254,11.91,41,5.945,55.02],
  ]
  for(const [i,r] of sizeSweep(defaults).entries()){
    const [diameter,mass,inertia,t,w]=raw[i]
    near(r.p.diameter,diameter)
    near(r.p.propG,mass)
    near(r.p.inertia,inertia*1e-6,1e-10)
    const drive=makeDrive(r.d),gf=t*1000/gravity,point=drive.load!(gf)
    near(point.rpm,6000)
    near(point.torque*point.rpm*Math.PI/30000,w)
    const flow=drive.moving(gf,0,0)!
    near(flow.rpm,point.rpm)
    near(flow.watts,point.watts)
  }
})

test('the O6 study carries the heavier pack and accounts for four sets of longer arms and wires',()=>{
  const rows=sizeSweep(defaults),heavy=sizeSweep({...defaults,pack:'p45d'})
  near(rows[0].grams,234.04)
  for(const [i,r] of rows.entries()){
    near(r.d.spanY-r.d.diameter,12.6)
    near(r.d.spanX-r.d.diameter,30.6)
    near(heavy[i].grams-r.grams,46)
    near(heavy[i].ceiling,r.ceiling)
    if(i)assert.ok(r.d.frameG>rows[i-1].d.frameG&&r.d.hardwareG>rows[i-1].d.hardwareG)
    near(r.recovery.packA,3.3+4*r.recovery.watts/6.3)
    assert.equal(r.limit,'Pack current')
    assert.equal(r.recovery.ok,r.margin>=0)
  }
  near(rows[1].recovery.packA,14.85,.01)
  assert.ok(rows[1].recovery.ok&&!rows[2].recovery.ok)
  assert.ok(rows[2].hover.ok)
  assert.ok(heavy[0].hover.ok&&!heavy[0].recovery.ok)
})

test('linear ramps cost torque, winding heat and pack current and leave hover unchanged',()=>{
  const slow=sizeSweep({...defaults,rampMs:500}),quick=sizeSweep({...defaults,rampMs:250})
  for(const [i,r] of slow.entries()){
    near(quick[i].recovery.extraTorque,r.recovery.extraTorque*2)
    near(quick[i].hover.packA,r.hover.packA)
    assert.ok(quick[i].recovery.copperW>r.recovery.copperW)
    assert.ok(r.recovery.packA>r.steady.packA)
    assert.equal(r.minMs<=500,r.recovery.ok)
    assert.equal(r.minMs<=250,quick[i].recovery.ok)
  }
  near(slow[1].recovery.packA,17.04,.01)
  assert.ok(slow[0].recovery.ok&&!slow[1].recovery.ok)
  const lower={...defaults,motor:'x2204',rampMs:500}
  const alt=sizeSweep(lower)
  assert.ok(!alt[0].recovery.ok&&alt[0].limit==='Motor voltage')
  near(alt[2].recovery.packA,14.52,.01)
  const reserve=sizeSweep({...lower,extra:10})
  assert.ok(reserve[1].recovery.ok&&!reserve[2].recovery.ok)
  near(reserve[2].recovery.packA,15.64,.01)
  assert.equal(reserve[1].minimumV,6.4)
  assert.equal(reserve[2].minimumV,6.7)
  assert.equal(reserve[4].minimumV,undefined)
  for(const {voltage,packA,ok} of reserve[2].sweep){
    const r=sizeSweep({...lower,extra:10,voltage})[2]
    near(packA,r.recovery.packA)
    assert.equal(ok,r.recovery.ok)
    assert.equal(ok,voltage>=6.7)
  }
})

test('ESC and RPM ceilings apply independently and raw command demand stays visible',()=>{
  const restricted=sizeSweep({...defaults,legAmps:2})[0]
  assert.equal(restricted.limit,'ESC input')
  const full=sizeSweep({...defaults,amps:70,legAmps:30,voltage:8.4})[0]
  assert.equal(full.limit,'Prop RPM')
  assert.equal(full.d.amps,15)
  const drive=makeDrive(full.d)
  near(drive.rpm(drive.peak)!,slowRpm(6))
  assert.ok(drive.staticDemand!.rpm>slowRpm(6))
  assert.equal(drive.minimumPackV(drive.peak+1,0),Infinity)
})

test('all catalog studies round-trip through the designer with four balanced loads and clear geometry',()=>{
  for(const {id:motor} of sizeMotors)for(const {id:pack} of packs){
    for(const r of sizeSweep({...defaults,motor,pack})){
      const {d}=decode({d:r.d,name:'study'})
      assert.deepEqual(d,r.d)
      const s=solve(d)
      assert.equal(s.conflict,false,[motor,pack,r.p.key].join(' '))
      near(s.heavy,r.grams/4)
      near(s.hoverW,4*r.hover.watts+d.auxW)
    }
  }
})
