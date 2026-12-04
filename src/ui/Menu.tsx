import { useEffect, useState } from 'preact/hooks';
import { BALANCE } from '../data/balance';
import { audio, type AudioSettings } from '../audio';
import { cloud } from '../save/cloud';
import { CloudTowers, EmailCode } from './SignIn';
import { deleteLocal, exportFile, importFile, listLocal, type SlotMeta } from '../save/saves';
import type { Quality } from '../render/renderer';
import { Stars } from './TopBar';
import { ago, money, useGame } from './hooks';
import * as tutorial from '../sim/tutorial';
import { TIPS, TUTORIAL } from '../data/tutorial';

/** Volume sliders and mute. Settings are saved in the browser by the audio module. */
function SoundSettings() {
  const [s, setS] = useState(audio.settings);
  useEffect(() => audio.onChange(() => setS(audio.settings)), []);
  const row = (key: Exclude<keyof AudioSettings, 'muted'>, label: string) => (
    <label class="vol-row">
      <span>{label}</span>
      <input type="range" min={0} max={100} step={1} value={Math.round(s[key] * 100)} disabled={s.muted}
        aria-label={`${label} volume`}
        onInput={(e) => audio.setSettings({ [key]: Number((e.currentTarget as HTMLInputElement).value) / 100 })} />
      <b>{Math.round(s[key] * 100)}</b>
    </label>
  );
  return (
    <>
      <h4>Sound</h4>
      <label class="switch-row">
        <input type="checkbox" role="switch" checked={!s.muted} onChange={(e) => { audio.unlock(); audio.setSettings({ muted: !(e.currentTarget as HTMLInputElement).checked }); }} />
        <span class="switch" aria-hidden="true" />
        <span>Sound on</span>
      </label>
      <div class="vol-grid">
        {row('master', 'Master')}
        {row('music', 'Music')}
        {row('sfx', 'Effects')}
        {row('ambience', 'Ambience')}
      </div>
    </>
  );
}

export function MenuPanel() {
  const g = useGame(['ui', 'world']);
  const [slots, setSlots] = useState<(SlotMeta | null)[]>([]);
  const [newName, setNewName] = useState<{ slot: number; name: string; guided: boolean } | null>(null);
  const refresh = () => void listLocal(BALANCE.SAVE_SLOTS).then(setSlots);
  useEffect(refresh, [g.lastSaved, g.slot]);

  return (
    <div class="panel-body menu">
      <h4>Save</h4>
      <div class="row">
        <button class="primary" onClick={() => void g.saveNow(true).then(refresh)}>Save now</button>
        <span class="muted small">Autosaves every {BALANCE.AUTOSAVE_LOCAL_S}s · last {ago(g.lastSaved)}</span>
      </div>
      {g.syncMsg && <div class="muted small">{g.syncMsg}</div>}

      <h4>When the game is closed</h4>
      <div class="seg" role="group" aria-label="When the game is closed">
        {BALANCE.OFFLINE_DAY_CHOICES.map((d) => (
          <button class={g.awayDays === d ? 'on' : ''} aria-pressed={g.awayDays === d} onClick={() => g.setAwayDays(d)}>
            {d === 0 ? 'Pause' : `Up to ${d} day${d > 1 ? 's' : ''}`}
          </button>
        ))}
      </div>
      <p class="muted small">
        {g.awayDays === 0
          ? 'Your tower waits exactly where you left it.'
          : `Your tower keeps running while you're away (1 real hour = 1 game day), for up to ${g.awayDays} game day${g.awayDays > 1 ? 's' : ''}. Rent, wages and tenants coming and going are worked out when you're back.`}
      </p>

      <h4>Tutorial coach</h4>
      <div class="row">
        {tutorial.active(g.world)
          ? <><span class="muted small">{tutorial.current(g.world) ? `On step ${tutorial.doneCount(g.world) + 1} of ${TUTORIAL.GOALS.length}.` : 'All steps done.'}{!tutorial.canSkip(g.world, g.firstTower()) && ' Skip opens once the lift is in.'}</span>
            <button disabled={!tutorial.canSkip(g.world, g.firstTower())} onClick={() => g.skipCoach()}>Skip</button></>
          : <><span class="muted small">Walks you through the first steps, pointing at what to press.</span><button onClick={() => { tutorial.restart(g.world); g.emit(); }}>Start the coach</button></>}
      </div>
      <label class="switch-row">
        <input type="checkbox" role="switch" checked={g.tipsOn} onChange={(e) => g.setTipsOn((e.currentTarget as HTMLInputElement).checked)} />
        <span class="switch" aria-hidden="true" />
        <span>Tips the first time something new turns up ({g.tipsSeen.length} of {TIPS.length} seen)</span>
      </label>
      {g.tipsSeen.length > 0 && <button class="link small" onClick={() => { g.tipsSeen = []; localStorage.removeItem('tower-empire:tipsSeen'); g.setTipsOn(true); }}>Show every tip again</button>}

      <h4>Towers</h4>
      <ul class="slots">
        {slots.map((m, i) => {
          const slot = i + 1;
          const current = slot === g.slot;
          return (
            <li class={current ? 'current' : ''}>
              <div class="slot-main">
                <div class="slot-title">Slot {slot}{current && <span class="pill good">Playing</span>}</div>
                {m ? <div class="slot-meta"><b>{m.name}</b> <Stars n={m.stars} size={11} /> · pop {m.population} · day {m.day} · {money(m.funds)} · {ago(m.savedAt)}</div> : <div class="slot-meta muted">Empty</div>}
              </div>
              <div class="slot-actions">
                {m && !current && <button onClick={() => void g.loadSlot(slot)}>Load</button>}
                <button onClick={() => setNewName({ slot, name: '', guided: g.guidedDefault() })}>New</button>
                {m && !current && <button class="danger" onClick={() => { if (confirm(`Delete "${m.name}" from slot ${slot}? This can't be undone.`)) void deleteLocal(slot).then(refresh); }}>Delete</button>}
              </div>
            </li>
          );
        })}
      </ul>
      {newName && (
        <form class="newtower" onSubmit={(e) => { e.preventDefault(); if (newName.slot === g.slot || !slots[newName.slot - 1] || confirm('Replace the tower in this slot?')) { g.newTower(newName.name, newName.slot, newName.guided); setNewName(null); } }}>
          <label>New tower in slot {newName.slot}
            <input autoFocus maxLength={32} placeholder="Tower name" value={newName.name} onInput={(e) => setNewName({ ...newName, name: (e.target as HTMLInputElement).value })} />
          </label>
          <label class="check-row"><input type="checkbox" checked={newName.guided} onChange={(e) => setNewName({ ...newName, guided: (e.target as HTMLInputElement).checked })} /> Coach me through the first steps</label>
          <div class="row"><button class="primary" type="submit">Start building</button><button type="button" onClick={() => setNewName(null)}>Cancel</button></div>
        </form>
      )}
      <div class="row">
        <button onClick={() => void exportFile(g.world.toSave())}>Export file</button>
        <label class="button">Import file
          <input type="file" accept=".json" hidden onChange={async (e) => {
            const f = (e.target as HTMLInputElement).files?.[0];
            if (!f) return;
            try { g.loadData(await importFile(f), g.slot); g.showToast('Tower imported.'); } catch (err) { g.showToast(err instanceof Error ? err.message : 'Import failed'); }
          }} />
        </label>
      </div>

      <h4>Cloud saves</h4>
      {!cloud.enabled && <p class="muted small">Not set up. Add your Supabase URL and key to <code>.env.local</code> to sync across devices (see README).</p>}
      {cloud.enabled && cloud.status === 'error' && <p class="callout bad small">Couldn't connect: {cloud.error}</p>}
      {cloud.enabled && cloud.status === 'online' && !cloud.user && (
        <>
          <p class="small">Your towers are saved on this device only. Sign in with your email to keep them in the cloud and play on your other devices. We'll email you a code to type here, so there's no password to remember.</p>
          <EmailCode create onSignedIn={() => void g.afterSignIn()} />
        </>
      )}
      {cloud.enabled && cloud.user && cloud.isGuest && (
        <>
          <p class="small">Playing as a guest. Your saves sync to this browser's guest account. Add your email to keep them on other devices.</p>
          <EmailCode create onSignedIn={() => void g.afterSignIn()} />
        </>
      )}
      {cloud.enabled && cloud.user && !cloud.isGuest && (
        <>
          <p class="small">Signed in as <b>{cloud.email}</b>. Your towers sync to the cloud every few minutes.</p>
          <CloudTowers
            only={(c) => !slots[c.slot - 1]}
            onPick={async (slot) => { const e = await g.loadFromCloud(slot); refresh(); return e; }}
            title="Only in the cloud (not on this device yet):"
          />
          <div class="row"><button type="button" onClick={() => void cloud.signOut()}>Sign out</button></div>
        </>
      )}

      <SoundSettings />

      <h4>Graphics</h4>
      <div class="seg">
        {(['low', 'medium', 'high'] as Quality[]).map((q) => (
          <button class={g.renderer.quality === q ? 'on' : ''} onClick={() => { g.renderer.setQuality(q); localStorage.setItem('tower-empire:quality', q); g.emit(); }}>
            {q[0].toUpperCase() + q.slice(1)}
          </button>
        ))}
      </div>

      <h4>Controls</h4>
      <ul class="help small">
        <li><b>Pan:</b> drag empty space · right-drag · WASD · one finger</li>
        <li><b>Zoom:</b> scroll wheel · pinch · + / −</li>
        <li><b>Speed:</b> Space pause · 1 / 2 / 3</li>
        <li><b>Build:</b> pick from Build, then click (or tap then ✓). Esc cancels, Ctrl+Z undoes the last build.</li>
        <li><b>Inspect:</b> tap any room, lift or person.</li>
      </ul>
    </div>
  );
}
