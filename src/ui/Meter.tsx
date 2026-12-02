/** A 0–100 meter coloured bad / mid / good. */
export function Bar({ value, label }: { value: number; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const hue = v < 35 ? 'bad' : v < 60 ? 'mid' : 'good';
  return (
    <div class="meter" role="meter" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div class={`fill ${hue}`} style={{ width: `${v}%` }} />
      <span>{Math.round(v)}</span>
    </div>
  );
}
