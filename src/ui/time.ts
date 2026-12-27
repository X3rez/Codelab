const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const absolute = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const MINUTE = 60_000;

/** "just now", "5 minutes ago", "yesterday", and a date after a week. */
export function when(time: number, now = Date.now()): string {
  const elapsed = now - time;
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < 60 * MINUTE) return relative.format(-Math.floor(elapsed / MINUTE), 'minute');
  if (elapsed < 24 * 60 * MINUTE) return relative.format(-Math.floor(elapsed / (60 * MINUTE)), 'hour');
  const days = Math.floor(elapsed / (24 * 60 * MINUTE));
  return days < 7 ? relative.format(-days, 'day') : absolute.format(time);
}
