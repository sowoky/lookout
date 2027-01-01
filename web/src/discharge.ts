import type { Design } from './types.ts'

export const fullV=8.4
export const floorV=6.4

// Sensitivity model, not a measured cell curve. Loaded voltage falls linearly
// with delivered Wh. The time load has fixed watts, so V is linear in time too.
export function discharge(d:Design,deliveredWh:number,watts:number,driveMinV:number){
  const span=d.startV-floorV
  const reserveV=floorV+span*d.reserve/100
  const packMinV=watts/d.amps
  const endV=Math.max(reserveV,packMinV,driveMinV)
  if(!(endV<d.startV && watts>0 && deliveredWh>0))return
  const limited=endV>reserveV
  const wh=deliveredWh*(limited?(d.startV-endV)/span:1-d.reserve/100)
  const seconds=3600*wh/watts
  // Integrate I = P/V over time. P divided by mean voltage would understate it.
  const meanA=watts*Math.log1p((d.startV-endV)/endV)/(d.startV-endV)
  return {seconds,wh,endV,meanV:(d.startV+endV)/2,meanA,
    stop:limited?(packMinV>=driveMinV?'Pack current':'Drive or ESC limit'):'Energy reserve'}
}
