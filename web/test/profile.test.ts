import assert from 'node:assert/strict'
import test from 'node:test'
import {decode,examples,first} from '../src/choices.ts'
import {solve} from '../src/model.ts'
import {powerProfile} from '../src/profile.ts'

function near(a:number,b:number,tol=1e-6){
  assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
}

test('the flight integrates current to reserve independently of the inspection point',()=>{
  const s=solve(first),p=s.plan!
  near(p.endV,6.8)
  near(p.meanV,7.6)
  near(p.wh,s.values.energy)
  near(p.wh,s.averageW*p.seconds/3600)
  let sum=0
  for(let i=0;i<1000;i++)sum+=s.averageW/(8.4-1.6*(i+.5)/1000)
  near(p.meanA,sum/1000)
  for(const voltage of [6,6.4,7.4,8.4]){
    const t=solve({...first,voltage})
    assert.deepEqual(t.plan,p)
    near(t.values.current,s.hoverW/voltage)
  }
  const sag=solve({...first,startV:7.9})
  near(sag.plan!.endV,6.7)
  assert.ok(sag.plan!.meanA>p.meanA)
  const {startV,...old}={...first,voltage:6.4}
  assert.deepEqual(decode({name:'existing',d:old}).d,{...old,startV})
})

test('a pack or a single ESC can end a planned flight before reaching reserve',()=>{
  const pack=solve({...first,amps:4}),esc=solve({...first,legAmps:.9})
  assert.equal(pack.plan?.stop,'Pack current')
  near(pack.plan!.endV,pack.averageW/4)
  near(pack.plan!.wh,pack.values.energy*(8.4-pack.averageW/4)/1.6)
  assert.equal(esc.plan?.stop,'Drive or ESC limit')
  near(esc.plan!.endV,.1+esc.drive.watts(esc.heavy)*1.1/.9)
  assert.ok(esc.plan!.wh<esc.values.energy)
  assert.equal(solve({...first,amps:4,startV:7}).plan,undefined)
  assert.equal(solve({...first,legAmps:.5}).plan,undefined)
})

test('all 21 points check four simultaneous loads, incomplete curves cannot set a maximum',()=>{
  const profile=powerProfile(first,solve(first))!
  assert.equal(profile.rows.length,21)
  assert.ok(profile.overPack&&profile.overEsc)
  assert.equal(profile.peak?.voltage,8.4)
  near(profile.peak!.maxCurrent,33.367491)
  for(const [i,r] of profile.rows.entries()){
    near(r.voltage,8.4-i*.1)
    const s=solve({...first,voltage:r.voltage})
    near(r.hover*r.voltage,s.hoverW)
    near(r.planned*r.voltage,s.averageW)
    near(r.recovery*r.voltage,first.auxW+s.f.loads.reduce((w,g)=>w+s.drive.watts(2*g),0))
    assert.equal(r.canRecover,s.values.twr>=2)
  }
  const limited={...first,amps:9}
  const rows=powerProfile(limited,solve(limited))!.rows
  assert.equal(rows[0].canRecover,true)
  assert.equal(rows.at(-1)!.canRecover,false)
  const four=examples[2].d
  assert.equal(powerProfile(four,solve(four))!.peak,undefined)
  assert.equal(powerProfile(first,solve({...first,diameter:72})),undefined)
})

test('the 6 inch study uses the light pack, blade inertia scales with mass at fixed speed',()=>{
  const d=examples[4].d,s=solve(d)
  assert.equal(d.battery,'p30b')
  near(s.grams,234.04)
  const six=powerProfile(d,s)!
  near(six.impulse,3e-6*1000*s.drive.rpm(s.heavy)!*Math.PI/30)
  const heavier={...d,propG:2*d.propG,motorG:d.motorG-d.propG}
  near(powerProfile(heavier,solve(heavier))!.impulse,2*six.impulse)
  // The 6″ prop has APC geometry. Only the tiny reference uses a uniform rod.
  near(six.impulse/powerProfile(first,solve(first))!.impulse,5.76,.01)
  assert.ok(six.rows.at(-1)!.canRecover)
  assert.ok(six.overEsc&&six.overPack)
})
