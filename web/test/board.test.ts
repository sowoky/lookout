import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3, InstancedMesh, Matrix4, Vector3} from 'three'
import {boardData} from '../src/board-data.ts'
import {initial} from '../src/defaults.ts'
import {fit} from '../src/fit.ts'
import {boardPart, disposePart} from '../src/parts.ts'

function near(actual:number, expected:number){
  assert.ok(Math.abs(actual-expected)<1e-5, `${actual} differs from ${expected}`)
}

test('r0.7.2 includes both BOM faces and uses the radio body without its RF keepout',()=>{
  const [pcb]=boardData
  assert.equal(pcb.stackHeight,9.62)
  const refs=new Map(pcb.packages.map(p=>[p[6],p]))
  assert.equal(refs.size,361)
  assert.equal(pcb.packages.filter(p=>p[5]==='F.Cu').length,152)
  assert.equal(pcb.packages.filter(p=>p[5]==='B.Cu').length,209)
  assert.equal(pcb.packages.reduce((count,p)=>count+pcb.padSets[p[10]].length,0),1273)
  assert.deepEqual(refs.get('U101')?.slice(0,6),[-9.93,9.15,8.07,34.65,3.25,'F.Cu'])
  assert.deepEqual(refs.get('J103')?.slice(4,10),[6.4,'F.Cu','J103',8.94,3.16,-52])
  assert.deepEqual(refs.get('D20')?.slice(4,6),[2.42,'B.Cu'])
})

test('face-down assembly centers the complete stack and rotates about the laminate center',()=>{
  for(const boardRotate of [false,true]){
    const d={...initial,boardRotate,boardY:4,boardZ:-10,boardH:boardRotate?6:9.62}
    const model=boardPart(d,fit(d))
    model.updateMatrixWorld()
    assert.ok(model.children.every(obj=>!obj.name || obj.name==='clearance'))
    const laminate=model.children.find(obj=>obj.userData.part==='laminate')!
    const shell=model.children.find(obj=>obj.userData.part==='J103')!
    const packages=model.children.find(obj=>obj.userData.part==='packages')
    assert.ok(packages instanceof InstancedMesh)
    const front=new Box3().setFromObject(shell)
    const back=new Box3().setFromObject(packages)
    const core=new Box3().setFromObject(laminate)
    near(front.min.z,d.boardZ-d.boardH/2)
    near(front.max.z,core.min.z)
    near(back.max.z,d.boardZ+d.boardH/2)
    near(core.max.z-core.min.z,.8)
    near(shell.position.x,boardRotate?-18.21:15)
    near(shell.position.y,d.boardY+(boardRotate?15:18.21))
    near(boardRotate?-back.min.x:back.max.y-d.boardY,34.65)
    const matrix=new Matrix4()
    let above=0,below=0
    for(let i=0;i<packages.count;i++){
      packages.getMatrixAt(i,matrix)
      const center=new Vector3().setFromMatrixPosition(matrix)
      if(center.z+d.boardZ>=core.max.z) above++
      if(center.z+d.boardZ<=core.min.z) below++
    }
    assert.ok(above>=209 && below>=152)
    assert.equal(above+below,packages.count)
    disposePart(model)
  }
})
