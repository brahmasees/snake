import type { ModeToggles } from './core/modes';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const scoreEl = $('#score');
const bestEl = $('#best');
const overlay = $('#overlay');
const message = $('#message');
const board = $('.board');
const toggles = [...document.querySelectorAll<HTMLInputElement>('.modes input')];

export const canvas = $<HTMLCanvasElement>('#game');

export function readModes(): ModeToggles {
  const on = (name: string) => toggles.some((t) => t.name === name && t.checked);
  return { wrap: on('wrap'), multiFood: on('multiFood'), speed: on('speed') };
}

export const readAi = () => toggles.some((t) => t.name === 'ai' && t.checked);

export function onModesChange(fn: () => void) {
  for (const t of toggles)
    t.addEventListener('change', () => {
      t.blur(); // keep Space for the game, not the checkbox
      fn();
    });
}

export function setScore(score: number, best: number) {
  scoreEl.textContent = String(score);
  bestEl.textContent = `Best ${best}`;
}

export function showMessage(text: string | null) {
  overlay.hidden = text === null;
  if (text !== null) message.textContent = text;
}

export function setWrap(wrap: boolean) {
  board.classList.toggle('wrap', wrap);
}

export function shake() {
  board.classList.remove('shake');
  void board.offsetWidth; // restart the CSS animation
  board.classList.add('shake');
}

const bestKey = (m: ModeToggles) => `best:${m.wrap}:${m.multiFood}:${m.speed}`;
export const loadBest = (m: ModeToggles) => Number(localStorage.getItem(bestKey(m))) || 0;
export const saveBest = (m: ModeToggles, score: number) =>
  localStorage.setItem(bestKey(m), String(score));
