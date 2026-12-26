export function parseUtcDate(ts) {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  const str = String(ts).trim();
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
  const normalized = hasTz ? str : `${str}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? new Date(str) : d;
}
