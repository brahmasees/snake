import { playMove, playPress } from './audio';
import type { ModeToggles, Size } from './core/modes';
import type { Screen } from './screens';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const buttons = [...document.querySelectorAll<HTMLButtonElement>('button')];
const result = $('#result');
const record = $('#record');
const neuralButton = $<HTMLButtonElement>('[data-player="neural"]');
const sizeButton = $('[data-action="sizes"]');

export const canvas = $<HTMLCanvasElement>('#game');

export type Player = 'you' | 'greedy' | 'neural';

export function readModes(): ModeToggles {
  const on = (mode: string) =>
    buttons.some((b) => b.dataset.mode === mode && b.classList.contains('on'));
  return {
    wrap: on('wrap'),
    multiFood: on('multiFood'),
    speed: on('speed'),
    walls: on('walls'),
    poison: on('poison'),
    portals: on('portals'),
    dark: on('dark'),
    size: buttons.find((b) => b.dataset.size && b.classList.contains('on'))!.dataset.size as Size,
  };
}

// a button is on screen when every group around it lists the screen in its data-for
function shown(b: HTMLElement, screen: string) {
  for (let g = b.closest<HTMLElement>('[data-for]'); g; g = g.parentElement!.closest('[data-for]'))
    if (!g.dataset.for!.split(' ').includes(screen)) return false;
  return true;
}

const current = () => buttons.filter((b) => !b.hidden && shown(b, document.body.dataset.screen!));

export function setScreen(screen: Screen) {
  const from = document.body.dataset.screen;
  document.body.dataset.screen = screen;
  // in play nothing keeps focus, so Space or Enter cannot press a hidden button
  if (screen === 'play') (document.activeElement as HTMLElement | null)?.blur();
  else if (screen === 'sizes')
    current()
      .find((b) => b.classList.contains('on'))!
      .focus();
  else if (from === 'sizes') sizeButton.focus();
  else current()[0]?.focus();
}

// focus is the only highlight; arrows step through the screen's buttons and wrap around
export function moveFocus(step: number) {
  const list = current();
  const i = list.indexOf(document.activeElement as HTMLButtonElement);
  list[(i + step + list.length) % list.length].focus();
  playMove();
}

export function onButton(fn: (b: HTMLButtonElement) => void) {
  for (const b of buttons) {
    // hovering moves the one highlight, so mouse and keyboard share it
    b.addEventListener('pointermove', () => {
      if (document.activeElement === b) return;
      b.focus();
      playMove();
    });
    b.addEventListener('pointerdown', playPress);
    b.addEventListener('click', (e) => {
      if (e.detail === 0) playPress(); // a keyboard press has no pointerdown
      if (b.dataset.mode) b.classList.toggle('on');
      if (b.dataset.size) {
        for (const o of buttons) if (o.dataset.size) o.classList.toggle('on', o === b);
        sizeButton.textContent = `SIZE: ${b.dataset.size}`;
      }
      if (b.dataset.mode || b.dataset.size) {
        // the neural agent only ever trained on Classic, so it sits out every mode but Speed
        const m = readModes();
        neuralButton.hidden =
          m.size !== 'M' || Object.entries(m).some(([mode, on]) => on === true && mode !== 'speed');
      }
      fn(b);
    });
  }
}

export function showResult(title: string, newBest: boolean) {
  result.textContent = title;
  record.style.visibility = newBest ? 'visible' : 'hidden';
}

export function shake() {
  canvas.classList.remove('shake');
  void canvas.offsetWidth; // restart the CSS animation
  canvas.classList.add('shake');
}

// newer modes are appended only when on, so best scores saved before they existed still load
const NEWER = ['walls', 'poison', 'portals', 'dark'] as const;
const bestKey = (m: ModeToggles) =>
  `best:${m.wrap}:${m.multiFood}:${m.speed}` +
  NEWER.map((k) => (m[k] ? `:${k}` : '')).join('') +
  (m.size && m.size !== 'M' ? `:${m.size}` : '');
export const loadBest = (m: ModeToggles) => Number(localStorage.getItem(bestKey(m))) || 0;
export const saveBest = (m: ModeToggles, score: number) =>
  localStorage.setItem(bestKey(m), String(score));
