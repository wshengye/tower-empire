/**
 * Pets in the UI: the Pets panel (certificate, inspector's checklist, pet floors, complaints) and the
 * small "Pet floor" section shown when you tap a floor or a home. Numbers are in data/pets.ts.
 */
import { DISLIKE, PETS, PET_TIERS, type PetTier } from '../data/pets';
import { TENANTS } from '../data/tenants';
import { isHome } from '../data/rooms';
import * as pets from '../sim/pets';
import { DAY, clockText } from '../sim/time';
import { levelName, type World } from '../sim/world';
import { audio } from '../audio';
import { game } from '../game';
import { money, useGame } from './hooks';

const days = (w: World, t: number) => {
  const d = (t - w.t) / DAY;
  return d <= 0.04 ? 'any time now' : d < 1 ? 'later today' : `in ${Math.ceil(d)} day${Math.ceil(d) === 1 ? '' : 's'}`;
};

function Checklist({ lines }: { lines: pets.CheckLine[] }) {
  return (
    <ul class="reqs">
      {lines.map((c) => (
        <li class={c.ok ? 'met' : ''}>
          <div class="req-row"><span>{c.ok ? '✓' : '○'} {c.label}</span><b>{c.detail}</b></div>
        </li>
      ))}
    </ul>
  );
}

const tierBadge = (t: PetTier | undefined) => (t ? `${t.icon} ${t.name}` : 'No certificate');

/** Floors with homes, top first. */
function homeFloors(w: World): number[] {
  const set = new Set<number>();
  for (const r of w.rooms.values()) if (isHome(r.kind) && r.level >= 1) set.add(r.level);
  return [...set].sort((a, b) => b - a);
}

function toggleFloor(w: World, level: number) {
  if (pets.isPetFloor(w, level)) { pets.unmarkFloor(w, level); audio.play('click'); }
  else if (pets.markFloor(w, level)) audio.play('build');
  else { game.showToast(pets.floorProblem(w, level) ?? 'Can\'t make it a pet floor'); return; }
  game.emit();
}

function focusFloor(w: World, level: number) {
  const s = w.strips.get(level);
  game.select({ kind: 'strip', level });
  if (s) game.focusOn(level, (s.x0 + s.x1) / 2);
}

export function PetsPanel() {
  const g = useGame(['tick', 'world']);
  const w = g.world;
  const s = w.pets;
  const cur = pets.tierDef(s.tier);
  const next = pets.nextTier(w);
  const why = pets.applyProblem(w);
  const recent = pets.recentComplaints(w).slice().reverse();
  const homes = pets.petFloorHomes(w);
  const apply = () => {
    if (!pets.apply(w)) { game.showToast(pets.applyProblem(w) ?? 'Can\'t apply now'); return; }
    audio.play('build');
    game.emit();
  };
  if (!pets.isOpen(w)) {
    return (
      <div class="panel-body">
        <p>🐾 <b>Pet-friendly tower</b> opens at ★{PETS.OPEN_STAR}.</p>
        <p class="small muted">Win a Pet-Friendly Certificate from the city's inspector, then choose pet floors. Pet owners pay more rent and are happier, but not every tenant likes pets, and pets make a mess.</p>
      </div>
    );
  }
  const haters = TENANTS.filter((t) => (DISLIKE[t.id] ?? 0) >= 0.4).map((t) => t.name.toLowerCase());
  return (
    <div class="panel-body pets">
      <section>
        <div class="pet-badge"><span class="pet-tier">{tierBadge(cur)}</span>{cur && <span class="small muted">Up to {cur.floors} pet floors</span>}</div>
        <p class="small muted">The city's inspector checks the tower for each tier. Each tier lets you mark more floors as pet floors: pet owners there pay {Math.round(PETS.PET_RENT * 100)}% more rent and are happier, and empty homes fill faster.</p>
        {s.visit && <p class="small">🔎 Inspector booked for <b>{pets.tierName(s.visit.tier)}</b>: visiting {days(w, s.visit.t)}.</p>}
        {!s.visit && cur && s.nextCheck > 0 && <p class="small">🔁 Re-inspection to keep {cur.name}: {days(w, s.nextCheck)}. Fail and you drop a tier.</p>}
      </section>
      {next && (
        <section>
          <h4>{next.icon} {next.name}: the inspector's checklist</h4>
          <Checklist lines={pets.evaluate(w, next)} />
          <div class="staff-row">
            <button class="primary" disabled={!!why} onClick={apply}>Apply for {next.name} ({money(next.fee)})</button>
            {why && <span class="small muted">{why}</span>}
          </div>
          <p class="small muted">The inspector visits {PETS.INSPECT_DAYS} days after you apply and judges the tower as it is then. The fee isn't refunded if you fail.</p>
        </section>
      )}
      {cur && (
        <section>
          <h4>To keep {cur.name}</h4>
          <Checklist lines={pets.evaluate(w, cur)} />
        </section>
      )}
      <section>
        <h4>Pet floors ({s.floors.length} / {pets.cap(w)})</h4>
        {homes.n > 0 && <p class="small">{homes.dogs} dog{homes.dogs === 1 ? '' : 's'} and {homes.cats} cat{homes.cats === 1 ? '' : 's'} in {homes.n} home{homes.n === 1 ? '' : 's'} · happiness {Math.round(homes.avg)}</p>}
        {!homeFloors(w).length && <p class="small muted">Build homes first: only floors with homes can be pet floors.</p>}
        <div class="pet-floors">
          {homeFloors(w).map((level) => {
            const on = pets.isPetFloor(w, level);
            const f = pets.floorInfo(w, level);
            const problem = on ? null : pets.floorProblem(w, level);
            return (
              <div class={`pet-floor ${on ? 'on' : ''}`}>
                <button class="link" onClick={() => focusFloor(w, level)}>{on ? '🐾 ' : ''}{levelName(level)}</button>
                <span class="small muted">{on ? `${f.dogs}🐕 ${f.cats}🐈 · ${f.mess >= PETS.MESS_NOTICE ? `messy (${Math.round(f.mess)})` : 'clean'}` : `${f.homes} home${f.homes === 1 ? '' : 's'}`}</span>
                <button class={on ? '' : 'primary'} disabled={!on && !!problem} title={problem ?? ''} onClick={() => toggleFloor(w, level)}>{on ? 'Stop' : 'Make pet floor'}</button>
              </div>
            );
          })}
        </div>
        {!s.tier && <p class="small muted">Win a certificate to choose pet floors.</p>}
        <p class="small muted">Stopping a pet floor makes its households rehome their pets: they won't be happy for a week. Tenants who mind pets most: {haters.join(', ')}. They lose happiness on a pet floor, and a little on the floors either side.</p>
      </section>
      <section>
        <h4>Complaints this week ({recent.length})</h4>
        {recent.length ? (
          <ul class="pet-complaints">
            {recent.slice(0, 8).map((c) => <li class="small"><span class="muted">Day {Math.floor(c.t / DAY) + 1} {clockText(c.t)}</span> {c.kind === 'mess' ? '💩' : '🔊'} {c.why}</li>)}
          </ul>
        ) : <p class="small muted">None. Mess in the corridors and barking bring complaints: keep cleaners on shift and somewhere for dogs to go.</p>}
      </section>
      {s.report && (
        <section>
          <h4>Last inspection: {s.report.passed ? 'passed' : 'failed'}</h4>
          <p class="small muted">Day {Math.floor(s.report.t / DAY) + 1}: {s.report.renewal ? 'renewal of' : 'application for'} {pets.tierName(s.report.tier)}.</p>
          <Checklist lines={s.report.checks} />
        </section>
      )}
      <section>
        <h4>The tiers</h4>
        <ul class="small pet-tiers">
          {PET_TIERS.map((t) => <li>{t.icon} <b>{t.name}</b>: {t.floors} pet floors · fee {money(t.fee)}</li>)}
        </ul>
      </section>
    </div>
  );
}

/** In the floor and home inspectors: is this a pet floor, and a button to change it. */
export function PetFloorSection({ w, level }: { w: World; level: number }) {
  if (!pets.isOpen(w) || level < 1) return null;
  const on = pets.isPetFloor(w, level);
  const problem = on ? null : pets.floorProblem(w, level);
  const f = pets.floorInfo(w, level);
  return (
    <section>
      <h4>{on ? '🐾 Pet floor' : 'Pets'}</h4>
      {on
        ? <p class="small">{f.dogs} dog{f.dogs === 1 ? '' : 's'} and {f.cats} cat{f.cats === 1 ? '' : 's'} live here · corridor {f.mess >= PETS.MESS_NOTICE ? <b class="neg">messy ({Math.round(f.mess)})</b> : 'clean'}.</p>
        : <p class="small muted">{problem === 'Only floors with homes' ? 'Only floors with homes can be pet floors.' : w.pets.tier ? 'Make this a pet floor: pet owners pay more, some neighbours mind.' : 'Win a Pet-Friendly Certificate (Pets panel) to choose pet floors.'}</p>}
      {(on || w.pets.tier > 0) && problem !== 'Only floors with homes' && (
        <div class="staff-row">
          <button class={on ? '' : 'primary'} disabled={!on && !!problem} onClick={() => toggleFloor(w, level)}>{on ? 'Stop being a pet floor' : 'Make it a pet floor'}</button>
          {problem && <span class="small muted">{problem}</span>}
        </div>
      )}
    </section>
  );
}
