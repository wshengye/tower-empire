/** Binary min-heap keyed by a number. Used for the event queue and route search. */
export class MinHeap<T> {
  private keys: number[] = [];
  private vals: T[] = [];
  get size() { return this.keys.length; }
  clear() { this.keys.length = 0; this.vals.length = 0; }
  peekKey(): number { return this.keys.length ? this.keys[0] : Infinity; }
  push(key: number, val: T) {
    const k = this.keys, v = this.vals;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop(): T | undefined {
    const k = this.keys, v = this.vals;
    if (!k.length) return undefined;
    const top = v[0];
    const lk = k.pop()!, lv = v.pop()!;
    const n = k.length;
    if (n) {
      let i = 0;
      while (true) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}
