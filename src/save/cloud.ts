/**
 * Supabase cloud saves. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.
 * Without them the game runs with local saves only.
 *
 * Sign-in flow: an anonymous guest session starts automatically; the player can link an email
 * (magic link) to keep the same account on other devices.
 * If the Supabase project has anonymous sign-ins switched off (e.g. it is shared with other apps),
 * guests save on this device only and sign in with email to sync.
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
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

class Cloud {
  client: SupabaseClient | null = null;
  user: User | null = null;
  status: 'disabled' | 'connecting' | 'online' | 'error' = 'disabled';
  error = '';
  /** False when the project has anonymous sign-ins switched off: guests then save locally only. */
  guestsAllowed = true;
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
    this.emit();
  }

  /** Guest → permanent account: attach an email (Supabase sends a confirmation link). */
  async linkEmail(email: string): Promise<string> {
    if (!this.client) throw new Error('Cloud saves are not configured');
    const redirect = window.location.origin + window.location.pathname;
    if (this.user?.is_anonymous) {
      const { error } = await this.client.auth.updateUser({ email }, { emailRedirectTo: redirect });
      if (error) throw error;
      return `Check ${email} for a confirmation link. Your guest saves will stay on this account.`;
    }
    const { error } = await this.client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
    if (error) throw error;
    return `Check ${email} for a sign-in link.`;
  }

  /** Sign in on another device with an existing email account. */
  async signInEmail(email: string): Promise<string> {
    if (!this.client) throw new Error('Cloud saves are not configured');
    const { error } = await this.client.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + window.location.pathname, shouldCreateUser: false } });
    if (error) throw error;
    return `Check ${email} for a sign-in link.`;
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
