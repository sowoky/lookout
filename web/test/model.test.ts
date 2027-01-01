import test from 'node:test'
import assert from 'node:assert/strict'
import { first as starter, examples, decode, limited, boardChoice, packChoice, fields, vary, type Field } from '../src/choices.ts'
import { boards } from '../src/fit.ts'
import { packs } from '../src/drive.ts'
import { solve } from '../src/model.ts'
import { ranked, sensitivity, valueText } from '../src/metrics.ts'

// Retain the low-voltage regressions independently of the default inspection point.
const first={...starter,voltage:6.4}

function near(measured:number, expected:number, tolerance=1e-6){
  assert.ok(Math.abs(measured-expected)<tolerance,measured+' vs '+expected)
}

test('reference aircraft closes the energy, power and mass budgets',()=>{
  const s=solve(first),v=s.values
  assert.equal(s.invalid,'')
  near(v.mass,95.3666)
  near(v.energy,7.4*.55*.90*.80)
  near(v.hover,27.4774708)
  near(v.current,v.hover/6.4)
  near(v.efficiency,95.3666/v.hover)
  near(v.flight,3600*v.energy/((v.hover-4.5)*1.1+4.5))
  assert.equal(valueText('flight',v.flight),'5:54')
  near(v.twr,2.6805365)
  near(v.bladeGap,7.648455)
  near(v.shadow,0)
  near(v.up,(v.twr-1)*9.80665)
  assert.ok(v.roll>0&&v.pitchRate>0)
})

test('legacy wind targets cannot change the design, autosave, baseline or speed estimates',()=>{
  const {scalePropMass,...old}=first
  assert.equal(scalePropMass,true)
  for(const wind of [0,5,25]){
    const d=decode({name:'saved build',d:{...old,wind,dragArea:25}}).d
    assert.deepEqual(d,first)
    assert.ok(!('wind' in d || 'wind' in fields))
    assert.deepEqual(solve(d).values,solve(first).values)
  }
  assert.equal(decode({name:'measured area',d:{...old,wind:20,dragArea:35}}).d.dragArea,35)
  assert.equal(decode({name:'measured area',d:{...first,dragArea:25}}).d.dragArea,25)
  assert.equal(decode({name:'measured area',d:{...first,wind:2,dragArea:25}}).d.dragArea,25)
})

test('an unsustainable low-voltage snapshot is distinct from early cutoff during the flight',()=>{
  const low=solve({...first,amps:2})
  assert.equal(low.invalid,'Power budget exceeded')
  assert.equal(low.limiter,'Drive data limit')
  assert.ok(Number.isNaN(low.values.twr))
  for(const amps of [2.25,2.5,3,4,4.5,5,8,15]){
    const s=solve({...first,amps})
    near(s.peakPower+first.auxW,first.voltage*amps)
    assert.equal(s.limiter,'Pack current budget')
    if(amps<=4){
      assert.ok(s.values.twr>0&&s.values.twr<1)
      assert.equal(s.possible,false)
      if(amps===4)assert.equal(s.plan?.stop,'Pack current')
      else assert.equal(s.invalid,'Power budget exceeded')
    }else if(amps===4.5){
      assert.equal(s.plan?.stop,'Energy reserve')
      assert.ok(Number.isFinite(s.values.hover))
    }else assert.equal(s.invalid,'')
  }
})

test('90% duty demand is independent of planning limits, balanced peak lift respects both',()=>{
  const s=solve(first)
  // At 6.4 V the model requests 90.92 gf per motor, between two chart rows.
  const perMotor=30.43+(90.91857134-80)/(97-80)*(40.63-30.43)
  near(s.values.maxCurrent,(4*perMotor+4.5)/6.4)
  near(s.values.maxEscCurrent,perMotor/6.3)
  near(s.peakCurrent,15)
  for(const patch of [{amps:2},{amps:30,legAmps:3},{amps:40,legAmps:10}]){
    const t=solve({...first,...patch})
    near(t.values.maxCurrent,s.values.maxCurrent)
    near(t.values.maxEscCurrent,s.values.maxEscCurrent)
  }
  const esc=solve({...first,amps:30,legAmps:3})
  assert.match(esc.limiter,/ESC input current/)
  assert.ok(esc.peakCurrent<s.peakCurrent)
  near(esc.peakCurrent,(esc.f.loads.reduce((sum,g)=>sum+esc.drive.watts(g*esc.values.twr),0)+first.auxW)/first.voltage)
  const extra=solve({...first,auxW:first.auxW+3.2,allowance:50})
  near(extra.values.maxCurrent,s.values.maxCurrent+.5)
  near(extra.values.maxEscCurrent,s.values.maxEscCurrent)
  const large={...examples[3].d,voltage:6.4}
  near(solve(large).values.maxCurrent,15.837224)
  near(solve({...large,voltage:8.4}).values.maxCurrent,22.946418)
})

test('a drive or geometry boundary is never presented as maximum current',()=>{
  const end=solve({...examples[2].d,voltage:7.4})
  assert.equal(end.drive.staticDemand?.boundary,'bench')
  assert.ok(Number.isFinite(end.peakCurrent))
  const contact=solve({...first,diameter:72})
  assert.ok(Number.isNaN(contact.peakCurrent))
  for(const s of [end,contact,solve({...first,pitch:5}),solve({...first,payloadG:180,payloadY:125})]){
    assert.ok(Number.isNaN(s.values.maxCurrent))
    assert.ok(Number.isNaN(s.values.maxEscCurrent))
  }
})

test('side and vertical separation identify the first contact without moving any other part',()=>{
  const s=solve(first)
  const pcb=s.gaps.find(g=>g.name==='Propeller / PCB')!
  near(pcb.planar!,3.409071)
  near(pcb.vertical!,16.79)
  near(pcb.gap,Math.hypot(3.409071,16.79))
  assert.equal(s.contact.part,'the battery')
  near(s.contact.diameter,2*Math.hypot(43.5-12.5,41.5-24))
  const before=solve({...first,diameter:s.contact.diameter-.001})
  const after=solve({...first,diameter:s.contact.diameter+.001})
  assert.ok(!before.conflict&&after.conflict)
  assert.ok(isNaN(after.values.flight))
  assert.equal(after.invalid,'Overlapping parts')
  near(before.grams,after.grams)
  const crossing=solve({...first,spanX:42})
  near(crossing.values.rotorGap,42-first.diameter)
  assert.ok(isNaN(crossing.values.load))
})

test('offsets, motor spacing and prop location change balance, fit and control leverage',()=>{
  const flat=solve(first)
  const stretched=solve({...first,spanX:125})
  near(stretched.grams,flat.grams)
  near(stretched.values.flight,flat.values.flight)
  assert.ok(stretched.f.rollI>flat.f.rollI&&stretched.values.roll<flat.values.roll)
  const high=solve({...first,propZ:35})
  assert.equal(high.contact.part,'another prop')
  near(high.contact.diameter,first.spanY)
  near(high.f.cgZ-flat.f.cgZ,(35-first.propZ)*4*(first.motorG+first.propG)/flat.grams)
  const unbalanced=solve({...first,payloadG:180,payloadY:125})
  assert.equal(unbalanced.invalid,'Cannot balance')
  assert.ok(isNaN(unbalanced.values.flight))
})

test('catalog choices round-trip with a full set of estimates at the low-voltage check',()=>{
  for(const example of examples){
    const imported=decode(JSON.parse(JSON.stringify(example)))
    assert.deepEqual(imported,example)
    const s=solve({...imported.d,voltage:6.4})
    assert.equal(s.invalid,'')
    assert.ok(Object.values(s.values).every(Number.isFinite))
  }
  for(const patch of [...boards.map(boardChoice),...packs.map(packChoice)]){
    const d={...first,...patch}
    assert.deepEqual(decode({name:'change',d}).d,d)
  }
  for(const bad of [{diameter:'40'},{blades:2.4},{layout:'rectangle'},{board:'unknown'},{scalePropMass:1},{pitch:Infinity}]){
    assert.throws(()=>decode({name:'invalid',d:{...first,...bad}}))
  }
})

test('sensitivity reruns real one-variable changes and leaves the baseline alone',()=>{
  const d=structuredClone(first),s=solve(d)
  assert.equal(limited('frameG',17.48),17.48)
  const trials=sensitivity(d)
  for(const dir of [-1,1] as const){
    const list=ranked('flight',s,trials,dir)
    assert.equal(list.length,2)
    for(const t of list){
      assert.ok(!['reserve','allowance','capacity'].includes(t.field))
      assert.ok(dir*t.delta>0)
      near(t.delta,solve(vary(d,t.field,d[t.field]+t.change)).values.flight-s.values.flight)
    }
  }
  near(trials.find(t=>t.field==='boardG'&&t.change===1)!.values.flight,350.785023)
  assert.deepEqual(first,d)
})

test('extreme slider positions leave no infinite values or invalid flight estimates',()=>{
  for(const {d} of examples){
    for(const k of Object.keys(fields) as Field[])for(const v of fields[k].slice(2,4)){
      const s=solve({...d,[k]:v})
      assert.equal(Number.isFinite(s.values.flight),s.invalid==='')
      for(const n of Object.values(s.values))assert.ok(![Infinity,-Infinity].includes(n))
    }
  }
})
