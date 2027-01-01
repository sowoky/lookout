## Comparison with two removable L0X sensors

| Implementation | Five aircraft | Ten aircraft | Per aircraft at 5 / 10 |
|---|---:|---:|---:|
| Purchased GY modules, two SH sockets, grouped Choice leads | $21.57 | $41.60 | **$4.31 / $4.16** |
| Purchased GY modules, JST SH both positions, leads shipped separately | $25.40 | $46.15 | $5.08 / $4.61 |
| Bare L0X both faces replacing sockets, no outline change | $24.17 | $63.18 | $4.83 / $6.32 |
| Same single-face custom board twice, flipped for up | $98.14 | $136.13 | $19.63 / $13.61 |
| One custom board with two faces, separate shutdown lines | $131.42 | $161.82 | $26.28 / $16.18 |

## If a better distance sensor becomes necessary

| Bare part | JLC stock and USD at 1 / 10 / 30 | Range and integration |
| --- | --- | --- |
| [ST VL53L0CXV0DH/1 C91199](https://jlcpcb.com/partdetail/STMicroelectronics-VL53L0CXV0DH1/C91199) | 19,888 stock, $2.5456 / $2.2123 / $1.977 at 1/10/30 | 4.4 × 2.4 × 1 mm. 2.6–3.5 V at the die. Standard assembly with X-ray. |
| **ST VL53L4CDV0DH/1**, C3178291 | 9,091 stock. $2.6976 / $2.3544 / $1.9427 at 1 / 10 / 30. Extended, Standard only. [JLC](https://jlcpcb.com/partdetail/STMicroelectronics-VL53L4CDV0DH1/C3178291) | Same 4.4 × 2.4 × 1.0 mm pinout, 2.6–3.5 V. 1 mm laboratory linearity floor, 1.2 m published full-field headline, 18° FoV, up to 100 Hz, ST ULD. 22 mA typical, 24 mA maximum average with default driver settings, 40 mA peak. Close-range returns depend on covers, crosstalk and geometry. Tight beam can skip an obstruction or fall outside a landing pad at pitch. [Datasheet pp. 5, 17–20](https://www.st.com/resource/en/datasheet/vl53l4cd.pdf), [ST ULD](https://www.st.com/resource/en/user_manual/um2931-a-guide-to-using-the-vl53l4cd-ultra-lite-driver-uld-stmicroelectronics.pdf). |
| **ams OSRAM TMF8806-1AM**, C42429585 | 1,155 stock. $3.1779 / $2.7106 / $2.4182 at 1 / 10 / 30. Extended, Standard only, X-ray required. [JLC](https://jlcpcb.com/partdetail/AMS-TMF88061AM/C42429585) | 3.6 × 2.2 × 1 mm. 2.7–3.5 V. Different driver and pad layout. Evaluate the TMF8806 if longer range drives selection. |
| **ST VL53L1CXV0FY/1**, C190004 | 12,881 stock. $4.8445 / $4.2644 / $3.9687 at 1 / 10 / 30. Extended, Standard only. [JLC](https://jlcpcb.com/partdetail/STMicroelectronics-VL53L1CXV0FY1/C190004) | 4.9 × 2.5 × 1.56 mm, 2.6–3.5 V, same pad functions with a larger optical envelope. 40 mm guaranteed minimum, 27° full FoV with ROI, up to 50 Hz. Four meters requires favorable long-range conditions and 140 ms. ST strong-ambient table gives 1.35 m short mode and 0.73 m long mode in its test. Use ST ULD or full API. Pick it where ROI or a verified range advantage pays for it. [Datasheet pp. 9, 21](https://www.st.com/resource/en/datasheet/vl53l1x.pdf), [ST ULD](https://www.st.com/resource/en/user_manual/dm00562924-a-guide-tousing-the-vl53l1x-ultra-lite-driver-stmicroelectronics.pdf). |
| VI5300 / 01 / 02 | No buyable bare part found | [VI5300 catalog placeholder](https://jlcpcb.com/partdetail/JLCPCBAssembly-VI5300/C9900024843) does not establish assembly supply. |

## Physical fit on r0.1

| Function and face | Current pad center and package screen | Placement risk |
| --- | --- | --- |
| Down · B.Cu | J5 at (−30.50, −1.54). Orient the 6 mm length fore–aft. The 4 mm across-board width leaves 0.50 mm to the board edge. Rotating the 6 mm length across-board would overhang by 0.50 mm. | J10/J11 underside accessory connectors are 7.66/9.31 mm away by centers. Dress wires away from the aperture. Check battery rails, strap ends, landing/skid tips and guards at their real depths. Nose-center is already occupied by J8 and the camera sweep above it, and the rear has J20/D20 and reservoir wiring. Keep the aperture above landing contact height while leaving a clear path beyond the skid plane. |
| Up · F.Cu | J105 at (+28.93, +7.12). A 6 mm across-board × 4 mm fore–aft rectangle leaves 1.07 mm to the nearest edge with the nominal scallop. A fore–aft rotation gives 0.87 mm corner margin and puts both optical apertures at similar lateral offsets. Check it where the pack or guard clips only the inboard aperture. | Switcher C63 is 4.72 mm from the center, J106 debug 7.42 mm, L3 10.47 mm. Reserve local return and bypass and preserve plug/probe access. Check top guard or canopy, any top battery, battery bridge/GNSS mount, props at actual height, and hanging wires. Keep clear of S3 rear antenna exclusion. |
