const whole = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
export const n = (value: number) => whole.format(value);
/** One decimal for small values only, where it still means something. */
export const nd = (value: number) => (Math.abs(value) < 100 ? decimal : whole).format(value);
export const many = (count: number, one: string, more: string) => `${n(count)} ${count === 1 ? one : more}`;
export const day = (time: number) => new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "Europe/Berlin" }).format(time);
export const clock = (time: number) => new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }).format(time);
/** Time since the start of the season, e.g. "4 Std. 29 Min." or "6 Tage 23 Std.". */
export function since(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60000)), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  if (days) return `${days} ${days === 1 ? "Tag" : "Tage"} ${hours % 24} Std.`;
  return hours ? `${hours} Std. ${minutes % 60} Min.` : `${minutes} Min.`;
}
/** Playtime as number and unit; short visits count in minutes. */
export const playtime = (hours: number): [value: number, unit: string] => {
  const minutes = Math.round(hours * 60);
  return hours >= 1 ? [hours, hours === 1 ? "Stunde" : "Stunden"] : [minutes, minutes === 1 ? "Minute" : "Minuten"];
};
export const wrappedHref = (name: string) => `/stats/wrapped/${encodeURIComponent(name)}`;
