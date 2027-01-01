# Quad Lab

With Node.js 24 or newer, run `npm ci` and `npm run dev` from `web/`, then open [the local designer](http://localhost:5197/). Save and Compare use browser storage. The design menu imports and exports JSON. Files contain inputs and a name. Results recalculate when opened.

## Command line

The [CLI](scripts/quad.ts) runs the same solver from the repository root without a server or npm install.

```sh
node web/scripts/quad.ts parts 1503
node web/scripts/quad.ts compare indoor outdoor
node web/scripts/quad.ts compare outdoor outdoor,frameG=28 --json
node web/scripts/quad.ts export indoor > indoor.json
```

Import `indoor.json` in the designer to change one input at a time. Use `node web/scripts/quad.ts list` for case names, propellers and editable fields. The catalog includes historical quotes and earlier prototypes. Check the source row, quantity and shipping before using a price.

## Try a decision

Choose hardware, mass and layout on the left. The center shows the quad. Read flight capabilities, clearances and engineering calculations on the right. On a phone, switch between **Design** and **Results**. The **Model settings** button in the top bar holds assumptions about energy, voltage, installation losses, controller tilt and body drag. Set the pack limit under **Drive → Pack details** and the per-ESC input limit under **PCB & mass**.

**AIO r0.7.2** is the only stock board. **Bottom** shows its front face. Hide the battery in **Layers** to see the other face from **Top**. The [assembly](../hardware/README.md#frame-fit) spans 9.62 mm vertically. Older stock designs reopen on r0.7.2. Saved custom rectangles stay editable.

Starting layouts center the battery and balance the front and rear horizontal gaps from the prop disks to the PCB outline. On the 55.9 mm quad, this puts the PCB center 1.1 mm aft of the motor pattern and gives 3.41 mm to each prop. Adjust either offset under **Layout**. **Center on props** restores both offsets after a manual edit. Payload balance is a separate check.

**Fit 45 mm props** aligns the four scallops at 74.3 × 76.8 mm motor spacing. The horizontal gap to the PCB edge is 3.51 mm before movement. The seated microSD overlaps one prop disk by 2.1 mm in top view at this spacing. Check vertical separation.

1. **Build guide** opens each step of a first design. Hover over a part to identify it or select it to find its inputs. Tap a question mark for input help on a phone.
2. **Flight** shows overall size, flight time, hover efficiency, wind tolerance, payload limit, climb, cruise and handling. Open **Wind tolerance** for the direction, tilt, drag and power limit. Turn space is the diameter the quad sweeps when turning in place.
3. Pin a design with **Compare**, then change prop pitch or blade count under **Drive**. **Flight** compares time, thrust to weight, torque and cruise. Hover or tap a row for prop mass, RPM, power and the lift constraint. Orange markers show the pinned values. Use **Undo** to restore an input.
4. Open a reading for its explanation. A prop edit plots the full pitch range or discrete blade counts, including flat responses. Other edits plot the last relevant input or a suggested design variable. Hover, tap or use the arrow keys to inspect the curve.
5. Open **Gaps** or **Clearances**. The top view shows the horizontal gap. The edge diagram magnifies the two axes separately. A negative value means overlap on that axis. If both axes overlap or touch, flight estimates stop. Set **Extra movement** under **Layout** to allow for mounting error, vibration and flex beyond the blade half-depth.
6. **Engineering** holds power, current, thrust, mass, energy, rotor RPM and hover torque. Expand **Takeoff mass** for a breakdown and the effect of adding 1 g to the board. Compare props and batteries here. Hover over a battery row to see the closest pair.

## Current draw

Select **Max draw** in **Flight** to open **Engineering**. The [2S sweep](src/profile.ts) runs 21 checks from 8.4 to 6.4 V. The table compares hover, planned flight, twice-weight recovery and all motors at 90% duty. Expand **Flight assumptions & all voltages** for the intermediate points. The tick on each current bar marks the selected limit. The colored segment past it shows the excess.

The [discharge estimate](src/discharge.ts) assumes loaded voltage falls linearly with delivered Wh from **Start voltage** to 6.4 V. It holds hover watts plus the selected extra drive power and electronics constant. Time ends at reserve or the first pack, ESC or hover duty limit. Mean amps integrate watts divided by voltage through that interval. The 8.4 V default assumes no initial sag. Replace it with loaded voltage and enter matched energy delivery for the pack. This approximation cannot predict load-dependent sag or cell imbalance.

**Detail voltage** controls the single-point lift, speed and current readings. Saved designs retain their voltage. The full-range check remains independent of both settings. The 6″ P30B case uses the O6 geometry and 234.04 g mass target, with the residual mass assigned to the frame. Quad Lab uses the selected electronics watts and a single winding fit. The AIO sizing study separately checks simultaneous accessory load and winding variation. **Spin-up load** multiplies the most loaded prop’s hover speed in rad/s by its inertia. Matching Slow Flyer props use APC geometry, scaled in proportion to a manual mass edit. Other props use mR²/3. Motor inertia, drag and startup control require separate checks.

[Compare 6–10″ props](http://localhost:5197/?sizes) under **Drive → Propellers**. On the 1503 and P30B at 6.4 V, changing **Hover to 2× lift** from steady to 500 ms raises the 7″ estimate from 14.85 to 17.04 A. [Sizing inputs and sources](SIZING.md) cover the frame, motor options and limits.

- **Max pack draw** estimates all four motors at 90% duty in still air before either current limit. Quad Lab adds the electronics once and divides total input watts by loaded pack voltage. **Max per ESC** checks one motor’s input watts against the ESC budget at 0.1 V below pack voltage. Motor phase current, short spikes, heating and battery sag need separate measurements. A bench or tip speed boundary before 90% duty leaves the maximum unknown.
- **Thrust to weight** shows pack current at the highest balanced lift within both budgets. An offset load can require different thrust at each motor. **Hover current** covers only the lift needed to hold position. The limits constrain the estimates. The hardware may draw more.
- [BETAFPV’s Aquila20 test](https://cdn.shopify.com/s/files/1/1778/6615/files/1103_Brushless_Motors_load_performance.jpg?v=1775702611) reports 41,219 rpm and 142 gf with a Gemfan 2218-3 at 7.82 V and 9.90 A. Assuming full duty at that command gives an effective resistance of (7.82 − 41,219 / 10,500) / 9.90 ≈ 0.393 Ω including the motor path. The chart reports throttle commands. Their mapping to duty is unknown. The [speed check](test/drive.test.ts) compares the other eight measured speeds. The lower-voltage current estimates remain unverified.

## Comparing propellers

Pitch is the theoretical distance a prop would travel in one turn without slip. A twisted blade has different angles along its length. **Switch units** lets you edit inches per turn or the equivalent helix angle at 75% radius, calculated as `atan(pitch / (0.75 × π × diameter))` with both lengths in the same units. The model holds pitch fixed when diameter changes. Check the mass and blade half-depth when you choose a real prop.

Blade count normally changes mass. The [Gemfan catalog](https://img03.71360.com/w3/5p3560/20260127/097b4bf7a8ba43fd43c924a0ed7ce5e1.pdf?dl=1) lists 0.33 and 0.43 g for 45 mm two- and three-blade props. Assuming the same hub gives 0.13 g of hub and 0.10 g per blade. Quad Lab uses that ratio with your prop's mass. Use the lock beside **Mass per prop** to compare at fixed weight. A mass outside the range that supports all four counts also stays fixed. The catalog specifies 1.6″ pitch for the 3018-2.

The [prop model](src/prop.ts) scales thrust and shaft power separately. For a given diameter and lift, RPM varies as `1/√CT`, torque as `CP/CT` and shaft power as `CP/CT^1.5`. Lower RPM can coincide with higher torque. The electrical calculation includes motor losses and all four corner loads. The flight-time detail varies the source blade shapes to show sensitivity. Real propellers can differ by more than this spread.

- [UIUC Propeller Database, Volume 2](https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html) supplies matched 5″ static runs at 5,500 RPM. Pitch changes use DA4002 and DA4052 from 0.316 to 0.984 pitch/diameter. Blade count uses DA4022 and DA4052 with two through four blades at 5×3.75. The model combines relative changes with a geometric mean and assumes independent pitch and blade-count effects.
- Below 0.316, thrust coefficient falls with pitch and retains the lowest tested profile loss. Above 0.984, [APC simulations](https://www.apcprop.com/technical-information/performance-data/) supply relative changes through 2.2 using the 5″ Speed 400 Electric series at 6,000 RPM. Further edits still give fit checks. A fifth blade extrapolates the three-to-four thrust change and increases profile loss in proportion to blade count.
- [Two independent checks](test/flight.test.ts) interpolate measured shaft power at equal thrust. For GWS [3×2](https://m-selig.ae.illinois.edu/props/volume-2/data/gwsdd_3x2_static_0392rd.txt) to [3×3](https://m-selig.ae.illinois.edu/props/volume-2/data/gwsdd_3x3_static_0401rd.txt) at about 15.9 gf, the measured increase was 19% and the estimate was 30%. For [4×2.5](https://m-selig.ae.illinois.edu/props/volume-2/data/gwsdd_4x2.5_static_0374rd.txt) to [4×4](https://m-selig.ae.illinois.edu/props/volume-2/data/gwsdd_4x4_static_0437rd.txt) at about 46.8 gf, the measured increase was 49% and the estimate was 33%. These comparisons concern shaft power only.
- Run `python3 scripts/generate-prop-data.py` from `web/` to rebuild the [source coefficients](src/prop-data.ts). The generator prints input hashes. Use `--from-dir PATH` to read local UIUC filenames and the APC files without their `PER3_` prefix.

## Scope and evidence

- [Board geometry](../hardware/fit.json) supplies the component positions and mass estimates.
- The 11.58 g estimate combines 5.1833 g of laminate and copper, 6.1433 g budgeted for [361 parts](../hardware/bom.csv) and 0.25 g for mask, finish and solder. Count the removable card, wires and fasteners separately.
- Face-down installation mirrors X. KiCad places 209 parts above and 152 below the laminate. Package shapes and heights are approximate. [Fit](src/fit.ts) uses the solid board outline at the chosen populated height, cylindrical motors, annular guards, swept prop cylinders and a rectangular pack. Check overhanging parts, wires, mounts, payload shape, loaded flex and the frame separately.
- The origin is the motor pattern center, with X right, Y aft and Z up, in mm. Spacing measures outer motor centers. Forward offsets are negative. The frame and wiring mass sit at the origin. The payload is a point mass. Each alternating spin group provides half the static lift. This assumes matched rotors with equal torque per unit thrust.
- [Component data](src/drive-data.ts) includes links to the motor, pack and power sources. Three matched motor and prop combinations use interpolated static input-power curves. [Drive calculations](src/drive.ts) use an equivalent motor and propeller coefficients for other combinations, following the [MIT motor model](https://web.mit.edu/drela/Public/web/qprop/motorprop.pdf). The geometry scaling, winding resistance, bus loss, duty and tip speed limits are estimates. A missing result means a constraint failed or the estimate is unsupported.
- [Performance](src/model.ts) uses simultaneous motor loads and a pack current budget. Usable energy is the catalog energy fraction times 7.4 V times rated Ah, less reserve. For Li-ion the energy fraction incorporates the nominal pack voltage and estimated energy to cutoff. A power limit can reduce the energy used before landing.
- [Rotor forces](src/rotor.ts) use [Gill and D’Andrea, sections 2 and 4](https://www.mdpi.com/2504-446X/3/4/77), with reference chord near 93% radius, symmetric sections and a 20% root cutout. The [Cox and Dantsker tests, Table 2](https://aerosyslab.com/papers/conferences/cox-dantsker-2026-performance-testing-of-small-multi-rotor-uav-propellers.pdf#page=7) anchor the Gemfan 3018 and 4024 shaft estimates. The prop shape, chord and moving-air forces are approximations.
- [Speed limits](src/airspeed.ts) solve force balance at 1.225 kg/m³. Each drive supplies its share of lift while meeting voltage, current and tip-speed limits. The solver holds the static load split, calculates rotor drag in the disk plane and includes [body drag](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) at the actual tilt. It uses projected areas of the PCB, pack, motors and guard rings with [assumed Cd 1.3](https://ecalc.ch/calcinclude/help/xcoptercalchelp.htm). It omits shielding, frame, wiring and payload shape. **Body drag area** overrides horizontal body CdA alone. Zero calculates it from geometry.
- Cruise is the forward speed limit at constant height. Wind tolerance is the lowest station-holding speed limit for the nose, side and largest body projection found in 5° steps. Climb must overcome weight and vertical drag. A model boundary means the physical limit is unknown. Roll and pitch are initial angular accelerations for a limited thrust step. Gust response, heating, sustained power and structural stress need physical tests. No flight performance is measured here.
- [Result explanations](src/metrics.ts) use local sensitivity calculations. The payload limit checks hover at the installed offset with fixed electronics draw and no maneuvering reserve. Older designs drop the obsolete wind target. The four legacy drag defaults (25, 32, 48 and 60 cm²) switch to geometry. Other saved drag areas remain overrides.
- [Clearance checks](src/clearance.ts) distinguish the selected part pair from the minimum across the quad. The diameter marker uses the first contact with a prop, battery, board or guard as all prop diameters grow. Rings grow with their props. Extra movement reduces available room for each blade pair. It flags a possible collision while keeping the fixed geometry and still-air estimates visible.
- Airflow losses are uncalibrated. [Side-by-side rotor tests](https://www.mdpi.com/2504-446X/2/4/43) found that spacing affected efficiency differently across operating conditions. [Obstruction tests](https://rpg.ifi.uzh.ch/docs/ICRA21_fabris.pdf#page=2) used specific shapes below the rotor. The largest fraction of a disk covered by the board or battery measures projected area. The model assigns no thrust or time deduction from this fraction or a positive gap. **Airflow & flight time** reports the time cost of **Extra drive power** from **Model settings**.

Run `npm test` for model regressions and `npm run build` for type checking and production output.
