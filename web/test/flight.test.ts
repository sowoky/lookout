import assert from 'node:assert/strict'
import test from 'node:test'
import {examples,first,vary,propChange} from '../src/choices.ts'
import {angleToPitch,bladeAngle,pitchRegion,scaleProp} from '../src/prop.ts'
import {da4002Pitch,da4052Pitch,da4022Blades,da4052Blades} from '../src/prop-data.ts'
import {solve} from '../src/model.ts'
import {makeDrive} from '../src/drive.ts'
import {bodyAreas} from '../src/airspeed.ts'
import {gravity,rho} from '../src/rotor.ts'

function near(value:number,expected:number,tol=1e-7){
  assert.ok(Math.abs(value-expected)<tol,value+' vs '+expected)
}

test('the pitch display and the twist at each span use the same helix',()=>{
  for(const {d} of examples)for(const p of [.5,1.8,2.35,6]){
    near(angleToPitch(bladeAngle(p,d.diameter),d.diameter),p)
    assert.ok(bladeAngle(p,d.diameter,.5)>bladeAngle(p,d.diameter,.75))
  }
  near(bladeAngle(2.4,101.6,.5),20.905, .001)
  near(bladeAngle(2.4,101.6,1),10.812, .002)
})

test('the 5500 RPM transfer uses independent UIUC thrust and shaft power ratios',()=>{
  // Raw rows from DA4002_5x4.92_static_1190ga and DA4022_5x3.75_3b_static_0690md.
  const f=(5500-5416.667)/(5926.667-5416.667)
  near(da4002Pitch[3][1],.143832+f*(.147838-.143832))
  near(da4002Pitch[3][2],.143641+f*(.147878-.143641))
  near(da4022Blades[1][1],.2033+20/164.444*(.209129-.2033))
  near(da4022Blades[1][2],.130051+20/164.444*(.132927-.130051))
  for(const [key,source] of [['da4002',da4002Pitch],['da4052',da4052Pitch]] as const){
    const ref={diameter:127,pitch:3.75,blades:2,ct:source[2][1],cp:source[2][2]}
    for(const [ratio,ct,cp] of source){
      const scaled=scaleProp(ref,{...ref,pitch:ratio*5},{pitch:key})
      near(scaled.ct,ct)
      near(scaled.cp,cp)
    }
  }
  const base={...first,blades:2,ct:.1,cp:.06}
  for(const blades of [3,4]){
    const change=scaleProp(base,{...base,blades})
    for(const key of ['ct','cp'] as const){
      const i=key==='ct'?1:2
      near(change[key]/base[key],Math.sqrt(da4022Blades[blades-2][i]/da4022Blades[0][i]*
        da4052Blades[blades-2][i]/da4052Blades[0][i]))
    }
  }
})

test('GWS pairs outside the fit give the equal-lift power comparisons shown in the model notes',()=>{
  // UIUC Vol. 2, [RPM, CT, CP]. Interpolate measured watts at equal lift.
  // At fixed diameter and density the constants in T and P cancel in ratios.
  type Row=[number,number,number]
  const t=([rpm,ct]:Row)=>ct*rpm**2
  const p=([rpm,,cp]:Row)=>cp*rpm**3
  function check(inches:number,pitch:number,next:number,a:Row,b:Row,c:Row,observed:number,estimate:number){
    const f=(t(a)-t(b))/(t(c)-t(b))
    assert.ok(f>0&&f<1)
    const measured=(p(b)+f*(p(c)-p(b)))/p(a)
    const ref={diameter:inches*25.4,blades:2,pitch,ct:a[1],cp:a[2]}
    const changed=scaleProp(ref,{...ref,pitch:next})
    const predicted=(changed.cp/ref.cp)/(changed.ct/ref.ct)**1.5
    near(measured,observed,.001)
    near(predicted,estimate,.001)
  }
  // gwsdd_3x2_static_0392rd and gwsdd_3x3_static_0401rd
  check(3,2,3,[10030,.135044,.069057],[7926.667,.191887,.139478],[8876.667,.193651,.139657],1.190,1.297)
  // gwsdd_4x2.5_static_0374rd and gwsdd_4x4_static_0437rd
  check(4,2.5,4,[9913.333,.128861,.056527],[8433.333,.169608,.127449],[8936.667,.170732,.127661],1.490,1.331)
})

test('at hover the moving-rotor equations recover the static operating point and zero H force',()=>{
  for(const {d} of examples)for(const blades of [2,3,4,5]){
    const s=solve(vary(d,'blades',blades))
    for(const gf of s.f.loads){
      const p=s.drive.moving(gf,0,0)!
      near(p.rpm,s.drive.rpm(gf)!)
      near(p.torque,s.drive.torque(gf)!)
      near(p.watts,s.drive.watts(gf))
      near(p.drag,0)
      assert.equal(p.limit,'')
    }
  }
})

test('the old pitch cutoff is continuous, high pitch costs power, and unsupported geometry explains its boundary',()=>{
  const ref=solve(first),steep=solve({...first,pitch:2.6}),beyond=solve({...first,pitch:2.65})
  assert.equal(ref.drive.kind,'curve')
  assert.equal(steep.drive.kind,'proxy')
  assert.ok(steep.values.rpm<ref.values.rpm && steep.values.torque>ref.values.torque)
  assert.ok(steep.values.flight<ref.values.flight && steep.values.hover>ref.values.hover)
  assert.ok(beyond.values.cruise<ref.values.cruise && beyond.values.flight>0)
  for(const ratio of [.316,.53,.75,.984,1,1.2,1.5]){
    const pitch=ratio*first.diameter/25.4
    const a=solve({...first,pitch:pitch-1e-7}),b=solve({...first,pitch:pitch+1e-7})
    near(a.values.hover,b.values.hover,.0001)
    near(a.values.cruise,b.values.cruise,.001)
  }
  // APC 5x7.5E / 5x11E at 6000 rpm. Thrust drops while shaft power grows.
  const a={diameter:50.8,blades:2,pitch:3,ct:.1585,cp:.1348}
  const b=scaleProp(a,{...a,pitch:4.4})
  near(b.ct,.1554)
  near(b.cp,.2038)
  assert.equal(pitchRegion({...first,pitch:.5}),'low')
  const missing=solve({...first,pitch:5})
  assert.match(missing.drive.peakReason,/4.84 in/)
  assert.ok(Number.isNaN(missing.values.flight)&&Number.isNaN(missing.values.wind)&&!missing.air)
  near(missing.values.bladeGap,ref.values.bladeGap)
  const shallow=solve({...examples[3].d,pitch:.75,blades:5})
  assert.ok(shallow.possible && shallow.values.flight>0)
  assert.ok(!shallow.air && Number.isNaN(shallow.values.cruise) && Number.isNaN(shallow.values.wind))
})

test('adding blades changes cruise, rotor drag, torque and maximum lift even at fixed weight',()=>{
  for(const {d} of examples){
    const fixed={...d,voltage:6.4,scalePropMass:false}
    const two=solve(vary(fixed,'blades',2)),four=solve(vary(fixed,'blades',4))
    near(two.grams,four.grams)
    assert.ok(four.values.rpm<two.values.rpm && four.values.torque>two.values.torque)
    assert.ok(four.air!.front.rotors>two.air!.front.rotors)
    assert.ok(four.values.cruise<two.values.cruise && four.values.wind<two.values.wind)
    assert.notEqual(two.values.twr,four.values.twr)
    assert.ok(four.values.flight>two.values.flight)
    const fifth=solve(vary(d,'blades',5))
    assert.match(fifth.drive.warnings.join(' '),/fifth blade/i)
    assert.ok(fifth.values.torque>four.values.torque)
  }
  const pair={...first,blades:2,propG:.33}
  near(propChange(pair,3).propG,.43)
  near(solve(vary(pair,'blades',3)).grams,solve(pair).grams+.4)
  near(vary(vary(first,'blades',4),'blades',3).propG,first.propG)
  let d=first
  for(let i=0;i<20;i++)for(const count of [2,5,4,3])d=vary(d,'blades',count)
  near(d.propG,first.propG)
  for(const propG of [.1,20]){
    const custom={...first,propG}
    for(const count of [2,4,5]){
      const edited=vary(custom,'blades',count)
      assert.equal(edited.scalePropMass,false)
      near(vary(edited,'blades',3).propG,propG)
    }
  }
})

test('only the available power, tilt, geometry and rotor loads determine the speed limits',()=>{
  for(const {d} of examples){
    const s=solve(d),a=s.air!
    assert.ok(a.front.speed>a.side.speed)
    assert.ok(s.values.wind<a.side.speed)
    assert.ok(a.heading%5===0 && a.heading%90!==0)
    assert.ok(a.wind.area>a.side.area)
    near(s.values.cruise,a.front.speed)
    near(a.climb.thrust,s.weight+a.climb.body)
    for(const p of [a.front,a.side,a.wind]){
      const angle=p.tilt*Math.PI/180
      assert.ok(p.speed>0 && p.tilt<=d.tilt && p.watts<=d.amps*d.voltage)
      near(p.body,.5*rho*p.area*p.speed**2)
      near(p.thrust*Math.cos(angle)+p.rotors*Math.sin(angle),s.grams*gravity/1000,1e-5)
      near(p.thrust*Math.sin(angle)-p.rotors*Math.cos(angle),p.body,1e-5)
      assert.ok(p.limit)
    }
  }
  const light=solve(first)
  assert.equal(light.air!.front.limit,'Controller tilt')
  // At 30° the Aquila fit needs just under 32 W. Give both designs enough
  // tilt for the 5 A pack constraint to bind before the controller does.
  const open=solve({...first,tilt:35,voltage:6.4}),budget=solve({...first,tilt:35,voltage:6.4,amps:5})
  assert.equal(open.air!.front.limit,'Controller tilt')
  assert.equal(budget.air!.front.limit,'Pack current')
  near(budget.air!.front.watts,32,.002)
  assert.ok(budget.values.cruise<open.values.cruise)
  assert.ok(solve({...first,tilt:20}).values.wind<light.values.wind)
  assert.ok(solve({...first,guard:2}).values.wind<light.values.wind)
  assert.ok(solve({...first,dragArea:80}).values.wind<light.values.wind)
  assert.ok(solve({...first,packH:18}).values.wind<light.values.wind)
  assert.ok(!solve({...first,amps:2}).air)
  assert.ok(!solve({...first,diameter:72}).air)
  const fixed={...first,dragArea:30},p=solve(fixed).air!.front
  near(p.area,.003)
  assert.ok(p.rotors>0)
  near(solve(fixed).values.wind,p.speed)
  assert.ok(makeDrive({...first,legAmps:1}).moving(35,4,6)!.limit.includes('ESC'))
})

test('rotating the pack interchanges its front and side areas without changing the plan area',()=>{
  const rot={...first,packRotate:true}
  const a=bodyAreas(first,solve(first).f),b=bodyAreas(rot,solve(rot).f)
  near(a.top,b.top)
  near(b.front-a.front,a.side-b.side)
  near(b.front-a.front,1.3*(first.packL-first.packW)*first.packH/1e6)
  const square={...first,board:'custom',boardW:40,boardL:40,packW:20,packL:20}
  const c=bodyAreas(square,solve(square).f)
  near(c.front,c.side)
  assert.ok([45,135].includes(c.heading))
  near(c.broadest-c.front,1.3*(Math.SQRT2-1)*(40*square.boardH+20*square.packH)/1e6)
})
