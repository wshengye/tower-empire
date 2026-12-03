/**
 * Vitest setup: towers made in tests start in the sandbox (everything open, every system on), so each
 * test can build what it needs. Tests of levels and unlocks switch it off (`w.sandbox = false`).
 */
import { World } from './world';

World.sandboxDefault = true;
