# Snake

A smooth, modern take on the classic snake game, with multiple modes and a self-playing AI. Built with TypeScript and HTML Canvas, packaged for macOS with Tauri.

## Development

```sh
npm install
npm run dev
```

## Benchmark the AI

Plays the greedy agent and any ONNX models on the same seeded games in every mode, and prints a comparison table.

```sh
npm run bench
GAMES=20 MODELS=a.onnx,b.onnx npm run bench
```

## Build the macOS app

Requires [Rust](https://rustup.rs).

```sh
npm run tauri build
```

The `.dmg` lands in `src-tauri/target/release/bundle/dmg/`. The app is not signed, so on first launch right-click it and choose **Open**. If the build stalls while styling the DMG window, run `CI=true npm run tauri build` to skip that step.

## License

MIT
