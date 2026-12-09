// Slow-clock shim for recording smooth footage of the live demo without changing UltronView.
// Node:    SLOW_SERVER=1 SLOW_K=8 SLOW_T0=<epoch ms> node --import <this file> bin/avw.mjs serve ...
// Browser: clientShim(K, T0) is injected with Page.addScriptToEvaluateOnNewDocument.
// Both sides read time as T0 + (real - T0) / K, so server events and page animations stay in step
// while the recorder captures in real time; frames are mapped back to real speed afterwards.

export function clientShim(K, T0) {
  return `(() => {
  const K = ${Number(K)}, T0 = ${Number(T0)};
  const RealDate = Date, realNow = RealDate.now.bind(RealDate);
  const slowNow = () => T0 + (realNow() - T0) / K;
  class SlowDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(slowNow()); else super(...a); }
    static now() { return slowNow(); }
  }
  window.Date = SlowDate;
  const rPN = performance.now.bind(performance), P0 = rPN();
  performance.now = () => P0 + (rPN() - P0) / K;
  const rRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => rRAF((ts) => cb(P0 + (ts - P0) / K));
  const rST = window.setTimeout.bind(window), rSI = window.setInterval.bind(window);
  window.setTimeout = (fn, ms = 0, ...a) => rST(fn, (Number(ms) || 0) * K, ...a);
  window.setInterval = (fn, ms = 0, ...a) => rSI(fn, (Number(ms) || 0) * K, ...a);
})();`;
}

if (typeof process !== "undefined" && process.env.SLOW_SERVER === "1" && !globalThis.__slowClock) {
  globalThis.__slowClock = true;
  const K = Number(process.env.SLOW_K);
  const RealDate = Date;
  const realNow = RealDate.now.bind(RealDate);
  const T0 = Number(process.env.SLOW_T0) || realNow();
  const slowNow = () => T0 + (realNow() - T0) / K;
  class SlowDate extends RealDate {
    constructor(...a) {
      if (a.length === 0) super(slowNow());
      else super(...a);
    }
    static now() {
      return slowNow();
    }
  }
  globalThis.Date = SlowDate;
  const rST = globalThis.setTimeout;
  const rSI = globalThis.setInterval;
  globalThis.setTimeout = (fn, ms = 0, ...a) => rST(fn, (Number(ms) || 0) * K, ...a);
  globalThis.setInterval = (fn, ms = 0, ...a) => rSI(fn, (Number(ms) || 0) * K, ...a);
  const rPN = performance.now.bind(performance);
  const P0 = rPN();
  performance.now = () => P0 + (rPN() - P0) / K;
}
