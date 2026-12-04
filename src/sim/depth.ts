/**
 * Building depth: which rows of the shaft a lift bank stands in, and where each of its cars is.
 * The numbers (3 rows, how deep each is) are DEPTH in data/transport.ts.
 *
 * Row 0 is at the front (by the landing doors), row 2 at the back. A bank's cars fill its rows front
 * to back, then the next shaft along: with 2 rows, car 1 is behind car 0 and car 2 starts the
 * second shaft.
 */
import { DEPTH, TRANSPORT, sharesDepth } from '../data/transport';
import type { Transport } from './types';

/** The row a bank starts in (0 = front). Stairs, escalators and maglevs start at the front. */
export const firstRow = (tr: Transport): number => (sharesDepth(TRANSPORT[tr.kind]) ? Math.max(0, Math.min(DEPTH.ROWS - 1, tr.z0 ?? 0)) : 0);

/** The most rows a bank could use, starting where it does. */
export const maxRows = (tr: Transport): number => DEPTH.ROWS - firstRow(tr);

/** How deep the bank is set to stand (1–3; old saves 1). */
export const depthSetting = (tr: Transport): number => Math.max(1, Math.min(tr.rows ?? 1, maxRows(tr)));

/** Rows its cars stand in now: the depth setting, but never more than it has cars. Stairs and maglevs take the whole depth. */
export function rowsUsed(tr: Transport): number {
  if (!sharesDepth(TRANSPORT[tr.kind])) return DEPTH.ROWS;
  return Math.max(1, Math.min(depthSetting(tr), tr.cars));
}

/** Car i's shaft (0 = leftmost) and row (0 = front). */
export function carSlot(tr: Transport, i: number): { col: number; row: number } {
  const n = rowsUsed(tr);
  return { col: Math.floor(i / n), row: firstRow(tr) + (i % n) };
}

/** Shafts (columns) the bank takes. */
export const columns = (tr: Transport): number => (sharesDepth(TRANSPORT[tr.kind]) ? Math.ceil(tr.cars / rowsUsed(tr)) : 1);

/** z of the front of a car standing in this row (the shaft's front is z = 0; the tower goes back to −8). */
export const rowFrontZ = (row: number): number => -(DEPTH.FRONT_GAP_M + row * DEPTH.ROW_M);

/** Do rows [a0, a0 + an) and [b0, b0 + bn) overlap? */
export const rowsOverlap = (a0: number, an: number, b0: number, bn: number): boolean => a0 < b0 + bn && b0 < a0 + an;

/** Where in the depth a row sits, in words. */
export const rowName = (row: number): string => (row <= 0 ? 'front' : row >= DEPTH.ROWS - 1 ? 'back' : 'middle');
