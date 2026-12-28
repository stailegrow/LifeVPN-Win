// One shared clock source: ObsidianBackground publishes at its existing
// capped frame rate; seasonal decorations have no timer or RAF of their own.
let latest = { phase:0, animated:false };
const listeners = new Set();
export function publishHolidayFrame(phase, animated) {
  latest = { phase, animated };
  for (const listener of listeners) listener(latest);
}
export function subscribeHolidayFrame(listener) {
  listeners.add(listener);
  listener(latest);
  return () => listeners.delete(listener);
}
