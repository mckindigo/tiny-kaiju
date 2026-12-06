/* Tiny Kaiju — short procedural SFX via the Web Audio API. */
(function (global) {
  "use strict";

  let ctx = null;
  let muted = false;
  let unlocked = false;
  let master = null;

  function ac() {
    if (!ctx) {
      const C = global.AudioContext || global.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = 0.28;
      master.connect(ctx.destination);
    }
    return ctx;
  }

  function unlock() {
    const c = ac();
    if (!c) return;
    if (c.state === "suspended") c.resume();
    unlocked = true;
  }

  function setMuted(v) {
    muted = !!v;
    if (master) master.gain.value = muted ? 0 : 0.28;
  }

  function isMuted() {
    return muted;
  }

  function now() {
    return ac() ? ctx.currentTime : 0;
  }

  function tone({ type = "triangle", freq = 220, freq2 = null, dur = 0.15, gain = 0.3, attack = 0.005, decay = null, slide = null, filter = null, Q = 4 }) {
    if (muted) return;
    const c = ac();
    if (!c || !unlocked) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freq2 != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t0 + dur);
    } else if (slide) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t0 + dur);
    }
    let node = osc;
    if (filter) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(filter, t0);
      f.Q.value = Q;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(master);
    const dcy = decay == null ? dur * 0.85 : decay;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.01, dcy));
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.12, gain = 0.2, filter = 800, type = "lowpass", decay = null }) {
    if (muted) return;
    const c = ac();
    if (!c || !unlocked) return;
    const t0 = c.currentTime;
    const n = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = filter;
    const g = c.createGain();
    src.connect(f);
    f.connect(g);
    g.connect(master);
    const dcy = decay == null ? dur : decay;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dcy);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const SFX = {
    tap() {
      tone({ type: "square", freq: 420, freq2: 260, dur: 0.05, gain: 0.07 });
    },
    crack() {
      noise({ dur: 0.1, gain: 0.18, filter: 1800, type: "bandpass" });
      tone({ type: "triangle", freq: 320, freq2: 140, dur: 0.12, gain: 0.12 });
    },
    hatch() {
      tone({ type: "triangle", freq: 260, freq2: 520, dur: 0.22, gain: 0.22 });
      setTimeout(() => tone({ type: "triangle", freq: 390, freq2: 780, dur: 0.25, gain: 0.2 }), 80);
      setTimeout(() => tone({ type: "square", freq: 520, freq2: 1040, dur: 0.18, gain: 0.1 }), 160);
      setTimeout(() => SFX.roar("nature"), 200);
    },
    stomp(heavy) {
      noise({ dur: heavy ? 0.22 : 0.12, gain: heavy ? 0.32 : 0.2, filter: heavy ? 420 : 600, type: "lowpass" });
      tone({ type: "sine", freq: heavy ? 70 : 90, freq2: 40, dur: heavy ? 0.22 : 0.14, gain: heavy ? 0.4 : 0.28, filter: 300 });
    },
    collapse() {
      noise({ dur: 0.28, gain: 0.22, filter: 900, type: "lowpass" });
      tone({ type: "triangle", freq: 180, freq2: 55, dur: 0.2, gain: 0.12 });
    },
    coin() {
      tone({ type: "square", freq: 880, freq2: 1320, dur: 0.08, gain: 0.08 });
      tone({ type: "square", freq: 1320, freq2: 1760, dur: 0.1, gain: 0.06, attack: 0.03 });
    },
    buy() {
      tone({ type: "triangle", freq: 440, dur: 0.08, gain: 0.14 });
      tone({ type: "triangle", freq: 660, dur: 0.12, gain: 0.12, attack: 0.05 });
    },
    deny() {
      tone({ type: "square", freq: 180, freq2: 110, dur: 0.12, gain: 0.1 });
    },
    roar(path) {
      const base = path === "fire" ? 140 : path === "ice" ? 200 : path === "robo" ? 110 : 160;
      tone({ type: "sawtooth", freq: base, freq2: base * 0.45, dur: 0.45, gain: 0.16, filter: 900, Q: 2 });
      noise({ dur: 0.3, gain: 0.12, filter: 700, type: "lowpass" });
      if (path === "robo") {
        tone({ type: "square", freq: 220, freq2: 90, dur: 0.28, gain: 0.08 });
      }
    },
    eat() {
      tone({ type: "sine", freq: 220, freq2: 280, dur: 0.08, gain: 0.1 });
      setTimeout(() => tone({ type: "sine", freq: 200, freq2: 160, dur: 0.08, gain: 0.08 }), 70);
    },
    evolve() {
      [262, 330, 392, 524].forEach((f, i) => {
        setTimeout(() => tone({ type: "triangle", freq: f, dur: 0.28, gain: 0.16 }), i * 90);
      });
      setTimeout(() => SFX.roar("nature"), 280);
    },
    breath(path) {
      if (path === "fire") {
        noise({ dur: 0.4, gain: 0.22, filter: 1400, type: "highpass" });
        tone({ type: "sawtooth", freq: 180, freq2: 80, dur: 0.4, gain: 0.12, filter: 800 });
      } else if (path === "ice") {
        noise({ dur: 0.4, gain: 0.16, filter: 2200, type: "bandpass" });
        tone({ type: "sine", freq: 640, freq2: 240, dur: 0.4, gain: 0.12 });
      } else if (path === "robo") {
        tone({ type: "square", freq: 880, freq2: 220, dur: 0.22, gain: 0.1 });
        noise({ dur: 0.18, gain: 0.14, filter: 3000, type: "bandpass" });
      } else {
        tone({ type: "triangle", freq: 300, freq2: 140, dur: 0.3, gain: 0.14, filter: 1000 });
        noise({ dur: 0.25, gain: 0.1, filter: 1200, type: "bandpass" });
      }
    },
    migrate() {
      tone({ type: "triangle", freq: 392, dur: 0.12, gain: 0.14 });
      setTimeout(() => tone({ type: "triangle", freq: 523, dur: 0.18, gain: 0.14 }), 100);
    },
    prestige() {
      [262, 330, 392, 523, 659].forEach((f, i) => {
        setTimeout(() => tone({ type: "triangle", freq: f, dur: 0.3, gain: 0.14 }), i * 110);
      });
    },
    boom() {
      noise({ dur: 0.2, gain: 0.2, filter: 500, type: "lowpass" });
      tone({ type: "sine", freq: 90, freq2: 40, dur: 0.2, gain: 0.2 });
    },
  };

  global.TKAudio = { unlock, setMuted, isMuted, sfx: SFX };
})(window);
