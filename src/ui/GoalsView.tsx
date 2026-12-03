/**
 * The "Getting started" goal card: the goals so far, the next one with a hint and a "Show me"
 * button, and a way to skip. It folds down to a chip, and steps aside while you inspect something.
 */
import { useState } from 'preact/hooks';
import { TUTORIAL, type Goal } from '../data/tutorial';
import * as tutorial from '../sim/tutorial';
import { game } from '../game';
import { isMobile, useGame } from './hooks';

const FOLD_KEY = 'tower-empire:goalsFolded';

/** Do what a goal's "Show me" button says. */
function show(goal: Goal) {
  const s = goal.show;
  if ('room' in s) game.setTool({ kind: 'room', room: s.room });
  else if ('transport' in s) game.setTool({ kind: 'transport', transport: s.transport });
  else if ('play' in s) game.setSpeed(game.speed > 0 ? game.speed : 1);
  else game.openPanel(s.panel);
}

export function GoalCard({ panelOpen }: { panelOpen: boolean }) {
  const g = useGame(['tick', 'ui', 'select', 'world', 'notice', 'tool']);
  const w = g.world;
  const [folded, setFolded] = useState(localStorage.getItem(FOLD_KEY) === '1');
  const [asking, setAsking] = useState(false);
  const mobile = isMobile();
  if (!tutorial.active(w) || !localStorage.getItem('tower-empire:welcomed')) return null;
  // step aside for the inspector, a followed person, a decision, and (on phones) open panels and emergencies
  if (g.selection || g.following !== null || (w.incidents.pending && !g.peekEvent)) return null;
  const building = g.tool.kind !== 'inspect';
  if (mobile && (panelOpen || building || w.incidents.crises.some((c) => c.choice !== undefined))) return null;

  const fold = (on: boolean) => { setFolded(on); localStorage.setItem(FOLD_KEY, on ? '1' : '0'); };
  const cur = tutorial.current(w);
  const n = tutorial.doneCount(w);
  const total = TUTORIAL.GOALS.length;
  const finish = () => { tutorial.close(w); game.goalsDone(); };

  // folded by the player, or shrunk to the chip while they place something on the tower
  if (folded || building) {
    return (
      <button class={`goals-chip${building ? ' lifted' : ''}`} onClick={() => { if (building) game.setTool({ kind: 'inspect' }); fold(false); }} aria-label="Show the getting-started goals">
        <span class="goals-count">{n}/{total}</span>
        <span>{cur ? cur.title : 'All goals done'}</span>
      </button>
    );
  }
  return (
    <section class="goals panel" aria-label="Getting started">
      <div class="goals-head">
        <b>Getting started</b>
        <span class="muted small">{n} of {total}</span>
        <button class="ghost goals-fold" onClick={() => fold(true)} aria-label="Fold the goal list">–</button>
      </div>
      <div class="goals-bar" aria-hidden="true"><i style={{ width: `${(n / total) * 100}%` }} /></div>
      {!mobile && (
        <ol class="goal-list">
          {TUTORIAL.GOALS.map((goal, i) => {
            const done = w.tutorial!.done.includes(goal.id);
            return (
              <li class={done ? 'done' : goal === cur ? 'cur' : ''}>
                <span class="goal-mark" aria-hidden="true">{done ? '✓' : i + 1}</span>
                <span>{goal.title}{done && <span class="sr-only"> (done)</span>}</span>
              </li>
            );
          })}
        </ol>
      )}
      {cur ? (
        <div class="goal-now">
          {mobile && <b>{cur.title}</b>}
          <p class="small">{cur.hint}</p>
          <div class="row">
            <button class="primary" onClick={() => show(cur)}>{cur.button ?? 'Show me'}</button>
            {!asking && <button class="ghost small" onClick={() => setAsking(true)}>Skip tutorial</button>}
          </div>
          {asking && (
            <div class="goals-skip">
              <span class="small">Hide these goals? You can bring them back from the Menu.</span>
              <div class="row">
                <button class="small" onClick={finish}>Skip</button>
                <button class="ghost small" onClick={() => setAsking(false)}>Keep</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div class="goal-now">
          <p class="small">{TUTORIAL.DONE_TEXT}</p>
          <div class="row"><button class="primary" onClick={finish}>Close</button></div>
        </div>
      )}
    </section>
  );
}
