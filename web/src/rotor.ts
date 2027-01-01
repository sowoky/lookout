import type { PropGeometry, PropCoefficients } from './prop.ts'

export const rho = 1.225
export const gravity = 9.80665

// Gill & D'Andrea, Drones 3(4), 77 (2019), sections 2 and 4.
// https://www.mdpi.com/2504-446X/3/4/77
// Invert their symmetric-blade equations at known thrust. Rotation, in-plane
// drag H and shaft torque Q must all refer to the same operating point.
export function rotor(prop:PropGeometry, coeff:PropCoefficients) {
  const radius=prop.diameter/2000
  const forceScale=.5*rho*Math.PI*radius**2
  const rpmPerSpeed=60/(2*Math.PI*radius)
  const delta=.2 // fractional root cutout
  const theta=prop.pitch*25.4/(Math.PI*prop.diameter*(1-delta))
  // Convert UIUC n,D coefficients to 0.5 rho A (omega R)^2 and radius.
  const ct=8*coeff.ct/Math.PI**3, cq=8*coeff.cp/Math.PI**4
  const inflow=.5*Math.sqrt(ct)
  const lift=ct/(theta-inflow)
  // Use the APC reference chord at 93% radius from the project's
  // uiuc-static-geometry.csv (90% and 95% stations) in lieu of blade CAD.
  const solidity=prop.blades*(.4*.1141+.6*.0817)/Math.PI
  const k=(1+delta+delta**2)/3
  const loss=Math.max(0,cq-ct*inflow)
  // Bound zero-lift drag by the observed non-induced torque, so that fitted
  // drag at positive angle of attack cannot have a negative quadratic term.
  const profile=Math.min((1-delta)*solidity*.05,loss/k)
  const polar=Math.max(0,loss-k*profile)/(theta-inflow)**2

  return (gf:number, axial:number, across:number)=>{
    if (!(lift>0 && gf>0 && axial>=0 && across>=0)) return null
    const thrust=gf*gravity/1000/forceScale
    // T = 2 rho A vi (vi + axial). Solve the thrust quadratic for tip speed.
    const through=(axial+Math.sqrt(axial**2+thrust))/2
    const disc=through**2+4*theta*(thrust/lift-theta*across**2/(2*delta))
    if (disc<0) return null
    const tip=(through+Math.sqrt(disc))/(2*theta)
    const mu=across/tip, lambda=through/tip, alpha=theta-lambda
    const scale=forceScale*tip**2
    const drag=scale*mu*(profile+theta/(2*delta)*(lift*lambda+2*polar*alpha))
    const torque=scale*radius*1000*(profile*k+(polar*alpha+lift*lambda)*alpha+
      mu**2/2*(profile+polar*theta**2/delta))
    if (!(torque>0 && drag>=0)) return null
    // The paper excludes larger in-plane and axial advance ratios from its fit.
    return {torque, drag, rpm:tip*rpmPerSpeed, inRange:mu<=.3 && axial/tip<=.3}
  }
}
