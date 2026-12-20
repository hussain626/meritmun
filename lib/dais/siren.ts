/**
 * An air-raid style siren, made in the browser with the Web Audio API (no
 * sound file). Start it from a click: browsers only allow sound after one.
 */

let current: { ctx: AudioContext; stop: () => void } | null = null;

/** Rise and fall cycles; each is 2.4 s, so the default is about 7 s. */
const CYCLE_S = 2.4;

export function isSirenPlaying(): boolean {
  return current !== null;
}

export function stopSiren(): void {
  current?.stop();
}

/** Plays the siren. Calls onEnd when it finishes or is stopped. */
export function playSiren({ cycles = 3, onEnd }: { cycles?: number; onEnd?: () => void } = {}) {
  stopSiren();

  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;

  const ctx = new Ctx();
  const t0 = ctx.currentTime + 0.05;
  const end = t0 + cycles * CYCLE_S;

  // Two detuned oscillators through a low-pass filter give the horn its body.
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(0.22, t0 + 0.25);
  master.gain.setValueAtTime(0.22, end - 0.6);
  master.gain.linearRampToValueAtTime(0, end);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 2400;
  filter.Q.value = 0.7;

  filter.connect(master).connect(ctx.destination);

  const oscillators = [
    { type: "sawtooth" as OscillatorType, detune: 0, level: 0.55 },
    { type: "square" as OscillatorType, detune: 7, level: 0.25 },
  ].map(({ type, detune, level }) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.value = detune;
    const gain = ctx.createGain();
    gain.gain.value = level;
    osc.connect(gain).connect(filter);

    // Wail: rise from 520 Hz to 1250 Hz, then fall back, each cycle.
    osc.frequency.setValueAtTime(520, t0);
    for (let i = 0; i < cycles; i += 1) {
      const start = t0 + i * CYCLE_S;
      osc.frequency.linearRampToValueAtTime(1250, start + CYCLE_S * 0.55);
      osc.frequency.linearRampToValueAtTime(520, start + CYCLE_S);
    }
    osc.start(t0);
    osc.stop(end + 0.05);
    return osc;
  });

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    if (current?.ctx === ctx) current = null;
    void ctx.close().catch(() => undefined);
    onEnd?.();
  };

  oscillators[0].onended = finish;

  current = {
    ctx,
    stop: () => {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + 0.15);
      oscillators.forEach((osc) => osc.stop(now + 0.2));
      window.setTimeout(finish, 250);
    },
  };

  void ctx.resume();
}
