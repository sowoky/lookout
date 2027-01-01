import assert from 'node:assert/strict'
import test from 'node:test'
import {first,examples,fields,decode,vary,type Field} from '../src/choices.ts'
import {bladePairs,clearance,explanation,ringLimit,remainingGap} from '../src/clearance.ts'
import {sensitivity,ranked,groups} from '../src/metrics.ts'
import {solve} from '../src/model.ts'
import type {Design} from '../src/types.ts'

const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected)

test('flight and motion suggestions use design decisions and match the corresponding edits',()=>{
  for(const {d} of [...examples,{d:{...examples[2].d,voltage:6.4}}]){
    const base=solve(d),trials=sensitivity(d)
    for(const id of [...groups.Flight,...groups.Engineering]){
      if(['energy','fraction','mass','payload'].includes(id))continue
      for(const dir of [-1,1] as const){
        const list=ranked(id,base,trials,dir,Infinity)
        assert.deepEqual(ranked(id,base,trials,dir),list.slice(0,2))
        if(!Number.isFinite(base.values[id])){
          assert.ok(id==='maxCurrent'||id==='maxEscCurrent')
          assert.equal(list.length,0)
          continue
        }
        if(id!=='horizontal')assert.ok(list.length,d.diameter+' '+id+' '+dir)
        assert.equal(new Set(list.map(t=>t.field)).size,list.length)
        for(const t of list){
          assert.equal(t.invalid,'')
          assert.ok(!['capacity','reserve','delivered','allowance','dragArea','tilt','amps','legAmps','voltage','startV'].includes(t.field))
          assert.notEqual(fields[t.field][1],'g')
          if(t.field!=='blades')near(t.values.mass,base.values.mass)
          near(t.values.energy,base.values.energy)
          near(solve(vary(d,t.field,t.value)).values[id]-base.values[id],t.delta)
          assert.ok(dir*t.delta>0)
        }
      }
    }
  }
})

test('guidance shows the cost of higher pitch and does not suggest raising the tilt cap',()=>{
  const d=first,s=solve(d),trials=sensitivity(d)
  for(const direction of [-1,1] as const){
    assert.equal(ranked('flight',s,trials,direction)[0].field,'pitch')
    assert.equal(ranked('roll',s,trials,direction)[0].field,'spanX')
    assert.equal(ranked('pitchRate',s,trials,direction)[0].field,'spanY')
    assert.ok(ranked('wind',s,trials,direction).some(t=>t.field==='blades'))
    assert.equal(ranked('load',s,trials,direction)[0].field,'diameter')
    assert.deepEqual(ranked('horizontal',s,trials,direction),[])
  }
  const more=ranked('flight',s,trials,1,Infinity)
  assert.ok(more.length>2&&more.some(t=>t.field==='kv'))
  const longer=more[0]
  assert.equal(s.drive.kind,'curve')
  assert.equal(longer.kind,'proxy')
  near(longer.value,1.6)
  assert.ok(longer.values.rpm>s.values.rpm)
  assert.ok(ranked('mass',s,trials,-1).every(t=>fields[t.field][1]==='g'))
  assert.ok(ranked('energy',s,trials,1).some(t=>t.field==='capacity'))
})

test('the overhead line uses the nearest points on the two installed outlines and the section matches the solver',()=>{
  const designs:Design[]=[...examples.map(e=>e.d),{...first,guard:2,packRotate:true,boardRotate:true,mount:'bottom'},
    {...first,layout:'plus',guard:3},{...first,spanY:56,guard:1,packZ:35},
    {...first,spanX:49,board:'custom',boardW:120,boardL:120,packW:80,packL:120}]
  for(const d of designs){
    const s=solve(d)
    for(const g of bladePairs(s)){
      const c=clearance(d,s,g.name)
      near(Math.hypot(c.tip[0]-c.origin[0],c.tip[1]-c.origin[1]),d.diameter/2)
      near(Math.hypot(c.tip[0]-c.edge[0],c.tip[1]-c.edge[1]),Math.abs(c.side))
      if(g.gap>0)near(Math.hypot(Math.max(0,c.side),Math.max(0,c.vertical)),g.gap)
      else assert.ok(c.side<=1e-9&&c.vertical<=1e-9)
      assert.ok(!/NaN|undefined/.test(explanation(d,c)))
    }
  }
  const s=solve(first),pcb=clearance(first,s,'Propeller / PCB'),pack=clearance(first,s,'Propeller / battery')
  near(pcb.vertical,16.79)
  near(pcb.side,3.4090708689776257)
  near(pack.side,Math.hypot(31,17.5)-first.diameter/2)
  near(pack.vertical,-7.1)
  assert.deepEqual(pack.edge,[12.5,-24])
  assert.equal(pcb.cover,0)
  assert.equal(pack.cover,0)
})

test('changing only the vertical gap can resolve contact while leaving projected area unchanged',()=>{
  const hit={...first,diameter:72},moved={...hit,propZ:35}
  const a=solve(hit),b=solve(moved)
  assert.equal(a.invalid,'Overlapping parts')
  assert.ok(a.f.packShadow>0)
  near(a.f.packShadow,b.f.packShadow)
  near(a.f.shadow,b.f.shadow)
  assert.equal(b.invalid,'')
  const evenHigher=solve({...moved,propZ:45})
  near(b.values.flight,evenHigher.values.flight)
  near(b.values.hover,evenHigher.values.hover)
})

test('the default readings focus on flight outcomes while technical readings have their own tab',()=>{
  assert.deepEqual(groups.Flight,['flight','payload','efficiency','wind','climb','up','cruise','horizontal','roll','pitchRate'])
  assert.deepEqual(groups.Engineering,['maxCurrent','maxEscCurrent','twr','current','headroom','mass','hover','rpm','torque','energy','fraction','load','heavy'])
  assert.deepEqual(Object.values(groups).flat().sort(),Object.keys(solve(first).values).sort())
})

test('installed payload and steady hover limits account for placement, balance and pack limits',()=>{
  for(const {d} of examples){
    const s=solve(d)
    const limit=s.values.payload
    assert.ok(limit>=d.payloadG)
    assert.ok(solve({...d,payloadG:limit}).possible)
    if(limit<fields.payloadG[3])assert.ok(!solve({...d,payloadG:limit+.01}).possible)
  }
  const offset={...first,payloadY:-45},center={...first,payloadY:0}
  assert.ok(solve(offset).values.payload<solve(center).values.payload)
  const clash={...first,diameter:72}
  assert.ok(Number.isNaN(solve(clash).values.payload))
})

test('extra movement consumes room without altering the flight model or invalidating old designs',()=>{
  const original=solve(first),d={...first,movement:8}
  const {movement,...legacy}=d
  near(remainingGap(original.values.bladeGap,movement),-.351544977)
  near(remainingGap(.3,.1+.2),0)
  assert.deepEqual(solve(d).values,original.values)
  assert.deepEqual(decode({name:'old',d:legacy}).d,first)
  assert.deepEqual(decode({name:'new',d}).d,d)
})

test('ring diameter limit is the first collision, including the 1 mm wall and extra height',()=>{
  for(const patch of [{guard:3},{guard:1,propZ:35},{guard:1,propZ:18.8},{guard:1,boardRotate:true,packRotate:true,packZ:35}]){
    const d={...first,...patch}
    const s=solve(d),limit=ringLimit(d,s)!
    assert.ok(limit)
    assert.equal(solve({...d,diameter:limit.diameter-.001}).conflict,false)
    const hit=solve({...d,diameter:limit.diameter})
    assert.equal(hit.gaps[0].gap,0)
    assert.ok(hit.gaps[0].name.startsWith('Guard /'))
    assert.equal(hit.conflict,true)
  }
  assert.equal(ringLimit(first,solve(first)),undefined)
})

test('decimal tangency, installed offsets and unsupported readings never create a false pass',()=>{
  const s=solve({...first,boardZ:0,packZ:12.06})
  assert.equal(s.gaps[0].name,'Battery / PCB')
  assert.equal(s.gaps[0].gap,0)
  assert.ok(s.conflict&&Number.isNaN(s.values.flight))
  const nearLimit={...first,diameter:71}
  const base=solve(nearLimit),trials=sensitivity(nearLimit)
  const clash=trials.find(t=>t.field==='diameter'&&t.change>0)!
  assert.ok(clash.conflict)
  assert.ok(!ranked('width',base,trials,1).some(t=>t.field===clash.field))
  for(const field of ['packY','spanX','propZ','guard'] as Field[]){
    for(const extreme of fields[field].slice(2,4)){
      const d={...first,[field]:extreme},s=solve(d)
      assert.ok(clearance(d,s,'Propeller / guard').g)
    }
  }
})
