/**
 * Vitest setup: towers made in tests start in the sandbox (everything open, every system on), so each
 * test can build what it needs. Tests of levels and unlocks switch it off (`w.sandbox = false`).
 * Seasons start switched off so their demand and weather don't shift other tests' numbers; the season
 * tests switch them on (`w.seasonsOn = true`).
 */
import { World } from './world';

World.sandboxDefault = true;
World.seasonsDefault = false;
