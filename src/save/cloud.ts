/**
 * Supabase cloud saves. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.
 * Without them the game runs with local saves only.
 *
 * Sign-in flow: an anonymous guest session starts automatically; the player can link an email to
 * keep the same account on other devices. Signing in sends an email with a code to type into the
 * game (if the templates carry {{ .Token }}: see README) and a link. The code works whichever device
 * the email is read on; the link signs in the device it's opened on (it comes back to the game only
 * if the game's address is on the project's Redirect URLs list).
 * If the Supabase project has anonymous sign-ins switched off (e.g. it is shared with other apps),
 * guests save on this device only and sign in with email to sync.
 */
import { createClient, type EmailOtpType, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { SlotMeta } from './saves';

export interface CloudSlot {
  slot: number;
  tower_name: string;
  stars: number;
  population: number;
  funds: number;
  game_day: number;
  revision: number;
  payload: string;
  client_saved_at: string;
  updated_at: string;
}

type Listener = () => void;

function isAnonDisabled(e: { message: string; code?: string }) {
  return e.code === 'anonymous_provider_disabled' || /anonymous sign-ins are disabled/i.test(e.message);
}

/** Supabase's auth errors, in the game's words. */
function friendly(e: { message: string; code?: string }): string {
  const m = e.message;
  if (e.code === 'otp_expired' || /expired|invalid/i.test(m)) return 'That code didn\'t work. It may have expired: send a new one and use the newest email.';
  if (e.code === 'otp_disabled' || /signups? not allowed/i.test(m)) return 'No towers are saved to that email yet. Check the spelling, or start a new tower.';
  if (e.code === 'over_email_send_rate_limit' || /rate limit/i.test(m)) return 'Too many emails have been sent for now. Try again in a little while.';
  if (/only request this after/i.test(m)) return m.replace(/^For security purposes, /i, '').replace(/^./, (c) => c.toUpperCase());
  return m;
}

class Cloud {
  client: SupabaseClient | null = null;
  user: User | null = null;
  status: 'disabled' | 'connecting' | 'online' | 'error' = 'disabled';
  error = '';
  /** False when the project has anonymous sign-ins switched off: guests then save locally only. */
  guestsAllowed = true;
  /** This page was opened from the sign-in link in an email (and it worked: see `linkError`). */
  fromLink = false;
  /** The sign-in link didn't work (expired, or used already), in the game's words. */
  linkError = '';
  private listeners: Listener[] = [];

  get enabled() { return !!this.client; }
  get isGuest() { return !!this.user?.is_anonymous; }
  get email() { return this.user?.email ?? null; }

  on(fn: Listener) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  private emit() { for (const l of this.listeners) l(); }

  async init() {
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    if (!url || !key) { this.status = 'disabled'; this.emit(); return; }
    // opened from an email's sign-in link? (Supabase signs in from the address and tidies it up;
    // a link that failed leaves an error there, which we tidy away ourselves.)
    const params = new URLSearchParams(`${window.location.hash.slice(1)}&${window.location.search.slice(1)}`);
    const linkErr = params.get('error_description') ?? params.get('error');
    this.fromLink = !linkErr && (params.has('access_token') || params.has('token_hash'));
    if (linkErr) this.linkError = friendly({ message: linkErr, code: params.get('error_code') ?? undefined }).replace(/code/g, 'link');
    this.client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    this.status = 'connecting';
    this.emit();
    this.client.auth.onAuthStateChange((_e, session) => {
      this.user = session?.user ?? null;
      this.status = this.user ? 'online' : this.status;
      this.emit();
    });
    try {
      const { data } = await this.client.auth.getSession();
      if (data.session) {
        this.user = data.session.user;
      } else {
        const { data: anon, error } = await this.client.auth.signInAnonymously();
        if (error && isAnonDisabled(error)) this.guestsAllowed = false;
        else if (error) throw error;
        else this.user = anon.user;
      }
      this.status = 'online';
    } catch (e) {
      this.status = 'error';
      this.error = e instanceof Error ? e.message : String(e);
    }
    if (linkErr || this.fromLink) window.history.replaceState(window.history.state, '', window.location.pathname);
    if (this.fromLink && (!this.user || this.user.is_anonymous)) this.fromLink = false;
    this.emit();
  }

  /**
   * Email a sign-in code. `create`: make an account if nobody uses this email yet (otherwise an
   * unknown email is refused). A guest instead attaches the email to their guest account.
   */
  async sendCode(email: string, create: boolean): Promise<void> {
    if (!this.client) throw new Error('Cloud saves are not configured');
    email = email.trim();
    // the redirect only matters if a template still carries a link as well as the code
    const here = window.location.origin + window.location.pathname;
    const { error } = this.user?.is_anonymous
      ? await this.client.auth.updateUser({ email }, { emailRedirectTo: here })
      : await this.client.auth.signInWithOtp({ email, options: { emailRedirectTo: here, shouldCreateUser: create } });
    if (error) throw new Error(friendly(error));
  }

  /** Check the code from the email. On success the player is signed in. */
  async verifyCode(email: string, code: string): Promise<void> {
    if (!this.client) throw new Error('Cloud saves are not configured');
    const token = code.replace(/\D/g, '');
    // a new account's code comes from the sign-up email; older projects want type 'signup' for it
    const types: EmailOtpType[] = this.user?.is_anonymous ? ['email_change'] : ['email', 'signup'];
    let last: { message: string; code?: string } | null = null;
    for (const type of types) {
      const { data, error } = await this.client.auth.verifyOtp({ email: email.trim(), token, type });
      if (!error) {
        this.user = data.user ?? data.session?.user ?? this.user;
        this.status = 'online';
        this.emit();
        return;
      }
      last = error;
    }
    throw new Error(friendly(last!));
  }

  async signOut() {
    if (!this.client) return;
    await this.client.auth.signOut();
    this.user = null;
    await this.init();
  }

  async listSlots(): Promise<Omit<CloudSlot, 'payload'>[]> {
    if (!this.client || !this.user) return [];
    const { data, error } = await this.client
      .from('tower_saves')
      .select('slot,tower_name,stars,population,funds,game_day,revision,client_saved_at,updated_at')
      .order('slot');
    if (error) throw error;
    return data as Omit<CloudSlot, 'payload'>[];
  }

  async getSlot(slot: number): Promise<CloudSlot | null> {
    if (!this.client || !this.user) return null;
    const { data, error } = await this.client.from('tower_saves').select('*').eq('slot', slot).maybeSingle();
    if (error) throw error;
    return (data as CloudSlot) ?? null;
  }

  async putSlot(slot: number, meta: SlotMeta, revision: number, payload: string) {
    if (!this.client || !this.user) throw new Error('Not signed in');
    const { error } = await this.client.from('tower_saves').upsert({
      user_id: this.user.id, slot, tower_name: meta.name, stars: meta.stars, population: meta.population,
      funds: meta.funds, game_day: meta.day, save_version: 1, revision, payload,
      client_saved_at: new Date(meta.savedAt).toISOString(),
    }, { onConflict: 'user_id,slot' });
    if (error) throw error;
  }
}

export const cloud = new Cloud();
