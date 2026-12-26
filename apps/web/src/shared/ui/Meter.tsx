/** A bar with its percentage. Past 100% it turns red and stays full. */
export function Meter({ value, label }: { value: number; label: string }) {
  const percent = Math.round(value * 10) / 10;
  return <span className={value > 100 ? 'meter over' : 'meter'}><i role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent)}><b style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></i><bdi>{percent}%</bdi></span>;
}
