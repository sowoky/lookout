import type {Design} from './types.ts'
import {boardData} from './board-data.ts'
export const payloadLimitG=200
export const [stockBoard]=boardData

// The I56 motor spacing with the AIO scallops centered between the four disks.
export const initial: Design = {
  motor:'aquila', kv:10500, motorG:3.5, motorD:13.6, motorH:9,
  diameter:55.9, pitch:1.8, blades:3, propG:.58, scalePropMass:true, spin:'in', mount:'top',
  layout:'x', spanX:87, spanY:83, propZ:11.3, bladeHalf:2.3, movement:0, guard:0,
  battery:'gnb550', capacity:550, batteryG:31, delivered:90,
  packW:25, packL:48, packH:14.5, packY:0, packZ:8.85, packRotate:false,
  board:stockBoard.id, boardG:stockBoard.mass, boardW:stockBoard.width, boardL:stockBoard.length,
  boardY:stockBoard.rotorLayout.boardY, boardZ:-12.6, boardH:stockBoard.stackHeight, boardRotate:false,
  frameG:17.48, hardwareG:10.04, payloadG:8.95, payloadY:-27,
  auxW:4.5, reserve:20, allowance:10, amps:15, legAmps:6, voltage:7.4, startV:8.4,
  tilt:30, dragArea:0
}
export function mass(d: Design) {
  return d.batteryG + d.boardG + d.frameG + d.hardwareG + d.payloadG + 4*(d.motorG + d.propG)
}
