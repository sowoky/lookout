# Lookout flight board · r0.7.2

[Project](aio.kicad_pro) · [Layout](aio.kicad_pcb) · [Schematic](aio.kicad_sch) · [BOM](bom.csv) · [I/O pins](io-pins.csv) · [Nets](connections.csv)

| Front | Back |
| :---: | :---: |
| ![Front component layout](../assets/front.webp) | ![Back component layout](../assets/back.webp) |

[Rotate the assembly and inspect the six copper layers](https://lookout.kyleroden.com/#platform)

Open `aio.kicad_pro` in KiCad 10. Keep the schematic sheets together. The design files embed the symbols and footprints used by this revision. The standalone library collections and optional socket and card 3D models are omitted. See the [KiCad library terms](https://www.kicad.org/libraries/license/).

## Frame fit

Import [board.step](board.step) in millimetres. This solid contains the **bare board only**. The [layout data](fit.json) gives the outline, hole centers, estimated component heights and pad positions. [Quad Lab](../web/README.md) models the board mounted front face down.

| Reference | Millimetres |
| --- | --- |
| Bare board | 58 × 57 × 0.8, six copper layers |
| Origin | Outline center in XY, back face at Z = 0 |
| Four mounting holes | Ø2.2 at X = ±13 and Y = +11.15 or −13.35 |
| Populated envelope | X from −29 to +29, Y from −28.5 to +34.65, Z from −2.42 to +7.2 |

The mounting pattern sits **1.1 mm off center**. Leave room at +Y for the antenna overhang and camera flex, +Z for the USB-C plug, +X for card removal and −Y for the switch. Check the propeller sweep against the card, wiring, fasteners and camera at both ends of its travel.

The [populated STEP and fit guide](https://lookout.kyleroden.com/lookout-frame-kit.zip) include the seated card and approximate package shapes. The [16 concept STLs](https://lookout.kyleroden.com/lookout-designs.zip) use the older **r0.2 E** mounting pattern. Adapt the mounts before trying them with r0.7.2.

## Accessories

The [harness CSV](harness.csv) lists the 31 contacts in pin order. J104 carries the camera flex separately. These are proposed connections. Verify voltage and current limits before applying power.

| Connection | Use | Schematic |
| --- | --- | --- |
| J4 and J7 | Tilt servo and angle feedback | [I/O](io.kicad_sch) |
| J5 | Shared ranging bus with three enable lines | [I/O](io.kicad_sch) |
| J6, J9 and J13 | Optical flow, GNSS and serial receiver | [I/O](io.kicad_sch) |
| J11 and J12 | Addressable lights and speaker | [I/O](io.kicad_sch) |
| J104 and J105 | Camera and microSD | [Camera](camera.kicad_sch) · [Storage](storage.kicad_sch) |

## Open checks

- **Accessory voltage.** The loaded-card calculation leaves about 11 mV above the 3.2 V target at J5 before harness loss. Measure at the sensor under simultaneous load.
- **Mechanical fit.** Confirm access to the card and clearance to the nearest propeller with the board installed.
- **Control and power.** Signal returns, motor control, charging and fault handling need hardware checks. The earlier r0.4 bench firmware uses a different pin map. There is no r0.7.2 image to flash.

[Back to Lookout](../README.md)
