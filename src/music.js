// Procedurally generated background music via the Web Audio API — no
// external audio files, consistent with this project's zero-dependency,
// plain-JS approach. Three themes, crossfaded based on the player's
// current zone (see setZone(), called every frame from main.js):
//
//   - "meadow": a happy, wandering theme — a slow major-key drone (full
//     triad, brighter/more open filter than the tunnel theme) plus a
//     sparse, unpredictable melodic line in a major scale. Used in the
//     Meadow (the starting area) and, since it's a hopeful "coming home"
//     resolution, the Home Den too.
//   - "tunnel": a slow, wandering, *mysterious* drone (root/fifth/octave,
//     no third, so it stays harmonically unresolved/eerie) plus a sparse
//     melodic line in a natural minor scale. Used in the Tunnel.
//   - "bridge": a fast-paced, bright major-scale pulse over a low,
//     dissonant (minor-second) drone with a slow tremolo — happy on the
//     surface, kinda scary underneath (a "creepy carnival" feel). Used
//     in the Flooded Bridge.
//
// All three themes run continuously once started; switching zones
// crossfades between them via gain automation rather than starting/
// stopping oscillators, so transitions are smooth and glitch-free.
//
// Browsers block audio until a user gesture, so start() is meant to be
// called from a click/keydown handler (the splash screen's Start
// button/Enter key) — see main.js.

const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10]; // natural minor intervals, semitones from the root
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]; // major intervals
const MEADOW_ROOT_MIDI = 50; // bright, open register for the happy wandering theme
const TUNNEL_ROOT_MIDI = 45; // low, mysterious register
const BRIDGE_ROOT_MIDI = 57; // brighter register for the fast/happy/scary theme

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Shared shape for the two slow "wandering" themes (meadow/tunnel): a
 * sustained drone with a slowly-wandering filter, plus a sparse melody
 * that plays a random scale degree every few seconds. */
function startWanderingLayer(ctx, destination, { rootMidi, droneChord, scale, filterFreq }) {
  const layerGain = ctx.createGain();
  layerGain.gain.value = 0;
  layerGain.connect(destination);
  let stopped = false;
  const now = ctx.currentTime;

  const droneGain = ctx.createGain();
  droneGain.gain.setValueAtTime(0, now);
  droneGain.gain.linearRampToValueAtTime(0.05, now + 4);
  droneGain.connect(layerGain);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  filter.connect(droneGain);

  // A slow LFO wanders the filter cutoff over ~20-50s, so the drone's
  // tone color drifts instead of sitting static.
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.02 + Math.random() * 0.03;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = filterFreq * 0.44;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start(now);

  for (const semitones of droneChord) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = midiToFreq(rootMidi + semitones);
    osc.detune.value = (Math.random() - 0.5) * 6; // slight beating between voices
    osc.connect(filter);
    osc.start(now);
  }

  function playMelodyNote() {
    if (stopped) return;
    const degree = scale[Math.floor(Math.random() * scale.length)];
    const octave = Math.random() < 0.5 ? 12 : 24;
    const freq = midiToFreq(rootMidi + degree + octave);
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 1.2);
    gain.gain.linearRampToValueAtTime(0, t + 5);

    osc.connect(gain);
    gain.connect(layerGain);
    osc.start(t);
    osc.stop(t + 5.1);
  }

  function scheduleNext() {
    if (stopped) return;
    const delaySeconds = 2.5 + Math.random() * 4.5; // sparse and unpredictable — a "wandering" feel
    setTimeout(() => {
      playMelodyNote();
      scheduleNext();
    }, delaySeconds * 1000);
  }
  scheduleNext();

  return { gainNode: layerGain, stop: () => { stopped = true; } };
}

function startMeadowLayer(ctx, destination) {
  return startWanderingLayer(ctx, destination, {
    rootMidi: MEADOW_ROOT_MIDI,
    droneChord: [0, 4, 7, 12], // full major triad + octave — warm and resolved, unlike the tunnel's bare fifth
    scale: MAJOR_SCALE,
    filterFreq: 900, // brighter/more open than the tunnel theme
  });
}

function startTunnelLayer(ctx, destination) {
  return startWanderingLayer(ctx, destination, {
    rootMidi: TUNNEL_ROOT_MIDI,
    droneChord: [0, 7, 12], // root, fifth, octave — no third, so it stays harmonically unresolved/eerie
    scale: MINOR_SCALE,
    filterFreq: 500,
  });
}

function startBridgeLayer(ctx, destination) {
  const layerGain = ctx.createGain();
  layerGain.gain.value = 0;
  layerGain.connect(destination);
  let stopped = false;
  const now = ctx.currentTime;

  // A low dissonant drone (root + minor 2nd) underneath the bright pulse
  // — the "kinda scary" undercurrent beneath the "happy" melody.
  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.045;
  droneGain.connect(layerGain);
  for (const semitones of [0, 1]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = midiToFreq(BRIDGE_ROOT_MIDI - 12 + semitones);
    osc.connect(droneGain);
    osc.start(now);
  }
  // A slow tremolo on the drone for a "breathing dread" pulse underneath
  // the fast melody on top.
  const tremolo = ctx.createOscillator();
  tremolo.frequency.value = 0.6;
  const tremoloGain = ctx.createGain();
  tremoloGain.gain.value = 0.025;
  tremolo.connect(tremoloGain);
  tremoloGain.connect(droneGain.gain);
  tremolo.start(now);

  function playPulseNote() {
    if (stopped) return;
    const degree = MAJOR_SCALE[Math.floor(Math.random() * MAJOR_SCALE.length)];
    const octaveUp = Math.random() < 0.3 ? 12 : 0;
    const freq = midiToFreq(BRIDGE_ROOT_MIDI + degree + octaveUp);
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'square'; // brighter, toy-piano-ish timbre for the "happy" pulse
    osc.frequency.value = freq;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2200; // tames the square wave's harsh upper harmonics

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(0, t);
    noteGain.gain.linearRampToValueAtTime(0.05, t + 0.02);
    noteGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    osc.connect(filter);
    filter.connect(noteGain);
    noteGain.connect(layerGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  function scheduleNext() {
    if (stopped) return;
    const intervalSeconds = 0.16 + Math.random() * 0.08; // fast, driving pulse
    setTimeout(() => {
      playPulseNote();
      scheduleNext();
    }, intervalSeconds * 1000);
  }
  scheduleNext();

  return { gainNode: layerGain, stop: () => { stopped = true; } };
}

/** Which theme plays in a given zone name (from ZONES[i].name in
 * level.js / zoneAt()). Meadow, Home Den, and anything unrecognized fall
 * back to the "meadow" theme. */
function themeForZone(zoneName) {
  if (zoneName === 'Flooded Bridge') return 'bridge';
  if (zoneName === 'Tunnel') return 'tunnel';
  return 'meadow';
}

export function createMusic() {
  let ctx = null;
  let masterGain = null;
  let started = false;
  let muted = false;
  let layers = null; // { meadow, tunnel, bridge }
  let currentTheme = 'meadow';

  const LAYER_VOLUME = 0.6;
  const CROSSFADE_SECONDS = 1.5;

  function start() {
    if (started) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    started = true;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return; // unsupported browser; fail silently, no music

    ctx = new AudioContextClass();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 1; // per-layer volume already applied below; this is just the mute switch

    // Cheap algorithmic reverb: a feedback delay in parallel with the dry
    // signal, both summed to the output. Shared by all three themes.
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.6;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.35;
    const wet = ctx.createGain();
    wet.gain.value = 0.4;
    masterGain.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(ctx.destination);
    masterGain.connect(ctx.destination);

    layers = {
      meadow: startMeadowLayer(ctx, masterGain),
      tunnel: startTunnelLayer(ctx, masterGain),
      bridge: startBridgeLayer(ctx, masterGain),
    };
    const now = ctx.currentTime;
    for (const [name, layer] of Object.entries(layers)) {
      layer.gainNode.gain.setValueAtTime(name === currentTheme ? LAYER_VOLUME : 0, now);
    }
  }

  /** zoneName: the current ZONES[i].name from level.js. */
  function setZone(zoneName) {
    if (!started || !ctx) return;
    const theme = themeForZone(zoneName);
    if (theme === currentTheme) return;
    currentTheme = theme;

    const now = ctx.currentTime;
    for (const [name, layer] of Object.entries(layers)) {
      const target = name === theme ? LAYER_VOLUME : 0;
      layer.gainNode.gain.cancelScheduledValues(now);
      layer.gainNode.gain.setValueAtTime(layer.gainNode.gain.value, now);
      layer.gainNode.gain.linearRampToValueAtTime(target, now + CROSSFADE_SECONDS);
    }
  }

  function toggleMute() {
    muted = !muted;
    if (masterGain) {
      masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1, ctx.currentTime + 0.3);
    }
    return muted;
  }

  return { start, setZone, toggleMute, isMuted: () => muted };
}
