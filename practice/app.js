// Classic voice-class patterns, written in C.
// Descending 5 is 5–4–3–2–1: G–F–E–D–C, sol–fa–mi–re–do.
// https://courses.lumenlearning.com/atd-monroecc-voiceclass/chapter/basics-of-singing-2-warmups-and-practice-technique/
const EXERCISES = [
  {
    id: "sustain",
    name: "Sustain",
    detail: "Hold G on oo",
    syllable: "oo",
    offsets: [7],
    solfege: ["sol"],
    holdBeats: 4,
  },
  {
    id: "down5",
    name: "Descending 5",
    detail: "G–F–E–D–C · sol–fa–mi–re–do",
    syllable: "na",
    offsets: [7, 5, 4, 2, 0],
    solfege: ["sol", "fa", "mi", "re", "do"],
  },
  {
    id: "down8",
    name: "Descending scale",
    detail: "C–B–A–G–F–E–D–C",
    syllable: "na",
    offsets: [12, 11, 9, 7, 5, 4, 2, 0],
    solfege: ["do", "ti", "la", "sol", "fa", "mi", "re", "do"],
  },
  {
    id: "up5",
    name: "Ascending 5",
    detail: "C–D–E–F–G · do–re–mi–fa–sol",
    syllable: "na",
    offsets: [0, 2, 4, 5, 7],
    solfege: ["do", "re", "mi", "fa", "sol"],
  },
  {
    id: "updown",
    name: "Up and down",
    detail: "C–D–E–F–G–F–E–D–C",
    syllable: "na",
    offsets: [0, 2, 4, 5, 7, 5, 4, 2, 0],
    solfege: ["do", "re", "mi", "fa", "sol", "fa", "mi", "re", "do"],
  },
  {
    id: "up8",
    name: "Ascending scale",
    detail: "C–D–E–F–G–A–B–C",
    syllable: "na",
    offsets: [0, 2, 4, 5, 7, 9, 11, 12],
    solfege: ["do", "re", "mi", "fa", "sol", "la", "ti", "do"],
  },
  {
    id: "arpeggio",
    name: "Arpeggio",
    detail: "C–E–G–C–G–E–C · do–mi–sol–do",
    syllable: "nah",
    offsets: [0, 4, 7, 12, 7, 4, 0],
    solfege: ["do", "mi", "sol", "do", "sol", "mi", "do"],
  },
];

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BASE = 60;
const CLIMB_TOP = 7;

const els = {
  exercises: document.querySelector("#exercises"),
  kicker: document.querySelector("#stage-kicker"),
  vowel: document.querySelector("#vowel-display"),
  pitch: document.querySelector("#pitch-display"),
  phrase: document.querySelector("#phrase"),
  piano: document.querySelector("#piano"),
  play: document.querySelector("#play"),
  answer: document.querySelector("#answer"),
  stop: document.querySelector("#stop"),
  vowelSelect: document.querySelector("#vowel"),
  tempo: document.querySelector("#tempo"),
  tempoReadout: document.querySelector("#tempo-readout"),
  keyName: document.querySelector("#key-name"),
  keyDown: document.querySelector("#key-down"),
  keyUp: document.querySelector("#key-up"),
  climb: document.querySelector("#climb"),
  timer: document.querySelector("#timer"),
  timerReadout: document.querySelector("#timer-readout"),
  timerNote: document.querySelector("#timer-note"),
};

const state = {
  exerciseId: "down5",
  transpose: 0,
  vowel: "na",
  tempo: 60,
  climb: true,
  runId: 0,
  playing: false,
  timers: [],
  voices: [],
  audio: null,
  startedAt: null,
  clock: null,
};

function exercise() {
  return EXERCISES.find((item) => item.id === state.exerciseId);
}

function midis() {
  return exercise().offsets.map((offset) => BASE + offset + state.transpose);
}

function noteName(midi, withOctave) {
  const name = NAMES[((midi % 12) + 12) % 12];
  if (!withOctave) return name;
  return name + (Math.floor(midi / 12) - 1);
}

function freq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

// Salamander Grand Piano, recorded from a Yamaha C5 by Alexander Holm (CC BY 3.0).
// Samples are a minor third apart. Nearby notes use the closest recording,
// slowed or sped by the exact semitone ratio, then corrected to A440.
const SAMPLE_MIDIS = [48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84];
const piano = {
  buffers: new Map(),
  correction: new Map(),
  ready: null,
};

function beat() {
  return 60 / state.tempo;
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem("singing-warmup") || "{}");
    if (EXERCISES.some((item) => item.id === saved.exerciseId)) state.exerciseId = saved.exerciseId;
    if (Number.isFinite(saved.transpose)) state.transpose = Math.max(-12, Math.min(12, saved.transpose));
    if (typeof saved.vowel === "string") state.vowel = saved.vowel;
    if (Number.isFinite(saved.tempo)) state.tempo = saved.tempo;
    if (typeof saved.climb === "boolean") state.climb = saved.climb;
  } catch {
    /* keep defaults */
  }
}

function save() {
  localStorage.setItem(
    "singing-warmup",
    JSON.stringify({
      exerciseId: state.exerciseId,
      transpose: state.transpose,
      vowel: state.vowel,
      tempo: state.tempo,
      climb: state.climb,
    }),
  );
}

function renderExercises() {
  els.exercises.replaceChildren(
    ...EXERCISES.map((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.name;
      button.setAttribute("aria-pressed", String(item.id === state.exerciseId));
      button.addEventListener("click", () => {
        if (state.playing) stop();
        state.exerciseId = item.id;
        state.transpose = 0;
        state.vowel = item.syllable;
        save();
        render();
      });
      return button;
    }),
  );
}

function renderPhrase(activeIndex) {
  const notes = midis();
  els.phrase.replaceChildren(
    ...notes.map((midi, index) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = noteName(midi, false);
      li.append(name);
      const degree = exercise().solfege[index];
      if (degree) {
        const sol = document.createElement("small");
        sol.textContent = degree;
        li.append(sol);
      }
      if (index === activeIndex) li.classList.add("on");
      return li;
    }),
  );
}

function pianoBounds(notes) {
  const min = Math.min(...notes);
  const max = Math.max(...notes);
  const start = min - (((min % 12) + 12) % 12);
  let end = max;
  const remainder = ((max % 12) + 12) % 12;
  if (remainder !== 0) end = max + (12 - remainder);
  return [Math.min(start, min), Math.max(end, max)];
}

function renderPiano(activeMidi) {
  const notes = midis();
  const [start, end] = pianoBounds(notes);
  const whites = [];
  for (let midi = start; midi <= end; midi += 1) {
    if (![1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12)) whites.push(midi);
  }
  els.piano.replaceChildren();
  els.piano.style.setProperty("--whites", String(whites.length));
  whites.forEach((midi) => {
    els.piano.append(keyButton(midi, "white", midi === activeMidi));
  });
  whites.forEach((midi, index) => {
    const black = midi + 1;
    if (black > end || ![1, 3, 6, 8, 10].includes(black % 12)) return;
    const button = keyButton(black, "black", black === activeMidi);
    button.style.left = `${((index + 1) / whites.length) * 100}%`;
    els.piano.append(button);
  });
}

function keyButton(midi, kind, on) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `key ${kind}${on ? " on" : ""}`;
  button.dataset.midi = String(midi);
  button.setAttribute("aria-label", noteName(midi, true));
  const label = document.createElement("span");
  label.textContent = noteName(midi, false);
  button.append(label);
  button.addEventListener("click", async () => {
    if (state.playing) return;
    const ctx = await audio();
    await loadPiano(ctx);
    if (state.playing) return;
    const when = ctx.currentTime + 0.02;
    strike(ctx, midi, when, 1.1);
    renderPiano(midi);
    els.pitch.textContent = noteName(midi, true);
  });
  return button;
}

function render(activeIndex = -1) {
  const current = exercise();
  const notes = midis();
  const active = activeIndex >= 0 ? notes[activeIndex] : null;
  els.vowel.textContent = state.vowel;
  els.vowelSelect.value = state.vowel;
  els.tempo.value = String(state.tempo);
  els.tempoReadout.textContent = String(state.tempo);
  els.keyName.textContent = noteName(BASE + state.transpose, false);
  els.climb.checked = state.climb;
  els.play.disabled = state.playing;
  els.answer.disabled = state.playing;
  els.stop.disabled = !state.playing;
  if (!state.playing && activeIndex < 0) {
    els.kicker.textContent = `${current.name} · ${current.detail}`;
    els.pitch.textContent = "—";
  }
  renderExercises();
  renderPhrase(activeIndex);
  renderPiano(active);
}

function audio() {
  if (!state.audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    state.audio = new Ctx();
  }
  if (state.audio.state === "suspended") return state.audio.resume().then(() => state.audio);
  return Promise.resolve(state.audio);
}

function sampleName(midi) {
  const names = ["C", "Cs", "D", "Ds", "E", "F", "Fs", "G", "Gs", "A", "As", "B"];
  return `${names[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

function nearestSample(midi) {
  return SAMPLE_MIDIS.reduce((best, note) => (Math.abs(note - midi) < Math.abs(best - midi) ? note : best));
}

function tonePower(data, sampleRate, frequency, start, length) {
  const w = (2 * Math.PI * frequency) / sampleRate;
  let re = 0;
  let im = 0;
  for (let i = 0; i < length; i += 1) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1));
    const sample = data[start + i] * window;
    re += sample * Math.cos(w * i);
    im -= sample * Math.sin(w * i);
  }
  return re * re + im * im;
}

function centsOff(buffer, targetHz) {
  const data = buffer.getChannelData(0);
  const rate = buffer.sampleRate;
  const start = Math.floor(rate * 0.08);
  const length = 8192;
  if (start + length >= data.length) return 0;
  let best = -1;
  let at = 0;
  for (let cents = -30; cents <= 30; cents += 0.5) {
    const power = tonePower(data, rate, targetHz * 2 ** (cents / 1200), start, length);
    if (power > best) {
      best = power;
      at = cents;
    }
  }
  return Math.abs(at) > 15 ? 0 : at;
}

async function loadPiano(ctx) {
  if (!piano.ready) {
    els.play.textContent = "Loading piano";
    piano.ready = Promise.all(
      SAMPLE_MIDIS.map(async (midi) => {
        const response = await fetch(`piano/${sampleName(midi)}.mp3`);
        if (!response.ok) throw new Error(sampleName(midi));
        const decoded = await ctx.decodeAudioData(await response.arrayBuffer());
        piano.buffers.set(midi, decoded);
        piano.correction.set(midi, centsOff(decoded, freq(midi)));
      }),
    )
      .catch(() => {
        piano.buffers.clear();
        els.kicker.textContent = "The piano recordings didn't load.";
      })
      .finally(() => {
        if (!state.playing) els.play.textContent = "Play with piano";
      });
  }
  await piano.ready;
}

function strike(ctx, midi, when, duration) {
  const sampleMidi = nearestSample(midi);
  const buffer = piano.buffers.get(sampleMidi);
  if (!buffer) {
    strikeFallback(ctx, midi, when, duration);
    return;
  }
  const correction = piano.correction.get(sampleMidi) || 0;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.setValueAtTime(2 ** ((midi - sampleMidi) / 12 - correction / 1200), when);
  const gain = ctx.createGain();
  const releaseAt = when + Math.max(0.12, duration);
  gain.gain.setValueAtTime(1.35, when);
  gain.gain.setValueAtTime(1.35, releaseAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, releaseAt + 0.6);
  source.connect(gain);
  gain.connect(ctx.destination);
  source.start(when, 0);
  source.stop(releaseAt + 0.65);
  state.voices.push(source);
}

function strikeFallback(ctx, midi, when, duration) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq(midi), when);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(0.2, when + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(when);
  osc.stop(when + duration + 0.02);
  state.voices.push(osc);
}

function later(ms, fn, runId) {
  const id = setTimeout(() => {
    if (runId === state.runId) fn();
  }, ms);
  state.timers.push(id);
}

function passes(home) {
  if (!state.climb || exercise().id === "sustain" || home >= CLIMB_TOP) return [home];
  const up = [];
  for (let step = home; step <= CLIMB_TOP; step += 1) up.push(step);
  const down = [];
  for (let step = CLIMB_TOP - 1; step >= home; step -= 1) down.push(step);
  return up.concat(down);
}

let home = 0;

async function start(mode) {
  if (state.playing || state.arming) return;
  state.arming = true;
  const ctx = await audio();
  await loadPiano(ctx);
  state.arming = false;
  if (state.playing) return;
  home = state.transpose;
  state.playing = true;
  state.runId += 1;
  const runId = state.runId;
  if (!state.startedAt) startClock();
  render();
  els.kicker.textContent = "Breathe";

  const sequence = passes(home);
  let cursor = ctx.currentTime + 0.12;
  const gap = beat();

  sequence.forEach((transpose, passIndex) => {
    const notes = exercise().offsets.map((offset) => BASE + offset + transpose);
    const hold = exercise().holdBeats || 1;
    const audible = [];
    if (mode === "with" || mode === "answer") audible.push(true);
    if (mode === "answer") audible.push(false);

    audible.forEach((sound) => {
      cursor += gap;
      const passStart = cursor;
      later((passStart - ctx.currentTime) * 1000, () => {
        const climbing = transpose >= (sequence[passIndex - 1] ?? transpose);
        const leg = sequence.length === 1 ? "Stay in this key" : climbing ? "Climbing" : "Coming back down";
        const turn = sound ? "Sing with the piano" : "Your turn";
        els.kicker.textContent = `${leg} · ${turn} · ${noteName(BASE + transpose, false)}`;
      }, runId);

      notes.forEach((midi, index) => {
        const when = passStart + index * gap * (exercise().holdBeats ? hold : 1);
        const length = gap * (exercise().holdBeats && notes.length === 1 ? hold : 0.92);
        if (sound) strike(ctx, midi, when, length);
        later((when - ctx.currentTime) * 1000, () => {
          state.transpose = transpose;
          els.keyName.textContent = noteName(BASE + transpose, false);
          els.pitch.textContent = noteName(midi, true);
          renderPhrase(index);
          renderPiano(midi);
        }, runId);
        if (index === notes.length - 1) cursor = when;
      });
      cursor += gap * (exercise().holdBeats ? hold : 1);
    });
  });

  later((cursor - ctx.currentTime) * 1000 + 400, () => finish(runId), runId);
}

function finish(runId) {
  if (runId !== state.runId) return;
  state.playing = false;
  state.transpose = home;
  state.timers = [];
  render();
  els.kicker.textContent = "Rest. Then go again, or switch exercise.";
}

function stop() {
  state.runId += 1;
  state.playing = false;
  state.transpose = home;
  state.timers.forEach(clearTimeout);
  state.timers = [];
  state.voices.forEach((osc) => {
    try {
      osc.stop();
    } catch {
      /* already stopped */
    }
  });
  state.voices = [];
  render();
}

function startClock() {
  state.startedAt = Date.now();
  const tick = () => {
    const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
    const minutes = Math.floor(elapsed / 60);
    const seconds = String(elapsed % 60).padStart(2, "0");
    els.timerReadout.textContent = `${minutes}:${seconds}`;
    els.timer.classList.toggle("enough", elapsed >= 10 * 60 && elapsed < 30 * 60);
    els.timer.classList.toggle("stop", elapsed >= 30 * 60);
    els.timerNote.textContent = elapsed >= 30 * 60 ? "Stop here" : elapsed >= 10 * 60 ? "Enough for today" : "10–30 min";
  };
  tick();
  state.clock = setInterval(tick, 1000);
}

els.play.addEventListener("click", () => start("with"));
els.answer.addEventListener("click", () => start("answer"));
els.stop.addEventListener("click", stop);
els.vowelSelect.addEventListener("change", () => {
  state.vowel = els.vowelSelect.value;
  save();
  els.vowel.textContent = state.vowel;
});
els.tempo.addEventListener("input", () => {
  state.tempo = Number(els.tempo.value);
  els.tempoReadout.textContent = String(state.tempo);
  save();
});
els.keyDown.addEventListener("click", () => shift(-1));
els.keyUp.addEventListener("click", () => shift(1));
els.climb.addEventListener("change", () => {
  state.climb = els.climb.checked;
  save();
});

function shift(delta) {
  if (state.playing) return;
  state.transpose = Math.max(-12, Math.min(12, state.transpose + delta));
  save();
  render();
}

document.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.target.matches("input, select, button")) return;
  event.preventDefault();
  if (state.playing) stop();
  else start("with");
});

load();
if (state.vowel === "ah") state.vowel = exercise().syllable;
render();
