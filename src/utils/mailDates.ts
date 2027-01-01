const two = (n: number) => String(n).padStart(2, '0');

/** Time for today's emails, date and time for older ones, as on the website. */
export function formatMailDate(iso: string, always: 'short' | 'full' = 'short'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (always === 'short' && date.toDateString() === new Date().toDateString()) {
    return time;
  }
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} ${time}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
