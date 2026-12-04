/**
 * Signing in with an emailed code, and picking a tower saved to your account.
 * Used by the welcome screen ("Load my towers") and Menu → Cloud saves.
 *
 * The email has a code to type into the game (it works whichever device you read your email on)
 * and a link (it signs in the device you open it on). If the link is opened in another tab of this
 * browser, the sign-in reaches this tab too and it carries on by itself.
 */
import { useEffect, useState } from 'preact/hooks';
import { BALANCE } from '../data/balance';
import { cloud, type CloudSlot } from '../save/cloud';
import { ago, money } from './hooks';
import { Stars } from './TopBar';

export type CloudSlotInfo = Omit<CloudSlot, 'payload'>;

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Email → code → signed in. `create`: a new email makes an account (false when loading towers,
 * so a typo says "no towers saved to that email" instead of making an empty account).
 */
export function EmailCode({ create, onSignedIn }: { create: boolean; onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const send = async () => {
    setBusy(true); setMsg('');
    try { await cloud.sendCode(email, create); setSent(true); setCode(''); }
    catch (e) { setMsg(errText(e)); }
    setBusy(false);
  };
  const verify = async () => {
    setBusy(true); setMsg('');
    try { await cloud.verifyCode(email, code); setBusy(false); onSignedIn(); }
    catch (e) { setMsg(errText(e)); setBusy(false); }
  };
  // signed in by the email's link in another tab: carry on here too
  useEffect(() => {
    if (!sent) return;
    const want = email.trim().toLowerCase();
    const check = () => { if (cloud.user && !cloud.isGuest && cloud.email?.toLowerCase() === want) onSignedIn(); };
    check();
    return cloud.on(check);
  }, [sent, email]);

  if (!sent) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <div class="row">
          <input type="email" required autoComplete="email" placeholder="you@example.com" aria-label="Your email" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
          <button class="primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send sign-in email'}</button>
        </div>
        {msg && <p class="callout bad small">{msg}</p>}
      </form>
    );
  }
  const digits = code.replace(/\D/g, '').length;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void verify(); }}>
      <p class="small">We've emailed <b>{email.trim()}</b>. Type the code from the email here, or open its sign-in link on this device. It can take a minute to arrive, so check your spam folder too.</p>
      <div class="row">
        <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={10} required placeholder="123456" aria-label="Code from the email"
          style={{ letterSpacing: '0.25em', maxWidth: '9em', fontVariantNumeric: 'tabular-nums' }}
          value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
        <button class="primary" type="submit" disabled={busy || digits < 6}>{busy ? 'Checking…' : 'Sign in'}</button>
      </div>
      <div class="row">
        <button type="button" class="link small" disabled={busy} onClick={() => void send()}>Send a new code</button>
        <button type="button" class="link small" disabled={busy} onClick={() => { setSent(false); setMsg(''); }}>Use a different email</button>
      </div>
      {msg && <p class="callout bad small">{msg}</p>}
    </form>
  );
}

/** The first save slot with no tower in the cloud (null if they're all taken). */
export function freeSlot(list: CloudSlotInfo[]): number | null {
  for (let s = 1; s <= BALANCE.SAVE_SLOTS; s++) if (!list.some((c) => c.slot === s)) return s;
  return null;
}

/**
 * The signed-in player's towers in the cloud, as buttons. `onPick` loads one (it returns an error
 * to show, or null). `only` hides some; `empty` shows when none are left; `title` sits above the list.
 */
export function CloudTowers({ onPick, only, empty, onList, title }: {
  onPick: (slot: number) => Promise<string | null>;
  title?: string;
  only?: (s: CloudSlotInfo) => boolean;
  empty?: preact.ComponentChildren;
  onList?: (list: CloudSlotInfo[]) => void;
}) {
  const [list, setList] = useState<CloudSlotInfo[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(0);
  const uid = cloud.user?.id;
  useEffect(() => {
    let live = true;
    setList(null); setErr('');
    cloud.listSlots().then((l) => { if (live) { setList(l); onList?.(l); } }, (e) => { if (live) setErr(errText(e)); });
    return () => { live = false; };
  }, [uid]);

  if (err) return <p class="callout bad small">Couldn't fetch your towers: {err}</p>;
  if (!list) return <p class="muted small">Looking for your towers…</p>;
  const shown = only ? list.filter(only) : list;
  if (!shown.length) return <>{empty}</>;
  const pick = async (slot: number) => {
    setBusy(slot); setErr('');
    const e = await onPick(slot);
    if (e) setErr(e);
    setBusy(0);
  };
  return (
    <div class="choice">
      {title && <p class="small muted">{title}</p>}
      {shown.map((s) => (
        <button disabled={busy > 0} onClick={() => void pick(s.slot)}>
          <b>{busy === s.slot ? 'Loading…' : s.tower_name} <Stars n={s.stars} size={11} /></b>
          <span>Slot {s.slot} · day {s.game_day} · {s.population} people · {money(s.funds)} · saved {ago(Date.parse(s.client_saved_at))}</span>
        </button>
      ))}
    </div>
  );
}
