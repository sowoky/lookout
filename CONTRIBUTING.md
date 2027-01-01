# Working on Lookout

## Reproduce a model result

Use Node.js 24 or newer. From the project root, save the inputs and compare one change at a time.

```sh
node web/scripts/quad.ts export outdoor > outdoor.json
node web/scripts/quad.ts compare outdoor.json outdoor.json,frameG=28
```

For a model issue, attach the input JSON, expected result, observed result and units. Remove any personal details from the design name. The [model guide](web/README.md) describes the assumptions. The catalog paths for quotes and comparison rows are relative to [web/data](web/data/).

## Check a code change

```sh
npm --prefix web ci
npm --prefix web test
npm --prefix web run build
```

Add a regression test under [web/test](web/test/) for a corrected calculation. Cite the original source and operating conditions for new motor or propeller data.

## Review the hardware

Name the [board revision](hardware/README.md), connector or component reference and net. For fit issues, include the coordinate system, units and clearance. Label a calculation, a CAD check and a bench measurement separately. Keep build output, vendor downloads, credentials and fabrication archives out of a patch.
