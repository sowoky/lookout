# Quad Lab catalog

Search from the repository root with `node web/scripts/quad.ts parts 1503`. Each result names a source. Look here for the catalog records and in [the solver](../src/) for model parameters.

| Question | Sources |
| --- | --- |
| What does the listing specify? | [Motors and packs](outdoor/propulsion/parts.json) · [Avionics](outdoor/avionics/parts.json) |
| What did a set of four motors cost? | [Quantity quotes](outdoor/model/inputs.json) · [Price tables](outdoor/propulsion/evidence/README.md) |
| What dimensions does the model use? | [Fit references](airframe/fusion/parts/catalog.json) · [Drive inputs](../src/drive-data.ts) |
| Which sensors were considered? | [Camera](docs/vision-camera.md) · [Tilt](docs/vision-pitch.md) · [Optical flow](docs/vision-flow.md) · [Ranging](docs/range-sensors.md) |

Prices are historical USD quotes. A missing value means the listing did not establish that figure. Model assumptions can differ from supplier measurements. The tables include earlier board and airframe studies, so use the [current board files](../../hardware/README.md) for connector assignments.
