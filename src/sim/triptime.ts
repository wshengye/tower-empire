/**
 * Time well spent: how long people wait for lifts and how long their trips take, turned into
 * happiness. All the numbers are in data/balance.ts ("Time well spent").
 */
import { BALANCE } from '../data/balance';
import type { Agent, Purpose, Room } from './types';
import { durationText } from './time';

export interface TripTime {
  /** Seconds spent waiting for lifts. */
  wait: number;
  /** Seconds for the rest of the trip (walking, riding, stairs). */
  travel: number;
  /** What a fair trip of this kind and height would take. */
  fair: number;
}

const clamp = (v: number, [a, b]: [number, number]) => Math.max(a, Math.min(b, v));
/** Until a home or office has trips of its own, assume these (a decent, ordinary tower). */
export const USUAL_WAIT_S = 6;
export const USUAL_OVER_S = 8;

const COMMUTE = new Set<Purpose>(['arrive', 'leave', 'home', 'moveIn']);

/** Time a finished trip. */
export function measure(a: Agent, now: number): TripTime {
  let floors = 0;
  for (const l of a.legs) if (l.t !== 'walk') floors += Math.abs(l.to - l.from);
  const base = COMMUTE.has(a.purpose) ? BALANCE.TRAVEL_FAIR_S.commute : BALANCE.TRAVEL_FAIR_S.errand;
  return { wait: a.waited, travel: Math.max(0, now - a.startT - a.waited), fair: base + floors * BALANCE.TRAVEL_FAIR_PER_FLOOR_S };
}

/** Points on the "Lift waits" line for an (average) wait. */
export const waitPoints = (wait: number) => clamp(BALANCE.WAIT_LINE[1] - Math.max(0, wait - BALANCE.WAIT_FAIR_S) * BALANCE.WAIT_PTS_PER_S, BALANCE.WAIT_LINE);
/** Points on the "Travel time" line for trips taking this much longer than fair. */
export const travelPoints = (over: number) => clamp(BALANCE.TRAVEL_LINE[1] - Math.max(0, over) * BALANCE.TRAVEL_PTS_PER_S, BALANCE.TRAVEL_LINE);

/** One trip as a 0–100 score (visitors, hotel guests, a shop's customers, the mystery shopper). */
export function score(t: TripTime): number {
  return Math.max(0, Math.min(100, BALANCE.TRIP_SCORE_BASE + 2 * (waitPoints(t.wait) + travelPoints(t.travel - t.fair))));
}

/** A home or office remembers how its people's trips go (a running average). */
export function remember(r: Room, t: TripTime) {
  const k = BALANCE.TRIP_EMA;
  r.waitAvg = (r.waitAvg ?? USUAL_WAIT_S) + (t.wait - (r.waitAvg ?? USUAL_WAIT_S)) * k;
  r.travelOver = (r.travelOver ?? USUAL_OVER_S) + (t.travel - t.fair - (r.travelOver ?? USUAL_OVER_S)) * k;
}

/** Someone couldn't get where they were going at all: counts as a very long wait and trip. */
export function failed(r: Room) {
  remember(r, { wait: 40, travel: 80, fair: 20 });
}

/** The two satisfaction lines for a home or office. `usual`: ignore its own trips (a unit nobody has moved into yet). */
export function satLines(r: Room, usual = false): { label: string; value: number }[] {
  const wait = usual ? USUAL_WAIT_S : r.waitAvg ?? USUAL_WAIT_S;
  const over = usual ? USUAL_OVER_S : r.travelOver ?? USUAL_OVER_S;
  return [
    { label: `Lift waits: ${wait < 1 ? 'hardly any' : `${durationText(wait)} on average`}`, value: Math.round(waitPoints(wait)) },
    { label: over <= 0.5 ? 'Travel time: quick trips' : `Travel time: ${durationText(over)} longer than it should be`, value: Math.round(travelPoints(over)) },
  ];
}

/** A shop remembers how its customers' trips there went. */
export function rememberCustomer(r: Room, tripScore: number) {
  r.custMood = (r.custMood ?? 90) + (tripScore - (r.custMood ?? 90)) * BALANCE.TRIP_EMA;
}

/** Share of a happy customer's spending a customer makes after a trip with this score. */
export function spendShare(tripScore: number): number {
  return BALANCE.FED_UP_SPEND + (1 - BALANCE.FED_UP_SPEND) * Math.max(0, Math.min(100, tripScore)) / 100;
}
