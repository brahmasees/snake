# Snake

A smooth, modern take on the classic snake game, with combinable modes and two self-playing AIs: a search algorithm and a neural network trained with reinforcement learning. Built with TypeScript and HTML Canvas, packaged for macOS with Tauri.

![The greedy AI playing](media/demo.gif)

## Download

Grab the `.dmg` from the [latest release](https://github.com/brahmasees/snake-game/releases/latest) (macOS, Apple Silicon). The app is not signed, so on first launch right-click it and choose **Open**.

## How to play

Arrows or WASD to move, Esc to pause, M to mute. Pick **PLAY** to choose who plays (you, the greedy AI or the neural AI), or **MODES** to combine any of:

| Mode    | What changes                                                                        |
| ------- | ----------------------------------------------------------------------------------- |
| Wrap    | No walls: leave one edge, come back on the other                                    |
| Multi   | Five apples at once                                                                 |
| Speed   | Every apple makes the game faster                                                   |
| Walls   | Each apple leaves a wall behind (never one that splits the board)                   |
| Poison  | A hollow red apple next to the real one: -3 length and -3 points, deadly when short |
| Portals | A linked pair of cells that teleports the snake                                     |
| Dark    | Only the cells near the head are lit                                                |
| Size    | Small 11×9, medium 17×15 or large 25×21 board                                       |

Each combination keeps its own best score. The neural AI only appears in Classic and Speed on the medium board, because that is the only setup it was trained on.

## Run it

```sh
npm install
npm run dev
```

## The two AIs

**Greedy** (`src/agents/greedy.ts`) is a plain algorithm: breadth-first search to the nearest apple, accepted only if the snake can still reach its own tail afterwards. When no safe path exists it follows its tail the long way round until one opens. It plays every mode.

**Neural** (`src/agents/neural.ts`) is a small convolutional network trained by trial and error with PPO, the standard reinforcement learning algorithm. It gets +1 per apple, -1 for dying or wandering too long, and a tiny nudge towards the apple. Two common tricks make it learn much faster:

- **Egocentric view**: the network sees the board centred on the head and rotated so the snake always faces up, so one lesson ("wall ahead") applies everywhere.
- **Action masking**: moves that die immediately are removed before it chooses, so it spends its training on strategy instead of rediscovering walls.

Training runs in Python (`agent/`) against a port of the game engine that is tested to match the TypeScript one move for move. The model is exported to ONNX and runs in the app with onnxruntime-web.

### Results

100 seeded games each on the 17×15 board (252 apples fills it):

| Agent                                               | Classic mean | Classic median | Best          | Wrap mean | Multi mean |
| --------------------------------------------------- | ------------ | -------------- | ------------- | --------- | ---------- |
| Greedy                                              | 245.6        | 250            | 252 (16 wins) | 244.5     | 230.6      |
| Neural (shipped, 4.5M steps)                        | 82.9         | 85             | 136           | 53.1      | 34.1       |
| Neural, first attempt (no view rotation or masking) | 15           |                |               |           |            |

The network levelled off after about 4.5 million training steps (about 2.5 hours on a laptop CPU); training to 10 million gave no further gain. A hand-written search beating a learned policy is normal for Snake: the rules are fully known, so search plays almost perfectly, while the network has to discover everything from rewards.

## Benchmark the AI

Plays the greedy agent and any ONNX models on the same seeded games in every mode, and prints a comparison table.

```sh
npm run bench
GAMES=20 MODELS=a.onnx,b.onnx npm run bench
```

## Train your own model

Needs Python 3.12.

```sh
cd agent
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python train.py --steps 5000000
.venv/bin/python export_onnx.py models/ppo_snake.zip --out ../public/models/snake.onnx
.venv/bin/pytest
```

Checkpoints are saved every 500k steps in `agent/models/`; benchmark a few and keep the best.

## How the code is laid out

```
src/core/      game rules: pure functions, seeded RNG, no screen or input
src/render/    draws a frame, interpolating between ticks so the snake glides
src/agents/    greedy search and the neural network wrapper
src/input/     keyboard queue (two quick turns in one tick both count)
src/ui.ts      HTML menus, focus navigation, best scores
src/main.ts    wires the loop, game, renderer, input and agents together
agent/         Python environment, training and ONNX export
benchmark/     agent comparison across modes
tests/         unit tests and TS/Python parity fixtures
```

The game core never touches the screen, keyboard or AI; everything else reads its state and calls `step(state, direction)`.

```sh
npm test          # TypeScript tests
npm run lint
npm run typecheck
```

## Build the macOS app

Requires [Rust](https://rustup.rs).

```sh
npm run tauri build
```

The `.dmg` lands in `src-tauri/target/release/bundle/dmg/`. The app is not signed, so on first launch right-click it and choose **Open**. If the build stalls while styling the DMG window, run `CI=true npm run tauri build` to skip that step.

## License

MIT. Font credits in [CREDITS.md](CREDITS.md).
