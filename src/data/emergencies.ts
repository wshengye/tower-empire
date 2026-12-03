/**
 * EMERGENCIES — fires, stuck lifts, burst pipes, power cuts, trouble at the bar and someone collapsing.
 *
 * Every week or so something goes wrong. A card pauses the game and asks what to do; then it
 * plays out live on the tower: flames, water, a jammed lift or dark floors, and the people you
 * sent walking in to deal with it. Afterwards a message says how it went and what it cost.
 *
 * WHO CAN HELP
 *   • Call-out services (fire brigade, lift engineer, plumber, electrician, security firm) always
 *     come, for a fee, after a drive across town (`driveMin`).
 *   • Your own team, if you've built a Maintenance Room (pipes, lifts, power), a Security Office or
 *     Security HQ (fires, trouble) or a Medical Bay (someone collapsing). They're already in the building, so they get there sooner, and they're
 *     free (their pay is in the room's daily upkeep). These rooms help but are never needed:
 *     their option only shows on the card when you have the room.
 *   • Free options (sprinklers, waiting it out, asking the staff) cost nothing up front but leave
 *     more to luck, and a problem left running does more damage.
 *
 * DAMAGE: while a fire, leak or brawl goes on, its repair bill grows (`damagePerHour`); you pay
 * it when it's over. Money is written for a tower earning $3,000 a day and scaled to yours, like
 * event money (see events.ts). Nothing here can demolish a room or take a star away.
 *
 * TIMES are in game minutes, as [shortest, longest] (random in between).
 *
 * TEXT: {place} = where it is (e.g. "the Café on 3F"), {Place} to start a sentence, {crew} = who
 * dealt with it (e.g. "the fire brigade"), {Crew} to start a sentence.
 */
import type { RoomKind } from './rooms';

export const EMERGENCY = {
  /** Days between emergencies (random in between). Separate from event cards. */
  EVERY_DAYS: [6, 11] as [number, number],
  /** The first one comes no sooner than this many days into a new tower. */
  FIRST_DAYS: 5,
  /** If a crew hasn't reached the spot this many minutes after they were due, they get there anyway. */
  LATE_MIN: 90,
  /** Lifts crawl at this share of their normal speed in a power cut (backup batteries). */
  POWER_CUT_LIFT_SPEED: 0.35,
  /** Route planning treats a lift bank with no working car as this slow to arrive (sim seconds), so people take the stairs if there are any. */
  BROKEN_BANK_WAIT_S: 300,
};

export type CrisisKind = 'fire' | 'lift' | 'pipe' | 'power' | 'trouble' | 'collapse';

/** The power cut card's {cause} and {lifts}: what tripped, and whether a Backup Generator kept the lifts going. */
export const POWER_CUT_TEXT = {
  fault: 'The power\'s gone out across the tower: a fault in the main switchboard.',
  overload: 'The power\'s gone out across the tower: it was drawing more than its supply could give, and the main breaker tripped.',
  crawl: 'Lifts are crawling on backup batteries.',
  backedAll: 'Your Backup Generator kicked in, so every lift is still running at full speed.',
  backedSome: 'Your Backup Generator kicked in: {n} of {m} lifts are still running at full speed; the rest are crawling on batteries.',
};

export type Crew = 'brigade' | 'liftEngineer' | 'plumber' | 'electrician' | 'guards' | 'police' | 'ambulance' | 'maintenance' | 'security' | 'medics';

export interface CrewDef {
  /** As it reads in a sentence: "the fire brigade". */
  name: string;
  /** Shirt and trouser colours of their uniform. */
  uniform: string;
  trousers: string;
  /** How many come. */
  size: number;
  /** Call-out services: game minutes to drive here. */
  driveMin?: [number, number];
  /** Your own team: the room they work from (and must exist for the option to show). */
  room?: RoomKind;
}

export const CREWS: Record<Crew, CrewDef> = {
  brigade:      { name: 'the fire brigade', uniform: '#b3261e', trousers: '#2b2620', size: 3, driveMin: [8, 14] },
  liftEngineer: { name: 'the lift engineer', uniform: '#e07a1f', trousers: '#2a2d33', size: 1, driveMin: [25, 40] },
  plumber:      { name: 'the plumber', uniform: '#2f6fd0', trousers: '#2a2d33', size: 1, driveMin: [20, 35] },
  electrician:  { name: 'the electrician', uniform: '#f2c12e', trousers: '#2a2d33', size: 1, driveMin: [20, 35] },
  guards:       { name: 'the security firm', uniform: '#26272b', trousers: '#16171a', size: 2, driveMin: [10, 20] },
  police:       { name: 'the police', uniform: '#14306b', trousers: '#101a33', size: 2, driveMin: [30, 60] },
  ambulance:    { name: 'the ambulance crew', uniform: '#2f7a4a', trousers: '#1d3326', size: 2, driveMin: [15, 25] },
  maintenance:  { name: 'your maintenance crew', uniform: '#e8892a', trousers: '#3a4250', size: 2, room: 'maintenance' },
  security:     { name: 'your security team', uniform: '#1f2a44', trousers: '#15192a', size: 2, room: 'security' },
  medics:       { name: 'your medics', uniform: '#e9eef2', trousers: '#2b4a6e', size: 2, room: 'medicalBay' },
};

export interface CrisisOutcome {
  /** Relative chance (outcomes of an option are weighed against each other). */
  chance: number;
  /** Nobody fixes it: it ends by itself after this many minutes… */
  selfMin?: [number, number];
  /** …or the crew (or the wait) can't sort it, and this service gets called in after all (at its full fee). */
  escalate?: Crew;
  /** Multiplies the repair bill (sprinkler water does extra damage, say). */
  damage?: number;
  /** Reputation change once it's over. */
  rep?: number;
  /** The message afterwards. */
  text: string;
}

export interface Response {
  label: string;
  hint: string;
  /** Who goes. None: nobody (it's down to luck). */
  crew?: Crew;
  /** Minutes the crew needs once they're there. */
  workMin?: [number, number];
  /** Call-out fee, paid when you choose (scaled). Your own teams are free. */
  cost?: number;
  outcomes: CrisisOutcome[];
}

export interface EmergencyDef {
  id: CrisisKind;
  emoji: string;
  title: string;
  /** The card. Lifts also get a sentence about who's trapped. */
  text: string;
  /** How often it's picked, compared with the others that fit the tower. */
  weight: number;
  /**
   * What it happens to: a food venue's kitchen, a unit (home, office or venue), a lift with at
   * least 3 stops, the whole tower, a bar/restaurant that's open now, or somewhere people gather
   * ('public': a busy venue, the lobby, a sky lobby, or by a lift; the card's {at} says which).
   */
  where: 'kitchen' | 'unit' | 'lift' | 'tower' | 'nightlife' | 'public';
  /** Only between these hours. */
  hours: [number, number];
  /** The tower needs at least this much for it to happen. */
  min?: { tenants?: number; floors?: number };
  /** While it lasts. */
  hazard: {
    /** The room shuts (customers sent away). A power cut shuts every shop and venue. */
    closes?: boolean;
    /** Happiness change while it lasts: the room itself, its neighbours (same floor and the floors either side), every home and office. */
    sat?: number;
    neighbours?: number;
    everyone?: number;
    /** Customers at the venue (−0.9 = 90% fewer). */
    customers?: number;
    /** Repair bill per game hour it lasts (scaled). */
    damagePerHour?: number;
    /** Dirt added to the room per game hour. */
    dirtPerHour?: number;
  };
  /** Afterwards: hours the room stays shut to clean up, and a happiness dip for the room. */
  after?: { closedHours?: number; sat?: number; satDays?: number };
  responses: Response[];
}

export const EMERGENCY_DEFS: EmergencyDef[] = [
  {
    id: 'fire', emoji: '🔥', title: 'Fire!', where: 'kitchen', hours: [8, 23], weight: 1,
    text: 'A fire has broken out in the kitchen of {place}! Customers are hurrying out and smoke is drifting into the floors around it.',
    hazard: { closes: true, neighbours: -10, damagePerHour: 700, dirtPerHour: 40 },
    after: { closedHours: 4 },
    responses: [
      {
        label: 'Call the fire brigade', hint: 'They\'ll be here in about 10 minutes and know exactly what to do. There\'s a call-out charge.',
        crew: 'brigade', workMin: [15, 25], cost: 300,
        outcomes: [{ chance: 1, rep: 1, text: '{Crew} had the fire out in no time. Tenants were impressed by how quickly it was handled.' }],
      },
      {
        label: 'Send your security team', hint: 'They\'re in the building and trained with extinguishers. A big fire may still need the brigade.',
        crew: 'security', workMin: [10, 20],
        outcomes: [
          { chance: 4, rep: 1, text: '{Crew} put it out with extinguishers before it could spread.' },
          { chance: 1, escalate: 'brigade', text: 'It was too big for extinguishers. {Crew} kept it back until the fire brigade arrived and finished the job.' },
        ],
      },
      {
        label: 'Let the sprinklers handle it', hint: 'Free, but slow, and water does damage too. Sprinklers don\'t always win.',
        outcomes: [
          { chance: 2, selfMin: [50, 90], damage: 1.6, text: 'The sprinklers put it out in the end, but soaked the place.' },
          { chance: 1, selfMin: [45, 70], escalate: 'brigade', damage: 1.6, rep: -2, text: 'The sprinklers couldn\'t keep up, and someone called the fire brigade anyway. People are talking about the smoke.' },
        ],
      },
    ],
  },
  {
    id: 'lift', emoji: '🛗', title: 'Lift stuck', where: 'lift', hours: [6, 24], weight: 1.2,
    text: 'A lift car has jammed {where}.',
    hazard: {},
    responses: [
      {
        label: 'Call the lift engineer', hint: 'The lift company sends someone in half an hour or so. Reliable, not cheap.',
        crew: 'liftEngineer', workMin: [15, 25], cost: 250,
        outcomes: [{ chance: 1, text: '{Crew} freed the car and gave it a once-over.' }],
      },
      {
        label: 'Send your maintenance crew', hint: 'They can be there in minutes. Some faults need a part only the lift company has.',
        crew: 'maintenance', workMin: [20, 35],
        outcomes: [
          { chance: 4, text: '{Crew} got it moving again.' },
          { chance: 1, escalate: 'liftEngineer', text: 'It needed a part only the lift company carries, so the lift engineer came out to finish the job.' },
        ],
      },
      {
        label: 'Wait for it to reset', hint: 'Free. Lifts usually reset themselves… eventually. Anyone inside has to sit it out.',
        outcomes: [
          { chance: 3, selfMin: [40, 90], text: 'The lift reset itself and carried on.' },
          { chance: 2, selfMin: [120, 200], rep: -2, text: 'It took hours to come back on its own. People will remember being stuck.' },
        ],
      },
    ],
  },
  {
    id: 'pipe', emoji: '💧', title: 'Burst pipe', where: 'unit', hours: [0, 24], weight: 1.2,
    text: 'A pipe has burst in {place}! Water is pouring through the ceiling.',
    hazard: { closes: true, sat: -15, damagePerHour: 450, dirtPerHour: 30 },
    after: { closedHours: 1, sat: -5, satDays: 1 },
    responses: [
      {
        label: 'Call an emergency plumber', hint: 'Here in about half an hour, at emergency rates.',
        crew: 'plumber', workMin: [20, 35], cost: 200,
        outcomes: [{ chance: 1, text: '{Crew} replaced the burst section and mopped up.' }],
      },
      {
        label: 'Send your maintenance crew', hint: 'They\'re in the building and can shut it off fast.',
        crew: 'maintenance', workMin: [25, 40],
        outcomes: [{ chance: 1, text: '{Crew} shut off the water and patched the pipe.' }],
      },
      {
        label: 'Put buckets out and wait', hint: 'Free. Leaks sometimes ease off by themselves; sometimes they get worse.',
        outcomes: [
          { chance: 1, selfMin: [60, 120], text: 'The leak eased to a drip and stopped. A damp patch is all that\'s left.' },
          { chance: 1, selfMin: [60, 100], escalate: 'plumber', damage: 1.3, rep: -1, text: 'It got worse, not better, and you had to get an emergency plumber in anyway.' },
        ],
      },
    ],
  },
  {
    id: 'power', emoji: '⚡', title: 'Power cut', where: 'tower', hours: [7, 22], weight: 0.8, min: { tenants: 6 },
    text: '{cause} Shops and venues have shut, and the lights are on emergency power. {lifts}',
    hazard: { closes: true, everyone: -10 },
    responses: [
      {
        label: 'Call an emergency electrician', hint: 'Here in about half an hour. They\'ll find the fault fast.',
        crew: 'electrician', workMin: [15, 25], cost: 250,
        outcomes: [{ chance: 1, text: '{Crew} replaced a burnt-out breaker and the lights came back on.' }],
      },
      {
        label: 'Send your maintenance crew', hint: 'They know the switchboard. A bad fault may need an electrician.',
        crew: 'maintenance', workMin: [20, 30],
        outcomes: [
          { chance: 5, text: '{Crew} reset the switchboard and got the power back.' },
          { chance: 1, escalate: 'electrician', text: 'The fault was beyond a reset, so an electrician came in to replace the part.' },
        ],
      },
      {
        label: 'Wait for the power company', hint: 'Free, but nobody knows how long they\'ll take.',
        outcomes: [
          { chance: 3, selfMin: [90, 150], text: 'The power company found the fault and the lights came back on.' },
          { chance: 2, selfMin: [180, 300], rep: -2, text: 'The power company took their time. The tower was dark for hours.' },
        ],
      },
    ],
  },
  {
    id: 'collapse', emoji: '🚑', title: 'Someone collapsed', where: 'public', hours: [7, 23], weight: 0.9, min: { tenants: 4 },
    text: 'Someone has collapsed {at}. A small crowd has gathered and people are asking whether anyone has called for help.',
    hazard: { sat: -4, neighbours: -2, customers: -0.5 },
    responses: [
      {
        label: 'Send your medics', hint: 'They\'re in the building with a defibrillator. Usually all that\'s needed.',
        crew: 'medics', workMin: [10, 20],
        outcomes: [
          { chance: 4, rep: 1, text: '{Crew} were there in minutes. A faint: a glass of water, a sit-down, and they walked home.' },
          { chance: 1, escalate: 'ambulance', text: '{Crew} kept them stable and called an ambulance to take them to hospital, to be safe.' },
        ],
      },
      {
        label: 'Call an ambulance', hint: 'Free, but it has to come across town.',
        crew: 'ambulance', workMin: [15, 25],
        outcomes: [
          { chance: 3, text: '{Crew} checked them over and took them to hospital. They\'ll be fine.' },
          { chance: 1, rep: -2, text: '{Crew} took them to hospital. People noticed how long it took: why doesn\'t a tower this size have medics?' },
        ],
      },
      {
        label: 'Ask if anyone\'s a doctor', hint: 'Free. Someone might step in, or nobody will.',
        outcomes: [
          { chance: 1, selfMin: [20, 40], text: 'A doctor picking up a coffee stepped in and sat with them until they felt better.' },
          { chance: 2, selfMin: [20, 40], escalate: 'ambulance', rep: -2, text: 'Nobody came forward, and in the end someone called an ambulance after a long wait.' },
        ],
      },
    ],
  },
  {
    id: 'trouble', emoji: '📣', title: 'Trouble at the bar', where: 'nightlife', hours: [18, 24], weight: 0.8,
    text: 'A rowdy group at {place} is shouting, knocking chairs over and scaring the other customers off.',
    hazard: { customers: -0.9, neighbours: -6, damagePerHour: 250 },
    responses: [
      {
        label: 'Hire a security firm', hint: 'Guards in about 15 minutes, who\'ll show the group out.',
        crew: 'guards', workMin: [5, 10], cost: 150,
        outcomes: [{ chance: 1, text: '{Crew} showed the group out. The evening carried on.' }],
      },
      {
        label: 'Send your security team', hint: 'They can be there in minutes.',
        crew: 'security', workMin: [5, 10],
        outcomes: [{ chance: 1, rep: 1, text: '{Crew} calmly walked the group out. Customers noticed.' }],
      },
      {
        label: 'Call the police', hint: 'Free, but they\'ll take a while to get here.',
        crew: 'police', workMin: [5, 10],
        outcomes: [{ chance: 1, text: '{Crew} arrived and took the group away.' }],
      },
      {
        label: 'Ask the staff to calm them down', hint: 'Free, and it might just work. Or it might not.',
        outcomes: [
          { chance: 11, selfMin: [10, 20], text: 'The staff calmed them down with a round of water and a quiet word.' },
          { chance: 9, selfMin: [20, 30], escalate: 'police', damage: 1.5, rep: -1, text: 'It turned into a scuffle and broken glasses. The police came and took them away.' },
        ],
      },
    ],
  },
];
