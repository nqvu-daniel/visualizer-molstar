# AlloViz

A React and Mol* viewer for exploring protein structures and inspecting predicted pockets. A Flask gateway connects the interface to a remote PASSer service or a local FPocket adapter. The DeepAllo adapter is a stub.

## Build the frontend

Install Node.js and npm, then start from the repository root.

```bash
cd frontend
npm ci --ignore-scripts
npm run build
```

This produced a frontend bundle at `frontend/build/`. Rendering structures and running predictors also require the gateway and the relevant data or services. External prediction and the full app were not tested for this README.

## Repository map

- [`frontend/`](frontend) contains the React interface and Mol* viewer.
- [`api/`](api) contains the Flask gateway, predictor adapters, and response types.
- [Data formats](DATA_FORMATS.md) documents what the UI and gateway exchange.

The framework uses upstream work from [Mol*](https://molstar.org/), [PASSer](https://doi.org/10.1093/nar/gkad303), and [FPocket](https://doi.org/10.1186/1471-2105-10-168).
