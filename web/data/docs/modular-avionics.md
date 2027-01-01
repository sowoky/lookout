## Cost of the base

| Candidate | Five | Ten | What the price covers |
|---|---:|---:|---|
| 2S AIO r0.1 | $62.12 | $41.49 | Quoted six layers, 0.8 mm, estimated 10.14 g assembled |
| Flight r0.5 OSP estimate + four-layer Big Go quote | $59.50 | $41.49 | Two boards before the separate regulated 5 V source, interconnect and mounts. With lead-free HASL on Flight the estimates are $60.52 and $42.02 |
| AIO plus servo and flow power, three empty range sockets and amp IC | $67.00 | $45.43 | Partial estimate. Add ($12.08 + $5.98)/5 + $1.2679 or ($17.92 + $10.41)/10 + $1.1045 to unrounded r0.1 unit cost. Excludes new rails, protection, buffer, amp support and assembly, other connector changes, RGB shift, USB and recovery changes. Requote together |

## Which options earn their weight?

| Option | Price and mass reference | Choice |
|---|---|---|
| Fixed or tilting camera | OV2640 $2.98 normal or $6.69 wide in the ten-unit parts comparison. FEETECH FS0307 $6.80 each at ten, 4.4 g servo. DM-S0020 $3.35 each at ten, claimed 2.1 g | Fixed indexed mount for the lightest camera. Test the smaller servo under load for the moving missions. One cradle switch verifies down, two can verify endpoints. Use the optional AS5600 at the pivot for continuous measurement. Commanded angle cannot detect a slipped linkage. Check compass error through travel |
| Down, up and front | L0X $1.39 per five-pack unit, L1X $4.17 per pair unit before freight | One module per socket. Select a grid in place of the front spot and BTF01 in place of the down spot. All three are optional |
| Forward 8×8 | WCMCU VL53L5CX $11.58, $8.82 each at 3+. [Pololu 3417](https://www.pololu.com/product/3417) $24.95, 0.5 g without headers, 12.7 × 17.8 mm. Indoor Sight 12 × 13.55 mm, modeled $106.18/5 or $136.55/10 | Sample the WCMCU first. Verify silicon, fit, supply, LPn and bus loading. Sight buys known mounting geometry and a matching connector |
| Indoor flow and height | [BETAFPV BTF01 standard](https://betafpv.com/products/btf01-optical-flow-range-sensor) $11.99, 1.30 g, 21.6 × 16 mm | First choice. Fixed downward during camera travel and stills. 5 V power, 3.3 V serial, 50 Hz. Flow needs over 80 mm and over 60 lux per vendor. Verify range through touchdown before relying on it |
| Lighter indoor combination | [MicoAir MTF-02](https://micoair.com/en/docs/sensors/sensors/mtf-02-02p-sensors) [listed at $19](https://robofusion.net/products/micoair-optical-flow-lidar-sensor-mtf-02-compatible-with-ardupilot-px4-inav), 1.0 g, 25 × 10 × 4.5 mm | $7.01 more for 0.30 g less. Longer, narrower. Rated 2.5 m at 90% reflectivity and 600 lux, 100 mA average at 5 V. Compare on actual floors |
| Flow only | [Holybro 19005](https://holybro.com/products/pmw3901-optical-flow-sensor) $20.59, 0.6 g, 14 × 11 × 5 mm | Saves 0.70 g over BTF01 before wiring and mounts. Check UART compatibility and the separate down ranger’s height envelope |
| Outdoor GNSS and compass | [Flywoo GM10 Nano V3 with compass](https://flywoo.net/products/goku-gm10-nano-v3-gps-w-compass) $18.89 sale, $20.99 list, 2.6 g, 12 × 17 × 5 mm. Outdoor Sight about $12.17 each at ten including patch | Use the Flywoo on AIO J9. Verify its dedicated 3.6 V supply, adapter order, logic levels, effective bus pulls and compass error under load |
