// Monotonic animation time: pause does not accumulate hidden or disabled time.
export function createBackgroundClock() {
  let phase=0, previous=null;
  return {
    step(now) {
      if (!Number.isFinite(now)) return phase;
      if (previous !== null) phase += Math.max(0, now - previous);
      previous = previous === null ? now : Math.max(previous,now);
      return phase;
    },
    pause() { previous=null; return phase; },
    value() { return phase; }
  };
}
