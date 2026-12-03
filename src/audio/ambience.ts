/**
 * City ambience: a continuous bed built from looping generated noise.
 *  - Traffic rumble (brown noise, low-passed) with slow random swells, plus tyre hiss up close.
 *  - Wind (pink noise through a slowly wandering band-pass) that takes over when zoomed far out.
 *  - Crowd murmur (pink noise through three wobbling "formant" band-passes, with a syllable-rate
 *    flutter) scaled by how busy and how close the view is.
 *  - Underground: the whole city is muffled by a low-pass and a deep rumble fades in.
 *  - Night: quieter city, and very rarely a soft far-away siren or car horn.
 *  - Rain: a bright hiss of falling rain (rainy days and storms), with rolling thunder in storms.
 * Everything is driven by AMBIENCE in moods.ts.
 */
import { clamp, lerp, ParamPusher, smoothstep } from './core';
import { panner, silentGain, type Kit } from './instruments';
import { AMBIENCE, MUSIC } from './moods';
import type { AudioScene } from './types';

const PUSH_INTERVAL = 0.25;

export class Ambience {
  private started = false;
  private push = new ParamPusher();
  private pushTimer = 0;
  private firstPush = true;
  private sources: AudioScheduledSourceNode[] = [];
  private nodes: AudioNode[] = [];
  // Level controls
  private cityLP!: BiquadFilterNode;
  private traffic!: GainNode;
  private trafficSwell!: GainNode;
  private hiss!: GainNode;
  private wind!: GainNode;
  private crowd!: GainNode;
  private rumble!: GainNode;
  private rain!: GainNode;
  private nextThunder = 0;
  // Timers on the audio clock
  private nextSwell = 0;
  private nextEvent = 0;
  /** Latest computed levels, for tests and debugging. */
  readonly levels = { traffic: 0, hiss: 0, wind: 0, crowd: 0, rumble: 0, rain: 0, lowpass: 18000 };

  constructor(private kit: Kit, private out: AudioNode) {}

  /** Build and start the noise beds (done lazily on the first update). */
  private start(now: number): void {
    const { ctx } = this.kit;
    const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      this.nodes.push(f);
      return f;
    };
    const gain = (v: number) => {
      const g = ctx.createGain();
      g.gain.value = v;
      this.nodes.push(g);
      return g;
    };
    const lfos: OscillatorNode[] = [];
    const lfo = (rate: number, depth: number, target: AudioParam) => {
      const o = ctx.createOscillator();
      o.frequency.value = rate;
      const g = gain(depth);
      o.connect(g).connect(target);
      this.sources.push(o);
      lfos.push(o);
    };
    const loop = (buffer: AudioBuffer) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      this.sources.push(s);
      return s;
    };

    // Everything "above ground" passes through this filter, which closes when underground.
    this.cityLP = filter('lowpass', 18000, 0.5);
    this.cityLP.connect(this.out);

    const brown = loop(this.kit.brown);
    const pink = loop(this.kit.pink);
    const dcBlock = filter('highpass', 28, 0.7);
    brown.connect(dcBlock);

    // Traffic rumble with slow random swells.
    const trafficLP = filter('lowpass', AMBIENCE.traffic.brightness, 0.6);
    this.trafficSwell = gain(0.8);
    this.traffic = silentGain(ctx);
    this.nodes.push(this.traffic);
    dcBlock.connect(trafficLP).connect(this.trafficSwell).connect(this.traffic).connect(this.cityLP);

    // Tyre hiss: a soft mid band, only when close.
    const hissBP = filter('bandpass', 1100, 0.4);
    this.hiss = silentGain(ctx);
    this.nodes.push(this.hiss);
    pink.connect(hissBP).connect(this.hiss).connect(this.cityLP);

    // Wind: band-pass whose centre wanders (two slow LFOs), plus slow gusts.
    const windBP = filter('bandpass', 520, 0.9);
    lfo(0.05, 180, windBP.frequency);
    lfo(0.13, 90, windBP.frequency);
    const gust = gain(0.75);
    lfo(0.083, 0.25, gust.gain);
    this.wind = silentGain(ctx);
    this.nodes.push(this.wind);
    pink.connect(windBP).connect(gust).connect(this.wind).connect(this.cityLP);

    // Crowd murmur: three formant-like bands that wobble at unrelated slow rates, then a
    // syllable-rate flutter from two LFOs so it sounds like many voices, not a steady hiss.
    const crowdMix = gain(2.2);
    for (const [freq, q, rate] of [[380, 3, 0.31], [950, 3.5, 0.47], [2300, 4, 0.73]] as const) {
      const bp = filter('bandpass', freq, q);
      lfo(rate, freq * 0.18, bp.frequency);
      pink.connect(bp).connect(crowdMix);
    }
    const flutter = gain(0.72);
    lfo(3.7, 0.16, flutter.gain);
    lfo(5.3, 0.12, flutter.gain);
    this.crowd = silentGain(ctx);
    this.nodes.push(this.crowd);
    crowdMix.connect(flutter).connect(this.crowd).connect(this.cityLP);

    // Rain: pink noise, high and bright, with a slow wash so it isn't a flat hiss.
    const rainHP = filter('highpass', 1700, 0.5);
    const rainLP = filter('lowpass', 7500, 0.5);
    const rainWash = gain(0.85);
    lfo(0.07, 0.15, rainWash.gain);
    this.rain = silentGain(ctx);
    this.nodes.push(this.rain);
    pink.connect(rainHP).connect(rainLP).connect(rainWash).connect(this.rain).connect(this.cityLP);

    // Underground rumble (bypasses the city filter; it is already deep).
    const rumbleLP = filter('lowpass', 90, 0.7);
    const rumbleSwell = gain(0.8);
    lfo(0.11, 0.2, rumbleSwell.gain);
    this.rumble = silentGain(ctx);
    this.nodes.push(this.rumble);
    dcBlock.connect(rumbleLP).connect(rumbleSwell).connect(this.rumble).connect(this.out);

    const t = now + 0.01;
    brown.start(t, this.kit.rand() * this.kit.brown.duration);
    pink.start(t, this.kit.rand() * this.kit.pink.duration);
    for (const o of lfos) o.start(t);
    this.nextSwell = now + 1;
    this.nextEvent = now + this.eventGap();
    this.started = true;
  }

  private eventGap(): number {
    const e = AMBIENCE.distantEvent;
    return e.minSeconds + this.kit.rand() * Math.max(0, e.maxSeconds - e.minSeconds);
  }

  update(scene: AudioScene, dt: number, now: number): void {
    if (!this.started) this.start(now);
    this.pushTimer -= dt;
    if (this.pushTimer > 0) return;
    this.pushTimer = PUSH_INTERVAL;

    const A = AMBIENCE;
    const zoom = clamp(Number.isFinite(scene.zoom) ? scene.zoom : 100, 5, 3000);
    const lz = Math.log(zoom);
    // 1 when the camera is right at street level, 0 when it shows the whole skyline.
    const close = 1 - clamp((lz - Math.log(14)) / (Math.log(900) - Math.log(14)), 0, 1);
    const night = clamp(scene.night || 0, 0, 1);
    const under = scene.underground ? 1 : 0;
    const crowdIn = clamp(scene.crowd || 0, 0, 1);

    const windAmt = smoothstep(Math.log(A.wind.startZoom), Math.log(A.wind.fullZoom), lz);
    let traffic = A.traffic.level * lerp(A.traffic.farLevel, 1, Math.pow(close, 1.2)) * lerp(1, A.night.traffic, night);
    traffic *= 1 - 0.5 * windAmt;
    if (under) traffic *= 0.4;
    const hiss = A.traffic.hiss * traffic * close * (1 - under);
    const wind = A.wind.level * windAmt * (1 - under);
    const crowdNear = 1 - smoothstep(Math.log(14), Math.log(A.crowd.maxZoom), lz);
    const crowd = A.crowd.level * crowdIn * crowdNear * lerp(1, A.night.crowd, night) * (under ? 0.7 : 1);
    const rumble = A.underground.rumble * under;
    const wet = clamp(scene.rain ?? 0, 0, 1);
    const rain = A.rain.level * wet * (under ? 0.25 : 1);
    const lowpass = under ? A.underground.lowpassHz : 18000;

    const L = this.levels;
    L.traffic = traffic; L.hiss = hiss; L.wind = wind; L.crowd = crowd; L.rumble = rumble; L.rain = rain; L.lowpass = lowpass;

    const tau = this.firstPush ? MUSIC.START_FADE_SECONDS / 3 : A.fadeSeconds / 3;
    const uTau = this.firstPush ? 0.01 : A.underground.fadeSeconds / 3;
    this.firstPush = false;
    this.push.set(this.traffic.gain, traffic, now, tau);
    this.push.set(this.hiss.gain, hiss, now, tau);
    this.push.set(this.wind.gain, wind, now, tau);
    this.push.set(this.crowd.gain, crowd, now, tau);
    this.push.set(this.rumble.gain, rumble, now, uTau);
    this.push.set(this.rain.gain, rain, now, tau * 2);
    this.push.set(this.cityLP.frequency, lowpass, now, uTau);

    // Traffic swells: a car or bus passing somewhere, every few seconds.
    if (now >= this.nextSwell) {
      this.trafficSwell.gain.setTargetAtTime(0.55 + this.kit.rand() * 0.45, now, 0.6 + this.kit.rand() * 0.8);
      this.nextSwell = now + 1.5 + this.kit.rand() * 3;
    }
    // Thunder rolling in a storm.
    if (wet >= 1 && !under) {
      if (!this.nextThunder) this.nextThunder = now + 2 + this.kit.rand() * 4;
      if (now >= this.nextThunder) {
        this.thunder(now + 0.05);
        this.nextThunder = now + A.rain.thunderMin + this.kit.rand() * (A.rain.thunderMax - A.rain.thunderMin);
      }
    } else this.nextThunder = 0;
    // Rare distant siren or horn at night.
    if (now >= this.nextEvent) {
      if (night >= A.distantEvent.minNight && !under && A.distantEvent.level > 0) {
        if (this.kit.rand() < 0.6) this.siren(now + 0.05); else this.horn(now + 0.05);
        this.nextEvent = now + this.eventGap();
      } else {
        this.nextEvent = now + 20; // not night yet: check again soon
      }
    }
  }

  /** A far-away siren: a slow wail, heavily muffled by distance, fading in and out over ~8 s. */
  private siren(t: number): void {
    const { ctx, rand } = this.kit;
    const level = AMBIENCE.distantEvent.level * 0.1;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(760, t);
    o.frequency.linearRampToValueAtTime(700, t + 8); // a little Doppler drift as it passes
    const wail = ctx.createOscillator();
    wail.frequency.value = 0.32;
    const wailDepth = ctx.createGain();
    wailDepth.gain.value = 120;
    wail.connect(wailDepth).connect(o.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1300;
    const amp = silentGain(ctx);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + 2.5);
    amp.gain.setTargetAtTime(0, t + 5, 0.9);
    const pan = panner(ctx, rand() * 1.4 - 0.7);
    o.connect(lp).connect(amp).connect(pan).connect(this.cityLP);
    const stop = t + 5 + 0.9 * 8;
    o.start(t); wail.start(t);
    o.stop(stop); wail.stop(stop);
    o.onended = () => { for (const n of [o, wail, wailDepth, lp, amp, pan]) n.disconnect(); };
  }

  /** Thunder: a deep crack and a long roll, from brown noise through a low-pass that closes as it fades. */
  private thunder(t: number): void {
    const { ctx, rand } = this.kit;
    const level = AMBIENCE.rain.thunder * (0.6 + rand() * 0.4);
    const src = ctx.createBufferSource();
    src.buffer = this.kit.brown;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 3.5);
    const amp = silentGain(ctx);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + 0.08);
    amp.gain.setTargetAtTime(level * 0.45, t + 0.3, 0.4);
    amp.gain.setTargetAtTime(0, t + 1.6, 1.2);
    const pan = panner(ctx, rand() * 1.2 - 0.6);
    src.connect(lp).connect(amp).connect(pan).connect(this.cityLP);
    src.start(t, rand() * Math.max(0, this.kit.brown.duration - 8));
    src.stop(t + 7);
    src.onended = () => { for (const n of [src, lp, amp, pan]) n.disconnect(); };
  }

  /** A far-away double car horn. */
  private horn(t: number): void {
    const { ctx, rand } = this.kit;
    const level = AMBIENCE.distantEvent.level * 0.08;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const amp = silentGain(ctx);
    const pan = panner(ctx, rand() * 1.4 - 0.7);
    // Two honks: short, then a little longer.
    for (const [s, len] of [[0, 0.22], [0.36, 0.42]] as const) {
      amp.gain.setValueAtTime(0, t + s);
      amp.gain.linearRampToValueAtTime(level, t + s + 0.03);
      amp.gain.setTargetAtTime(0, t + s + len, 0.04);
    }
    const oscs = [347, 437].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + 1.4);
      return o;
    });
    lp.connect(amp).connect(pan).connect(this.cityLP);
    oscs[0].onended = () => { for (const n of [...oscs, lp, amp, pan]) n.disconnect(); };
  }

  dispose(): void {
    for (const s of this.sources) { try { s.stop(); } catch { /* ignore */ } try { s.disconnect(); } catch { /* ignore */ } }
    for (const n of this.nodes) { try { n.disconnect(); } catch { /* ignore */ } }
  }
}
