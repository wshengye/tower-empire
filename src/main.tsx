import { render } from 'preact';
import { game } from './game';
import { App } from './ui/App';
import './ui/styles.css';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
if (import.meta.env.DEV) (window as unknown as { game: typeof game }).game = game;
game.start(canvas).then(() => {
  render(<App />, document.getElementById('app')!);
  document.getElementById('boot')?.remove();
}).catch((e) => {
  console.error(e);
  const boot = document.getElementById('boot');
  if (boot) boot.innerHTML = `Tower Empire<small>Couldn't start: ${String(e?.message ?? e)}</small>`;
});
