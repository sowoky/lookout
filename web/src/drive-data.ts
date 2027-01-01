import type { Motor, Pack } from './types.ts'

export const aquilaStand = 'https://cdn.shopify.com/s/files/1/1778/6615/files/1103_Brushless_Motors_load_performance.jpg?v=1775702611'
export const geprcStand = 'https://github.com/CarbonAeronautics/Manual-Quadcopter-Drone/blob/main/Carbon_Aeronautics_Quadcopter_Manual.pdf'
export const ex1404Stand = 'https://www.mdpi.com/1996-1073/18/14/3728'
export const motorEquations = 'https://web.mit.edu/drela/Public/web/qprop/motorprop.pdf'

// The manufacturer charts include 2S operation. The windings are electrical
// references only. Prop hubs, rotation, retention and cooling need separate checks.
export const sizingMotors = {
  a10: {
    id:'a10', name:'Hacker A10-15S', kv:2320, mass:15, diameter:21, height:21,
    prop:177.8, pitch:4, blades:2, propG:5.10, ohms:.289, idleAmps:.63,
    source:'https://www.hacker-motor-shop.com/Brushless-Motors/Hacker-Outrunner/Hacker-A10/A10/A10-15S-kv2320.htm?ProdNr=97100008&a=article&p=1159&shop=hacker_e',
    notes:'The 7.4 V chart pairs this motor with a 7×4 Slow Flyer. No-load current is specified at 8.4 V.',
  },
  x2204: {
    id:'x2204', name:'SunnySky X2204', kv:1480, mass:19.6, diameter:27, height:20.5,
    prop:203.2, pitch:3.8, blades:2, propG:7.09, ohms:.338, idleAmps:.1,
    source:'https://en.rcsunnysky.com/x-fixedwingseries/1098.html',
    notes:'The maker tested 8″ and 9″ GWS props on 2S. The APC estimates use the listed resistance and no-load current at 10 V.',
  },
  x2208: {
    id:'x2208', name:'SunnySky X2208', kv:1260, mass:46, diameter:27.5, height:27.5,
    prop:254, pitch:3.8, blades:2, propG:11.91, ohms:.122, idleAmps:.4,
    source:'https://en.rcsunnysky.com/x-fixedwingseries/1100.html',
    notes:'The maker tested a 10×4.7 on 2S. The 10×3.8 estimate uses the listed resistance and no-load current at 10 V. Height includes the shaft.',
  },
}

export const motorCatalog = {
  ...sizingMotors,
  aquila: {
    id: 'aquila', name: 'BETAFPV Aquila20 1103', kv: 10500, mass: 3.5, diameter: 13.6, height: 9,
    prop: 55.9, blades: 3, pitch: 1.8, propG: 0.58,
    source: 'https://betafpv.com/products/1103-brushless-motors-aquila20',
    notes: 'The 2S input-power curve used a Gemfan 2218-3. Motor dimensions are the project fit envelope.',
  },
  geprc: {
    id: 'geprc', name: 'GEPRC GR1105', kv: 5000, mass: 6, diameter: 14, height: 12,
    prop: 76.2, blades: 2, pitch: 1.6, propG: 0.83,
    source: 'https://geprc.com/product/gep-gr1105-motor/',
    notes: 'Carbon Aeronautics used a Gemfan 3018-2 at 7.8 V. Gemfan lists 1.6 in of pitch for this prop. Motor dimensions are estimates.',
  },
  ex1404: {
    id: 'ex1404', name: 'HappyModel EX1404', kv: 3500, mass: 8.5, diameter: 18, height: 13,
    prop: 101.6, blades: 2, pitch: 2.4, propG: 1.6,
    source: 'https://www.rotorama.com/product/happymodel-ex1404-3500kv-2',
    notes: 'The Gemfan LR 4024-2 curve was read approximately from Figure 7. Motor mass and envelope are planning allowances.',
  },
  '1503': {
    id: '1503', name: 'Budget 1503', kv: 2750, mass: 9, diameter: 18, height: 12,
    prop: 101.6, blades: 4, pitch: 3.6, propG: 4.584,
    source: 'https://www.aliexpress.us/item/3256812357228383.html',
    notes: 'The seller gives the 18 mm bell diameter. Body height and mass are planning allowances. This winding and its 2S duty need verification.',
  },
  '1306': {
    id: '1306', name: 'Motor Studio 1306', kv: 3000, mass: 12, diameter: 17, height: 16,
    prop: 101.6, blades: 2, pitch: 3.3, propG: 3.12,
    source: 'https://www.aliexpress.us/item/3256808665896648.html',
    notes: 'Seller lists 2–3S and 12 g. Motor dimensions are planning allowances. Prop defaults use the project APC 4×3.3 proxy and its fit allowances.',
  },
} satisfies Record<string, Motor>

export const motors: Motor[] = Object.values(motorCatalog)

// Percent of the common 7.4 V × Ah input, before reserve. The Li-ion entries
// use the project's conservative 10 A cell-derived Wh estimates to 3.2 V/cell.
export const packs: Pack[] = [
  {
    id: 'gnb450', name: 'GNB 450', capacity: 450, mass: 27, width: 17, length: 66, height: 13, delivered: 90,
    source: 'https://www.gaoneng.shop/products/gaoneng-gnb-2s-7.4v-450mah-80c-xt30-lipo-battery-long-type',
    notes: 'GNB4502S80A, XT30, LiPo. The project assumes 90% energy delivery.',
  },
  {
    id: 'gnb550', name: 'GNB 550', capacity: 550, mass: 31, width: 25, length: 48, height: 14.5, delivered: 90,
    source: 'https://www.gaoneng.shop/products/gaoneng-gnb-2s-7.4v-550mah-70c-xt30-lipo-battery',
    notes: 'GNB5502S70A, XT30, LiPo. The project assumes 90% energy delivery.',
  },
  {
    id: 'gnb650', name: 'GNB 650', capacity: 650, mass: 37, width: 25, length: 49, height: 17, delivered: 90,
    source: 'https://www.gaoneng.shop/products/gaoneng-gnb-2s-7.4v-650mah-70c-xt30-lipo-battery',
    notes: 'GNB6502S70A, 2S 70C XT30 LiPo, listed mass ±2 g. The project assumes 90% energy delivery.',
  },
  {
    id: 'rt850', name: 'Roaring Top 850', capacity: 850, mass: 52, width: 31, length: 66, height: 13.7, delivered: 90,
    source: 'https://www.altitudehobbies.com/products/roaring-top-850mah-2s-7-4v-80c-lipo-battery',
    notes: '445920, XT30, LiPo. The project assumes 90% energy delivery.',
  },
  {
    id: 'ol1300', name: 'Overlander 1300', capacity: 1300, mass: 71, width: 33, length: 69, height: 14, delivered: 90,
    source: 'https://overlander.co.uk/product/1300mah-7-4v-2s-25c-sport-lipo-battery/',
    notes: '2962. The project specifies the XT30 variant and assumes 90% energy delivery.',
  },
  {
    id: 'p30b', name: 'Flywoo Molicel P30B', capacity: 3000, mass: 100, width: 41, length: 70, height: 22.5,
    delivered: 100 * 16.96 / (3 * 7.4),
    source: 'https://batterybuddy.pl/produkt/molicel-inr18650-p30b/',
    notes: 'FW19003595, XT30UP, Li-ion. Nominal pack voltage 7.2 V. Independent cell data gives an estimated 16.96 Wh to 6.4 V at 10 A.',
  },
  {
    id: 'p45d', name: 'Flywoo BAK P45D', capacity: 4500, mass: 146, width: 47, length: 75, height: 25.5,
    delivered: 100 * 26.74 / (4.5 * 7.4),
    source: 'https://akkutests.de/akkus/bak-inr2170-45d.png',
    notes: 'FW19003589, XT30UP, Li-ion. Nominal pack voltage 7.2 V. Independent cell data gives an estimated 26.74 Wh to 6.4 V at 10 A.',
  },
]

export type Stand = {
  label: string
  source: string
  points: readonly (readonly [gf: number, watts: number])[]
}

// BETAFPV GF 2218-3 load chart, 100% command. The chart gives throttle, not PWM duty.
export const aquilaHigh = { volts:7.82, amps:9.90, rpm:41219, gf:142, watts:77.47 }

// electronics/aio/r0.1/lib/indoor-drives.csv and outdoor/propulsion/thrust-power.csv.
// Use the project transcription so the data here can be checked against each original.
export const aquilaCurve: Stand = {
  label: 'Aquila20 and Gemfan 2218-3 · BETAFPV bench data at about 7.9 V',
  source: aquilaStand,
  points: [[11, 2.26], [26, 6.33], [42, 12.80], [60, 21.04], [80, 30.43],
    [97, 40.63], [113, 51.66], [128, 63.57], [aquilaHigh.gf, aquilaHigh.watts]],
}

export const geprcCurve: Stand = {
  label: 'GR1105 and Gemfan 3018-2 · Carbon Aeronautics fit at 7.8 V',
  source: geprcStand,
  points: [[24, 6.18], [32, 7.89], [48, 11.33], [64, 14.76], [96, 21.62], [144, 31.92]],
}

export const ex1404Curve: Stand = {
  label: 'EX1404 and Gemfan LR 4024-2 · approximate Figure 7 points at 7.4 V nominal',
  source: ex1404Stand,
  points: [[21, 3.9], [50, 8.3], [76, 12.5], [101, 18.5], [124, 23.9]],
}
