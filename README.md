# MSSF Lookout

**A flight board for the drone you want to build.**

[Interactive tour](https://lookout.kyleroden.com/) · [Open Quad Lab](https://lookout.kyleroden.com/quad-lab/?study=indoor) · [Hardware](hardware/README.md) · [Frame fit](hardware/README.md#frame-fit) · [Contribute](CONTRIBUTING.md)

![Lookout camera quad above a wooded ridge at daybreak](assets/ridge.webp)

*AI concept based on an earlier frame study. The current board is still in development.*

Lookout is a repairable camera quad designed around one 2S flight board. The idea is to keep the frame and motors, fit guards for indoor use, then change the props and battery for a longer trip outside.

> [!IMPORTANT]
> **Design preview.** Hold fabrication. The board has no flight-ready firmware. Charging, powered flight and installed clearances still need bench tests. Quad Lab reports estimates.

## Inside the board

<a href="hardware/README.md"><img align="right" width="32%" src="assets/front.webp" alt="Lookout r0.7.2 component layout"></a>

Four processors share a **58 × 57 mm** board. The design assigns one to flight control, two to the four motors and an ESP32-S3 to the camera, radio and storage.

The camera mount is designed to tilt from level to straight down. Fixed range sensors can keep looking ahead while the camera points at the floor. The [accessory map](hardware/README.md#accessories) shows which connections those parts need.

Start with the [KiCad project](hardware/aio.kicad_pro), [schematic](hardware/aio.kicad_sch) or [bill of materials](hardware/bom.csv). For a new frame, import the [board outline and holes](hardware/board.step).

<br clear="right">

## Run Quad Lab locally

Compare two layouts with **Node.js 24+** from the repository root. The command line runs without installing packages.

```sh
node web/scripts/quad.ts compare indoor outdoor
```

To see the propeller sweeps and edit the layout in 3D, start the browser app.

```sh
npm --prefix web ci
npm --prefix web run dev
```

Open [localhost:5197](http://localhost:5197/), pin a design with **Compare**, then change the prop diameter. Check **Gaps** for clearance and **Flight** for the effect on thrust and time to reserve.

[Model and data sources](web/README.md) · [Propeller sizing](web/SIZING.md) · [Limits under review](hardware/README.md#open-checks)
