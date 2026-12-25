(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // Constants & Configuration (Single-Screen 900x540 Environment)
  // ---------------------------------------------------------------------------
  const WIDTH = 900;
  const HEIGHT = 540;
  const STORAGE_KEY = "starship_doctor_highscore_v1";
  const MAX_DT = 0.05;
  const INTERACTION_RANGE = 88;
  const WRONG_REPAIR_PENALTY = 5; // Exact 5-second penalty for incorrect repair attempts
  const MISSION_DURATION = 90; // 90-second countdown timer per level
  const POINTS_PER_REPAIR = 100; // Exact 100 points awarded for each correct repair
  const HAZARD_PENALTY_SECONDS = 5; // Time penalty on colliding with a moving hazard
  const TOTAL_LEVELS = 2; // Complete Level 1 & Level 2 to achieve Mission Success

  // Level 1: 2-step onboarding (Power -> Oxygen).
  // Level 2: 4-step emergency sequence (Reactor -> Life Support -> Navigation -> Communications).
  // Levels 3+: Full 6-system engineering protocols.
  const REPAIR_SEQUENCES = [
    ["power", "oxygen"],
    ["reactor", "lifesupport", "navigation", "comms"],
    ["power", "reactor", "oxygen", "lifesupport", "navigation", "comms"],
    ["reactor", "power", "lifesupport", "oxygen", "comms", "navigation"],
  ];

  const FLOOR_BOUNDS = {
    minX: 43,
    maxX: 857,
    minY: 334,
    maxY: 448,
  };

  // Interactive corridor navigation challenge obstacles (single source of truth for visuals + AABB collisions)
  const DECK_OBSTACLES = [
    { id: "barrier-west", kind: "obstacle", type: "barrier", label: "BARRIER", x: 288, y: 332, w: 62, h: 24 },
    { id: "machine-west", kind: "machinery", type: "machine", label: "CTRL-M1", x: 294, y: 412, w: 54, h: 34 },
    { id: "container-east", kind: "obstacle", type: "container", label: "CARGO-04", x: 550, y: 366, w: 66, h: 36 },
    { id: "equip-left", kind: "obstacle", type: "equipment", label: "MED-KIT", x: 52, y: 340, w: 42, h: 26 },
    { id: "equip-right", kind: "obstacle", type: "equipment", label: "TOOL-R2", x: 806, y: 340, w: 42, h: 26 },
  ];

  // Additional solid deck barriers & emergency machinery loaded in Level 2+ (Advanced Environment)
  const ADVANCED_OBSTACLES = [
    { id: "barrier-adv-west", kind: "obstacle", type: "barrier", label: "ADV-W", x: 118, y: 398, w: 48, h: 18 },
    { id: "barrier-adv-east", kind: "obstacle", type: "barrier", label: "ADV-E", x: 734, y: 398, w: 48, h: 18 },
    { id: "energy-core-south", kind: "machinery", type: "energy", label: "COIL-S", x: 378, y: 404, w: 38, h: 24 },
    { id: "damaged-vent-east", kind: "obstacle", type: "damaged", label: "VENT-07", x: 484, y: 404, w: 38, h: 24 },
  ];

  // Solid rectangle colliders (AABB) matching rendered walls, pods, machinery, and floor obstacles
  const SOLID_OBSTACLES = [
    // Outer bulkhead walls & supply console deck
    { id: "wall-left", kind: "wall", x: 0, y: 0, w: 26, h: HEIGHT },
    { id: "wall-right", kind: "wall", x: WIDTH - 26, y: 0, w: 26, h: HEIGHT },
    { id: "wall-north", kind: "wall", x: 0, y: 0, w: WIDTH, h: 324 },
    { id: "supply-deck", kind: "wall", x: 0, y: 452, w: WIDTH, h: HEIGHT - 452 },

    // Machinery bays (left bio-coolant reactor & right O2 scrubber/turbine)
    { id: "machinery-cryo", kind: "machinery", x: 26, y: 174, w: 60, h: 148 },
    { id: "machinery-o2", kind: "machinery", x: 814, y: 174, w: 60, h: 148 },

    // Control console bases between medical pods
    { id: "console-left", kind: "machinery", x: 285, y: 168, w: 65, h: 148 },
    { id: "console-right", kind: "machinery", x: 550, y: 168, w: 65, h: 148 },

    // Upper Deck Repair Stations (Power, Reactor, Oxygen)
    { id: "station-power", kind: "pod", x: 93, y: 202, w: 184, h: 128 },
    { id: "station-reactor", kind: "pod", x: 358, y: 202, w: 184, h: 128 },
    { id: "station-oxygen", kind: "pod", x: 623, y: 202, w: 184, h: 128 },

    // Static floor obstacles: armored junction crates & corner bollards
    { id: "junction-left", kind: "obstacle", x: 4, y: 344, w: 40, h: 34 },
    { id: "junction-right", kind: "obstacle", x: 856, y: 344, w: 40, h: 34 },
    { id: "bollard-left", kind: "obstacle", x: 12, y: 412, w: 24, h: 24 },
    { id: "bollard-right", kind: "obstacle", x: 864, y: 412, w: 24, h: 24 },

    // Navigation challenge corridor props (containers, barriers, control machine, equipment)
    ...DECK_OBSTACLES,
  ];

  // ---------------------------------------------------------------------------
  // Six Interactive Ship Repair Stations (Unique Colors, Labels & Visuals)
  // ---------------------------------------------------------------------------
  const STATION_DEFS = [
    {
      index: 0,
      id: "power",
      label: "POWER",
      shortCode: "PWR",
      subsystem: "GRID CONDUIT",
      color: "#fbbf24",
      glow: "rgba(251, 191, 36, 0.45)",
      dark: "#4a2c06",
      hotkey: "1",
      symbol: "bolt",
      row: "upper",
      x: 185,
      y: 266,
      w: 184,
      h: 128,
      interactX: 185,
      interactY: 342,
    },
    {
      index: 1,
      id: "oxygen",
      label: "OXYGEN",
      shortCode: "OXY",
      subsystem: "CRYO SCRUBBER",
      color: "#38bdf8",
      glow: "rgba(56, 189, 248, 0.45)",
      dark: "#0a3352",
      hotkey: "2",
      symbol: "snowflake",
      row: "upper",
      x: 715,
      y: 266,
      w: 184,
      h: 128,
      interactX: 715,
      interactY: 342,
    },
    {
      index: 2,
      id: "reactor",
      label: "REACTOR",
      shortCode: "RXR",
      subsystem: "FUSION CORE",
      color: "#fb7185",
      glow: "rgba(251, 113, 133, 0.45)",
      dark: "#4f1023",
      hotkey: "3",
      symbol: "atom",
      row: "upper",
      x: 450,
      y: 266,
      w: 184,
      h: 128,
      interactX: 450,
      interactY: 342,
    },
    {
      index: 3,
      id: "lifesupport",
      label: "LIFE SUPPORT",
      shortCode: "LIF",
      subsystem: "BIO VITALS",
      color: "#34d399",
      glow: "rgba(52, 211, 153, 0.45)",
      dark: "#083d2c",
      hotkey: "4",
      symbol: "cross",
      row: "lower",
      x: 200,
      y: 494,
      w: 196,
      h: 72,
      interactX: 200,
      interactY: 430,
    },
    {
      index: 4,
      id: "navigation",
      label: "NAVIGATION",
      shortCode: "NAV",
      subsystem: "STAR MAP",
      color: "#a78bfa",
      glow: "rgba(167, 139, 250, 0.45)",
      dark: "#2d1659",
      hotkey: "5",
      symbol: "compass",
      row: "lower",
      x: 450,
      y: 494,
      w: 196,
      h: 72,
      interactX: 450,
      interactY: 430,
    },
    {
      index: 5,
      id: "comms",
      label: "COMMUNICATIONS",
      shortCode: "COM",
      subsystem: "SUBSPACE RELAY",
      color: "#f472b6",
      glow: "rgba(244, 114, 182, 0.45)",
      dark: "#501336",
      hotkey: "6",
      symbol: "signal",
      row: "lower",
      x: 700,
      y: 494,
      w: 196,
      h: 72,
      interactX: 700,
      interactY: 430,
    },
  ];

  // Kept as lightweight visual references for floor LED guide strips in static interior
  const TREATMENTS = [
    { id: "lifesupport", x: 200, color: "#34d399", glow: "rgba(52, 211, 153, 0.45)" },
    { id: "navigation", x: 450, color: "#a78bfa", glow: "rgba(167, 139, 250, 0.45)" },
    { id: "comms", x: 700, color: "#f472b6", glow: "rgba(244, 114, 182, 0.45)" },
  ];

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const muteBtn = document.getElementById("muteBtn");
  const pauseBtn = document.getElementById("pauseBtn");

  // ---------------------------------------------------------------------------
  // Synthesized Web Audio: Sci-Fi Ambience + Full Event SFX (Zero External Assets)
  // ---------------------------------------------------------------------------
  const MUTE_STORAGE_KEY = "starship_doctor_muted_v1";

  function loadMutePref() {
    try {
      return localStorage.getItem(MUTE_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  }

  function saveMutePref(muted) {
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // Ignore storage errors.
    }
  }

  const AudioFX = {
    ctx: null,
    masterGain: null,
    ambienceGain: null,
    ambienceFilter: null,
    ambienceStarted: false,
    muted: loadMutePref(),
    lastBumpAt: 0,
    lastAlertAt: 0,
    lastWeldAt: 0,

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 1;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (!this.ambienceStarted && this.ctx) {
        this.startAmbience();
      }
      this.applyMuteState();
    },

    applyMuteState() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.04);
    },

    setMuted(flag) {
      this.muted = Boolean(flag);
      saveMutePref(this.muted);
      if (!this.muted) this.unlock();
      this.applyMuteState();
    },

    startAmbience() {
      if (this.ambienceStarted || !this.ctx || !this.masterGain) return;
      this.ambienceStarted = true;

      const ambGain = this.ctx.createGain();
      ambGain.gain.value = 0.0001;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 180;
      filter.Q.value = 2.0;

      // Dual detuned starship engine drone oscillators
      const osc1 = this.ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.value = 52;
      const osc2 = this.ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.value = 78.2;
      const osc2Gain = this.ctx.createGain();
      osc2Gain.gain.value = 0.25;

      // Gentle slow LFO breathing on filter cutoff
      const lfo = this.ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.16;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 42;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      // Soft filtered bridge ventilation air hiss
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 420;
      band.Q.value = 0.9;
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.value = 0.08;

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      filter.connect(ambGain);
      noise.connect(band);
      band.connect(noiseGain);
      noiseGain.connect(ambGain);
      ambGain.connect(this.masterGain);

      osc1.start();
      osc2.start();
      lfo.start();
      noise.start();

      this.ambienceGain = ambGain;
      this.ambienceFilter = filter;
    },

    updateAmbience(mode, isEmergency) {
      if (!this.ctx || !this.ambienceGain || !this.ambienceFilter) return;
      const now = this.ctx.currentTime;
      const targetVol = this.muted
        ? 0
        : mode === "playing"
          ? (isEmergency ? 0.07 : 0.052)
          : mode === "paused"
            ? 0.018
            : 0.032;
      const targetFreq = isEmergency ? 265 : 175;
      this.ambienceGain.gain.setTargetAtTime(targetVol, now, 0.25);
      this.ambienceFilter.frequency.setTargetAtTime(targetFreq, now, 0.3);
    },

    tone(freq, endFreq, duration, type = "sine", volume = 0.08, delay = 0) {
      if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    noiseBurst(duration = 0.07, filterFreq = 900, volume = 0.05) {
      if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.value = filterFreq;
      filt.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.value = volume;
      src.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      src.start();
    },

    footstep() {
      // Subtle magnetized-boot metallic deck tap
      this.tone(155, 88, 0.045, "triangle", 0.032);
      this.noiseBurst(0.03, 1400, 0.016);
    },

    wallBump() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastBumpAt < 0.28) return;
      this.lastBumpAt = now;
      this.tone(110, 58, 0.08, "triangle", 0.045);
    },

    repairStart() {
      this.tone(420, 680, 0.09, "triangle", 0.075, 0);
      this.tone(680, 920, 0.08, "sine", 0.05, 0.05);
    },

    repairTick() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastWeldAt < 0.085) return;
      this.lastWeldAt = now;
      this.noiseBurst(0.04, 2400 + Math.random() * 800, 0.028);
      this.tone(620 + Math.random() * 240, 880, 0.04, "sine", 0.018);
    },

    pickup() {
      this.repairStart();
    },

    clear() {
      this.tone(360, 220, 0.08, "triangle", 0.05);
    },

    heal(combo) {
      const pitchBoost = Math.min(combo, 6) * 24;
      this.tone(523.25 + pitchBoost, 523.25 + pitchBoost, 0.14, "sine", 0.085, 0);
      this.tone(659.25 + pitchBoost, 659.25 + pitchBoost, 0.16, "triangle", 0.07, 0.06);
      this.tone(783.99 + pitchBoost, 1046.5 + pitchBoost, 0.24, "sine", 0.08, 0.12);
      this.tone(1046.5 + pitchBoost, 1318.5 + pitchBoost, 0.2, "sine", 0.045, 0.18);
    },

    wrong() {
      this.tone(200, 140, 0.16, "sawtooth", 0.06, 0);
      this.tone(160, 110, 0.18, "sawtooth", 0.05, 0.1);
    },

    hazardHit() {
      this.noiseBurst(0.16, 1900, 0.09);
      this.tone(340, 82, 0.24, "sawtooth", 0.085, 0);
      this.tone(120, 48, 0.28, "square", 0.05, 0.04);
    },

    emergencyAlert() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastAlertAt < 2.2) return;
      this.lastAlertAt = now;
      this.tone(860, 620, 0.14, "sawtooth", 0.045, 0);
      this.tone(860, 620, 0.14, "sawtooth", 0.045, 0.2);
    },

    criticalFail() {
      this.tone(240, 95, 0.42, "sawtooth", 0.09, 0);
      this.tone(180, 75, 0.45, "square", 0.05, 0.08);
    },

    arrive() {
      this.tone(580, 740, 0.07, "sine", 0.045, 0);
      this.tone(740, 740, 0.09, "sine", 0.035, 0.08);
    },

    missionComplete() {
      this.tone(523.25, 523.25, 0.14, "triangle", 0.09, 0);
      this.tone(659.25, 659.25, 0.14, "triangle", 0.09, 0.1);
      this.tone(783.99, 783.99, 0.16, "triangle", 0.09, 0.2);
      this.tone(1046.5, 1046.5, 0.36, "sine", 0.1, 0.3);
    },

    start() {
      this.tone(392, 523.25, 0.11, "triangle", 0.08, 0);
      this.tone(523.25, 659.25, 0.12, "triangle", 0.08, 0.09);
      this.tone(783.99, 1046.5, 0.22, "sine", 0.08, 0.18);
    },
  };

  // ---------------------------------------------------------------------------
  // Utility Helpers
  // ---------------------------------------------------------------------------
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function loadHighScore() {
    try {
      const saved = parseInt(localStorage.getItem(STORAGE_KEY) || "0", 10);
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  }

  function saveHighScore(val) {
    try {
      localStorage.setItem(STORAGE_KEY, String(val));
    } catch {
      // Ignore storage quota/privacy failures.
    }
  }

  function roundRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function getTreatment(id) {
    return TREATMENTS.find((t) => t.id === id) || null;
  }

  // ---------------------------------------------------------------------------
  // Rectangle-Based (AABB) Sprite Collision Helpers
  // ---------------------------------------------------------------------------
  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function getDoctorCollider(x = state.doctor.x, y = state.doctor.y) {
    const col = state.doctor.collider;
    return {
      x: x + col.offsetX,
      y: y + col.offsetY,
      w: col.w,
      h: col.h,
    };
  }

  function isAdvancedEnvironment() {
    return state.environmentLevel >= 2;
  }

  function getActiveDeckObstacles() {
    return isAdvancedEnvironment()
      ? [...DECK_OBSTACLES, ...ADVANCED_OBSTACLES]
      : DECK_OBSTACLES;
  }

  function getActiveSolidObstacles() {
    return isAdvancedEnvironment()
      ? [...SOLID_OBSTACLES, ...ADVANCED_OBSTACLES]
      : SOLID_OBSTACLES;
  }

  function findCollidingObstacle(rect) {
    for (const obs of getActiveSolidObstacles()) {
      if (rectsOverlap(rect, obs)) return obs;
    }
    return null;
  }

  function moveDoctorWithCollisions(dx, dy) {
    const doc = state.doctor;
    const col = doc.collider;
    const activeObstacles = getActiveSolidObstacles();
    let hitObstacle = null;

    // 1. Resolve X-axis independently so diagonal contact slides smoothly along walls
    if (dx !== 0) {
      doc.x += dx;
      const rectX = getDoctorCollider(doc.x, doc.y);
      for (const obs of activeObstacles) {
        if (!rectsOverlap(rectX, obs)) continue;
        if (dx > 0) {
          doc.x = obs.x - (col.offsetX + col.w);
        } else {
          doc.x = obs.x + obs.w - col.offsetX;
        }
        rectX.x = doc.x + col.offsetX;
        doc.vx = 0;
        hitObstacle = obs.id;
      }
    }

    // 2. Resolve Y-axis independently
    if (dy !== 0) {
      doc.y += dy;
      const rectY = getDoctorCollider(doc.x, doc.y);
      for (const obs of activeObstacles) {
        if (!rectsOverlap(rectY, obs)) continue;
        if (dy > 0) {
          doc.y = obs.y - (col.offsetY + col.h);
        } else {
          doc.y = obs.y + obs.h - col.offsetY;
        }
        rectY.y = doc.y + col.offsetY;
        doc.vy = 0;
        hitObstacle = obs.id;
      }
    }

    // 3. Final hard canvas boundary clamp keeping full sprite inside 900x540
    const minX = Math.max(doc.radiusX, 26 - col.offsetX);
    const maxX = Math.min(WIDTH - doc.radiusX, WIDTH - 26 - (col.offsetX + col.w));
    const minY = Math.max(doc.heightTop, 324 - col.offsetY);
    const maxY = Math.min(HEIGHT - doc.heightBottom, 452 - (col.offsetY + col.h));

    if (doc.x < minX) { doc.x = minX; doc.vx = 0; hitObstacle = hitObstacle || "wall-left"; }
    if (doc.x > maxX) { doc.x = maxX; doc.vx = 0; hitObstacle = hitObstacle || "wall-right"; }
    if (doc.y < minY) { doc.y = minY; doc.vy = 0; hitObstacle = hitObstacle || "wall-north"; }
    if (doc.y > maxY) { doc.y = maxY; doc.vy = 0; hitObstacle = hitObstacle || "supply-deck"; }

    doc.colliding = hitObstacle !== null;
    doc.lastObstacle = hitObstacle;
  }

  function nudgePointOutOfObstacles(x, y) {
    let tx = clamp(x, FLOOR_BOUNDS.minX, FLOOR_BOUNDS.maxX);
    let ty = clamp(y, FLOOR_BOUNDS.minY, FLOOR_BOUNDS.maxY);
    const col = state.doctor.collider;
    const hit = findCollidingObstacle(getDoctorCollider(tx, ty));
    if (!hit) return { x: tx, y: ty };

    // Push clicked destination cleanly outside the solid obstacle along nearest edge
    const distLeft = Math.abs(tx + col.offsetX + col.w - hit.x);
    const distRight = Math.abs(hit.x + hit.w - (tx + col.offsetX));
    const distTop = Math.abs(ty + col.offsetY + col.h - hit.y);
    const distBottom = Math.abs(hit.y + hit.h - (ty + col.offsetY));
    const smallest = Math.min(distLeft, distRight, distTop, distBottom);

    if (smallest === distBottom) ty = hit.y + hit.h - col.offsetY + 2;
    else if (smallest === distTop) ty = hit.y - (col.offsetY + col.h) - 2;
    else if (smallest === distRight) tx = hit.x + hit.w - col.offsetX + 2;
    else tx = hit.x - (col.offsetX + col.w) - 2;

    return {
      x: clamp(tx, FLOOR_BOUNDS.minX, FLOOR_BOUNDS.maxX),
      y: clamp(ty, FLOOR_BOUNDS.minY, FLOOR_BOUNDS.maxY),
    };
  }

  function drawDebugColliders() {
    if (!state.showColliders) return;
    ctx.save();
    for (const obs of getActiveSolidObstacles()) {
      const color =
        obs.kind === "wall"
          ? "rgba(251, 191, 36, 0.7)"
          : obs.kind === "pod"
            ? "rgba(56, 189, 248, 0.78)"
            : obs.kind === "machinery"
              ? "rgba(167, 139, 250, 0.78)"
              : "rgba(244, 63, 94, 0.85)";
      ctx.fillStyle = color.replace(/0\.\d+\)/, "0.14)");
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x + 0.5, obs.y + 0.5, obs.w - 1, obs.h - 1);
    }

    const pRect = getDoctorCollider();
    const hitColor = state.doctor.colliding ? "#fb7185" : "#34d399";
    ctx.fillStyle = state.doctor.colliding ? "rgba(251, 113, 133, 0.25)" : "rgba(52, 211, 153, 0.22)";
    ctx.fillRect(pRect.x, pRect.y, pRect.w, pRect.h);
    ctx.strokeStyle = hitColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(pRect.x + 0.5, pRect.y + 0.5, pRect.w - 1, pRect.h - 1);

    // Visualize moving hazards & exact INTERACTION_RANGE radius around the player
    for (const hz of state.hazards) {
      ctx.fillStyle = "rgba(244, 63, 94, 0.22)";
      ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
      ctx.strokeStyle = "#fb7185";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hz.x + 0.5, hz.y + 0.5, hz.w - 1, hz.h - 1);
    }
    ctx.strokeStyle = state.nearbyStation ? "rgba(52, 211, 153, 0.6)" : "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(state.doctor.x, state.doctor.y, INTERACTION_RANGE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Game State
  // ---------------------------------------------------------------------------
  const stars = Array.from({ length: 82 }, () => ({
    x: rand(0, WIDTH),
    y: rand(46, 152),
    r: rand(0.6, 1.9),
    speed: rand(4, 18),
    alpha: rand(0.35, 1),
    twinkleOffset: rand(0, Math.PI * 2),
  }));

  const shootingStars = [];

  // Floating atmospheric cold-mist motes drifting under overhead bay lights
  const ambientMotes = Array.from({ length: 26 }, () => ({
    x: rand(40, WIDTH - 40),
    y: rand(162, 444),
    r: rand(0.7, 1.8),
    vx: rand(-8, 12),
    vy: rand(-7, 5),
    alpha: rand(0.08, 0.28),
    phase: rand(0, Math.PI * 2),
  }));

  // Rising bubbles inside the left bio-coolant reactor tube
  const coolantBubbles = Array.from({ length: 12 }, () => ({
    x: rand(-9, 9),
    y: rand(0, 62),
    r: rand(1.1, 2.8),
    speed: rand(14, 34),
  }));

  // Pre-rendered static spaceship interior (walls, floors, grates, machinery frames)
  let staticInteriorCanvas = null;

  const state = {
    mode: "title", // "title" | "playing" | "paused" | "gameover"
    time: 0,
    score: 0,
    highScore: loadHighScore(),
    saved: 0,
    combo: 0,
    bestCombo: 0,
    lives: 3,
    maxLives: 3,
    shift: 1,
    spawnTimer: 0.9,
    shakeTime: 0,
    shakeStrength: 0,
    flashAlpha: 0,
    flashColor: "#38bdf8",
    hoverTarget: null,
    showColliders: false,
    interactNoticeCooldown: 0,
    nearbyStation: null,
    nearbyDistance: null,
    // Repair-order management state variables
    repairOrder: [...REPAIR_SEQUENCES[0]],
    repairOrderIndex: 0,
    ordersCompleted: 0,
    wrongRepairs: 0,
    penaltyTimeTotal: 0,
    missionTimer: 90,
    penaltyFlash: 0,
    damageFlash: 0,
    endReason: "HEALTH DEPLETED",
    lastRejectedStation: null,
    alertBanner: null, // { type, title, message, timer, duration }
    completedSummary: null, // { level, score, timeLeft, systemsCount, wrongRepairs, penaltyTimeTotal, nextLevel, nextCount, nextFirstLabel }
    environmentLevel: 1, // 1 = Med-Bay 04 (cyan), 2+ = Advanced Sector 07 (cobalt-violet/gold)
    levelTransition: null, // { timer, duration, swapped, targetLevel }
    hazards: [],
    hazardHits: 0,
    buttons: {
      start: { x: 325, y: 266, w: 250, h: 46 },
      instructions: { x: 325, y: 322, w: 250, h: 40 },
      soundMenu: { x: 325, y: 372, w: 250, h: 38 },
      backMenu: { x: 342, y: 404, w: 216, h: 42 },
      resume: { x: 325, y: 228, w: 250, h: 44 },
      restart: { x: 325, y: 282, w: 250, h: 38 },
      soundPause: { x: 325, y: 330, w: 250, h: 38 },
      mainMenu: { x: 325, y: 378, w: 250, h: 38 },
      playAgain: { x: 256, y: 374, w: 186, h: 46 },
      endMenu: { x: 458, y: 374, w: 186, h: 46 },
      continueBtn: { x: 342, y: 374, w: 216, h: 46 },
    },
    keys: new Set(),
    doctor: {
      x: 450,
      y: 386,
      vx: 0,
      vy: 0,
      speed: 320,
      accel: 16,
      decel: 18,
      radiusX: 32,
      heightTop: 72,
      heightBottom: 8,
      collider: { offsetX: -17, offsetY: -10, w: 34, h: 14 },
      colliding: false,
      lastObstacle: null,
      invulnTimer: 0,
      animState: "idle", // "idle" | "walk"
      direction: "down", // "left" | "right" | "up" | "down"
      facing: 1,         // -1 left | 1 right
      facingBlend: 1,    // smoothly interpolates -1..1 during turns
      frontBlend: 1,     // smoothly blends into front-facing pose (down)
      backBlend: 0,      // smoothly blends into back-facing pose (up)
      moveBlend: 0,      // 0 = idle pose | 1 = full walking stride
      turnSqueeze: 1,    // subtle 2.5D horizontal turn squeeze
      squashY: 1,        // subtle spring squash/stretch on steps/stops
      squashVel: 0,
      tilt: 0,
      idlePhase: 0,
      walkPhase: 0,
      prevSinPhase: 0,
      trailTimer: 0,
      held: null,
      autoTarget: null, // { x, y, onArrive }
      autoStuckTimer: 0,
      interactFlash: 0,
    },
    pods: STATION_DEFS.map((def) => ({
      ...def,
      faulted: false,
      repaired: false,
      activationAnim: 0,
      hp: 1,
      drainRate: 0,
      flash: 0,
      flashColor: def.color,
      cooldown: 0,
      sparkTimer: rand(0.15, 0.45),
    })),
    activeRepair: null, // { stationId, progress, duration, sparkTimer }
    repairBeams: [],
    sparkStreaks: [],
    shockwaves: [],
    particles: [],
    floats: [],
    pointer: { x: 0, y: 0, inside: false },
  };

  function getStation(id) {
    return state.pods.find((s) => s.id === id) || null;
  }

  function getNextRequiredStation() {
    const id = state.repairOrder[state.repairOrderIndex];
    return id ? getStation(id) : null;
  }

  function getSecondaryEmergencyStation() {
    const id = state.repairOrder[state.repairOrderIndex + 1];
    return id ? getStation(id) : null;
  }

  function getStationOrderStep(stationId) {
    return state.repairOrder.indexOf(stationId);
  }

  function activateEmergencyStation(st, isPrimary = true, keepCurrentHp = false) {
    if (!st) return;
    const maxTime = clamp(20 - (state.shift - 1) * 1.15, 9.5, 20);
    st.faulted = true;
    if (!keepCurrentHp || st.hp <= 0.15) {
      st.hp = 1;
    }
    st.drainRate = isPrimary ? 1 / maxTime : 0.35 / maxTime;
    st.flash = 0.42;
    st.flashColor = isPrimary ? st.color : "#fbbf24";
    st.sparkTimer = isPrimary ? 0.12 : 0.25;
    if (isPrimary) {
      spawnParticles(st.x, st.y - 6, st.color, 12, 95);
      spawnFloat(
        st.x,
        st.y - (st.row === "upper" ? 58 : 46),
        `1ST: ${st.label}`,
        st.color,
        13
      );
      AudioFX.arrive();
    } else {
      spawnParticles(st.x, st.y - 6, st.color, 8, 70);
    }
  }

  function activateRequiredStation(st) {
    activateEmergencyStation(st, true, true);
    const second = getSecondaryEmergencyStation();
    if (second && !second.repaired) {
      activateEmergencyStation(second, false, true);
    }
  }

  function pushAlert(type, title, message, duration = 2.8, priority = false) {
    // Keep urgent error/emergency warnings visible above calm mission updates
    if (
      !priority &&
      state.alertBanner &&
      (state.alertBanner.type === "error" || state.alertBanner.type === "emergency") &&
      state.alertBanner.timer > 0.6
    ) {
      return;
    }
    state.alertBanner = {
      type,
      title,
      message,
      timer: duration,
      duration,
    };
  }

  function loadRepairProtocol(protocolIdx, announce = false) {
    const seq = REPAIR_SEQUENCES[protocolIdx % REPAIR_SEQUENCES.length];
    state.repairOrder = [...seq];
    state.repairOrderIndex = 0;
    state.lastRejectedStation = null;
    state.missionTimer = MISSION_DURATION;

    state.pods.forEach((st) => {
      st.faulted = false;
      st.repaired = false;
      st.activationAnim = 0;
      st.hp = 1;
      st.drainRate = 0;
      st.flash = 0;
      st.cooldown = 0;
    });
    state.activeRepair = null;

    const first = getNextRequiredStation();
    const second = getSecondaryEmergencyStation();
    if (announce && first) {
      if (protocolIdx === 0) {
        pushAlert(
          "mission",
          "LEVEL 1  •  DUAL EMERGENCY",
          `2 active alerts! Repair 1ST: ${first.label} before 2ND: ${second ? second.label : "NONE"}.`,
          4.4,
          true
        );
      } else if (protocolIdx === 1) {
        pushAlert(
          "mission",
          "LEVEL 2  •  4-STEP EMERGENCY",
          "Order: REACTOR → LIFE SUPPORT → NAVIGATION → COMMS. Dodge hazards!",
          4.4,
          true
        );
      } else {
        pushAlert(
          "mission",
          `LEVEL ${protocolIdx + 1}  •  PROTOCOL ${protocolIdx + 1}`,
          `Prioritize 1ST: ${first.label} → 2ND: ${second ? second.label : "NONE"} (${state.missionTimer.toFixed(0)}s).`,
          3.8,
          true
        );
      }
    }
    if (first) activateRequiredStation(first);
  }

  // Seed calm preview protocol on title screen so the sequence bar & stations glow vividly
  function seedTitlePreview() {
    state.repairOrder = [...REPAIR_SEQUENCES[0]];
    state.repairOrderIndex = 0;
    state.pods.forEach((st) => {
      st.faulted = false;
      st.repaired = false;
      st.activationAnim = 0;
      st.hp = 1;
      st.drainRate = 0;
      st.flash = 0;
      st.cooldown = 0;
    });
    state.activeRepair = null;
    const power = getStation("power");
    if (power) {
      power.faulted = true;
      power.hp = 0.78;
    }
  }

  // ---------------------------------------------------------------------------
  // Canvas Scaling (HiDPI Crispness at Exact 900x540 Logical Coordinates)
  // ---------------------------------------------------------------------------
  function setupCanvasResolution() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(WIDTH * dpr);
    canvas.height = Math.round(HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * WIDTH,
      y: ((clientY - rect.top) / rect.height) * HEIGHT,
    };
  }

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  // ---------------------------------------------------------------------------
  // Particle & Feedback Helpers
  // ---------------------------------------------------------------------------
  function spawnParticles(x, y, color, count = 14, speed = 130) {
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const mag = rand(speed * 0.25, speed);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - rand(10, 45),
        life: rand(0.32, 0.72),
        maxLife: 0.72,
        r: rand(2, 4.5),
        color,
      });
    }
  }

  function spawnFloat(x, y, text, color = "#e2f1ff", size = 15) {
    state.floats.push({
      x,
      y,
      vy: -38,
      text,
      color,
      size,
      life: 1.05,
      maxLife: 1.05,
    });
  }

  function spawnSparks(x, y, color, count = 12, speed = 210) {
    for (let i = 0; i < count; i++) {
      const angle = rand(-Math.PI, 0.25);
      const mag = rand(speed * 0.35, speed);
      state.sparkStreaks.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - rand(15, 55),
        life: rand(0.24, 0.56),
        maxLife: 0.56,
        color: i % 3 === 0 ? "#fef9c3" : color,
      });
    }
  }

  function spawnShockwave(x, y, color, maxR = 128) {
    state.shockwaves.push({
      x,
      y,
      r: 16,
      maxR,
      color,
      life: 0.55,
      maxLife: 0.55,
    });
  }

  function triggerShake(strength = 6, duration = 0.22) {
    state.shakeStrength = Math.max(state.shakeStrength, strength);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  // ---------------------------------------------------------------------------
  // Game Flow Control
  // ---------------------------------------------------------------------------
  function syncButtons() {
    pauseBtn.disabled = state.mode !== "playing" && state.mode !== "paused";
    pauseBtn.textContent = state.mode === "paused" ? "RESUME" : "PAUSE";
    muteBtn.textContent = AudioFX.muted ? "AUDIO: OFF" : "AUDIO: ON";
    muteBtn.setAttribute("aria-pressed", String(AudioFX.muted));
  }

  function resetDoctorPosition() {
    const doc = state.doctor;
    doc.x = 450;
    doc.y = 386;
    doc.vx = 0;
    doc.vy = 0;
    doc.animState = "idle";
    doc.direction = "down";
    doc.facing = 1;
    doc.facingBlend = 1;
    doc.frontBlend = 1;
    doc.backBlend = 0;
    doc.moveBlend = 0;
    doc.turnSqueeze = 1;
    doc.squashY = 1;
    doc.squashVel = 0;
    doc.tilt = 0;
    doc.idlePhase = 0;
    doc.walkPhase = 0;
    doc.prevSinPhase = 0;
    doc.trailTimer = 0;
    doc.held = null;
    doc.autoTarget = null;
    doc.autoStuckTimer = 0;
    doc.interactFlash = 0;
    doc.colliding = false;
    doc.lastObstacle = null;
    doc.invulnTimer = 0;
  }

  function buildLevelHazards(envLevel = 1) {
    const adv = envLevel >= 2;
    const list = [
      // 1. Moving Electrical Hazard (patrolling high-voltage spark arc drone)
      {
        id: "arc-center",
        type: "arc",
        label: "VOLT ARC",
        x: 372,
        y: 350,
        w: 50,
        h: 16,
        minX: 366,
        maxX: 534 - 50,
        minY: 350,
        maxY: 350,
        vx: adv ? 104 : 60,
        vy: 0,
        phase: 0,
        sparkTimer: 0.2,
      },
    ];

    if (adv) {
      // 2. Animated Energy Obstacle (sweeping vertical neon-violet plasma orb on east corridor)
      list.push({
        id: "plasma-east",
        type: "plasma",
        label: "PLASMA ORB",
        x: 656,
        y: 344,
        w: 28,
        h: 28,
        minX: 656,
        maxX: 656,
        minY: 340,
        maxY: 420,
        vx: 0,
        vy: 86,
        phase: 1.2,
        sparkTimer: 0.22,
      });

      // 3. Moving Danger Zone (drifting crimson radiation/arc field patrolling west corridor)
      list.push({
        id: "danger-west",
        type: "danger",
        label: "DANGER ZONE",
        x: 158,
        y: 374,
        w: 72,
        h: 36,
        minX: 112,
        maxX: 286 - 72,
        minY: 366,
        maxY: 398,
        vx: 62,
        vy: 28,
        phase: 2.5,
        sparkTimer: 0.35,
      });
    }

    state.hazards = list;
  }

  function updateHazards(dt) {
    const doc = state.doctor;
    if (doc.invulnTimer > 0) doc.invulnTimer = Math.max(0, doc.invulnTimer - dt);

    const pRect = getDoctorCollider();

    for (const hz of state.hazards) {
      hz.phase += dt;
      hz.x += hz.vx * dt;
      hz.y += hz.vy * dt;

      if (hz.x <= hz.minX) {
        hz.x = hz.minX;
        hz.vx = Math.abs(hz.vx);
      } else if (hz.x >= hz.maxX) {
        hz.x = hz.maxX;
        hz.vx = -Math.abs(hz.vx);
      }

      if (hz.y <= hz.minY) {
        hz.y = hz.minY;
        hz.vy = Math.abs(hz.vy);
      } else if (hz.y >= hz.maxY) {
        hz.y = hz.maxY;
        hz.vy = -Math.abs(hz.vy);
      }

      // Ambient sparks along active electrical & plasma hazards
      hz.sparkTimer -= dt;
      if (hz.sparkTimer <= 0) {
        hz.sparkTimer = hz.type === "arc" ? 0.24 : 0.36;
        const cx = hz.x + hz.w / 2;
        const cy = hz.y + hz.h / 2;
        const sc = hz.type === "arc" ? "#fde047" : hz.type === "plasma" ? "#c4b5fd" : "#fb7185";
        spawnSparks(cx + rand(-hz.w * 0.3, hz.w * 0.3), cy + rand(-4, 4), sc, 1, 110);
      }

      // Continuous AABB collision check between moving hazard and astronaut footprint
      if (doc.invulnTimer <= 0 && rectsOverlap(pRect, hz)) {
        const hzCx = hz.x + hz.w / 2;
        const hzCy = hz.y + hz.h / 2;
        const dx = doc.x - hzCx;
        const dy = doc.y - hzCy;
        const len = Math.hypot(dx, dy) || 1;

        // Safe knockback using solid obstacle resolver so player never clips into walls
        moveDoctorWithCollisions((dx / len) * 24, (dy / len) * 18);

        doc.invulnTimer = 1.4;
        state.lives = Math.max(0, state.lives - 1);
        state.damageFlash = 1.0;
        state.combo = 0;
        state.hazardHits += 1;
        state.flashAlpha = 0.28;
        state.flashColor = "#fb7185";
        triggerShake(8.5, 0.28);

        const msg = hz.type === "arc" ? "ZAPPED!" : hz.type === "plasma" ? "ENERGY HIT!" : "HAZARD HIT!";
        spawnSparks(doc.x, doc.y - 20, "#fde047", 14, 210);
        spawnFloat(doc.x, doc.y - 84, `${msg} -1 HP`, "#fb7185", 14);
        spawnFloat(842, 54, "-1 HP", "#fb7185", 14);
        pushAlert(
          "emergency",
          `DAMAGE TAKEN  •  -1 HP (${state.lives}/${state.maxLives} LEFT)`,
          `Hit by ${hz.label}! Dodge moving electrical & energy hazards.`,
          2.8,
          true
        );
        AudioFX.hazardHit();

        if (state.lives <= 0) {
          endGame("HEALTH DEPLETED");
          return;
        }
      }
    }
  }

  function startNewGame() {
    AudioFX.unlock();
    AudioFX.start();

    state.mode = "playing";
    state.score = 0;
    state.saved = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.lives = state.maxLives;
    state.shift = 1;
    state.environmentLevel = 1;
    state.levelTransition = null;
    state.hazardHits = 0;
    buildStaticInterior(1);
    buildLevelHazards(1);
    state.spawnTimer = 0.65;
    state.shakeTime = 0;
    state.flashAlpha = 0.28;
    state.flashColor = "#38bdf8";
    state.particles.length = 0;
    state.floats.length = 0;
    state.keys.clear();

    resetDoctorPosition();

    state.ordersCompleted = 0;
    state.wrongRepairs = 0;
    state.penaltyTimeTotal = 0;
    state.penaltyFlash = 0;
    state.damageFlash = 0;
    state.endReason = "HEALTH DEPLETED";
    state.lastRejectedStation = null;
    state.alertBanner = null;
    state.completedSummary = null;
    state.activeRepair = null;
    state.repairBeams.length = 0;
    state.sparkStreaks.length = 0;
    state.shockwaves.length = 0;

    // Load predefined Protocol 1 (Power -> Reactor -> Oxygen -> Life Support -> Navigation -> Comms)
    loadRepairProtocol(0, true);
    syncButtons();
  }

  function goToMainMenu() {
    state.mode = "title";
    state.keys.clear();
    state.activeRepair = null;
    state.doctor.autoTarget = null;
    state.alertBanner = null;
    state.environmentLevel = 1;
    buildStaticInterior(1);
    buildLevelHazards(1);
    seedTitlePreview();
    syncButtons();
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      state.keys.clear();
      syncButtons();
    } else if (state.mode === "paused") {
      state.mode = "playing";
      syncButtons();
    }
  }

  function toggleMute() {
    AudioFX.setMuted(!AudioFX.muted);
    syncButtons();
  }

  function continueToNextLevel() {
    if (state.mode !== "levelcomplete" || state.levelTransition) return;
    AudioFX.unlock();
    AudioFX.start();
    // Kick off a smooth fade-out -> swap environment -> reset position -> fade-in transition
    state.levelTransition = {
      timer: 0,
      duration: 1.15,
      swapped: false,
      targetLevel: state.ordersCompleted + 1,
    };
    state.keys.clear();
  }

  function endGame(reason = "SHIP INTEGRITY LOST") {
    state.mode = "gameover";
    state.endReason = reason;
    state.activeRepair = null;
    state.keys.clear();
    state.doctor.autoTarget = null;
    if (state.score > state.highScore) {
      state.highScore = state.score;
      saveHighScore(state.highScore);
    }
    syncButtons();
  }

  // ---------------------------------------------------------------------------
  // Repair Station Fault & Interaction Logic (All 6 Ship Subsystems)
  // ---------------------------------------------------------------------------
  function triggerStationFault(forcedId = null) {
    const healthy = state.pods.filter((s) => !s.faulted && s.cooldown <= 0);
    if (healthy.length === 0) return false;

    const st = forcedId
      ? healthy.find((s) => s.id === forcedId) || healthy[0]
      : pick(healthy);

    const maxTime = clamp(18.5 - (state.shift - 1) * 1.1, 8.8, 18.5);
    st.faulted = true;
    st.hp = 1;
    st.drainRate = 1 / maxTime;
    st.flash = 0.4;
    st.flashColor = st.color;
    st.sparkTimer = 0.1;

    spawnParticles(st.x, st.y - 6, st.color, 12, 95);
    spawnFloat(st.x, st.y - (st.row === "upper" ? 56 : 44), `${st.shortCode} FAULT!`, st.color, 13);
    AudioFX.arrive();
    return true;
  }

  function completeActiveRepair(st) {
    const beamTargetY = st.row === "upper" ? st.y + 6 : st.y - 8;
    const earned = POINTS_PER_REPAIR;
    state.combo += 1;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;
    state.score += earned;
    state.saved += 1;

    st.faulted = false;
    st.repaired = true;
    st.activationAnim = 1;
    st.hp = 1;
    st.drainRate = 0;
    st.flash = 0.65;
    st.flashColor = "#34d399";
    state.doctor.interactFlash = 0.42;

    // Celebratory glowing shockwave + welding spark shower + particles
    spawnShockwave(st.x, st.y, "#34d399", st.row === "upper" ? 132 : 108);
    spawnShockwave(st.x, st.y, st.color, st.row === "upper" ? 96 : 76);
    spawnSparks(st.x, beamTargetY, st.color, 26, 260);
    spawnParticles(st.x, beamTargetY, st.color, 20, 145);
    spawnParticles(st.x, beamTargetY, "#ffffff", 12, 105);
    spawnFloat(st.x, st.y - (st.row === "upper" ? 58 : 44), `+${earned} ONLINE`, "#34d399", 15);
    if (state.combo >= 2) {
      spawnFloat(st.x, st.y - (st.row === "upper" ? 78 : 62), `COMBO x${state.combo}`, "#fbbf24", 13);
    }

    state.flashAlpha = 0.14;
    state.flashColor = st.color;

    // Advance the repair-order pointer to the next system in sequence
    state.repairOrderIndex += 1;

    if (state.repairOrderIndex >= state.repairOrder.length) {
      const finishedLevel = state.ordersCompleted + 1;
      const systemsCount = state.repairOrder.length;
      state.ordersCompleted += 1;
      state.shift = 1 + state.ordersCompleted;
      state.pods.forEach((s) => {
        s.activationAnim = 1;
        spawnShockwave(s.x, s.y, s.color, 110);
      });
      AudioFX.missionComplete();
      // Both levels completed -> full Mission Success win state!
      if (state.ordersCompleted >= TOTAL_LEVELS) {
        if (state.score > state.highScore) {
          state.highScore = state.score;
          saveHighScore(state.highScore);
        }
        state.completedSummary = {
          level: finishedLevel,
          score: state.score,
          timeLeft: state.missionTimer,
          systemsCount: state.saved,
          wrongRepairs: state.wrongRepairs,
          penaltyTimeTotal: state.penaltyTimeTotal,
          livesLeft: state.lives,
        };
        state.activeRepair = null;
        state.doctor.autoTarget = null;
        state.keys.clear();
        state.mode = "victory";
        state.alertBanner = null;
        syncButtons();
        return;
      }

      const nextSeq = REPAIR_SEQUENCES[state.ordersCompleted % REPAIR_SEQUENCES.length];
      const nextFirst = getStation(nextSeq[0]);
      state.completedSummary = {
        level: finishedLevel,
        score: state.score,
        timeLeft: state.missionTimer,
        systemsCount,
        wrongRepairs: state.wrongRepairs,
        penaltyTimeTotal: state.penaltyTimeTotal,
        nextLevel: state.ordersCompleted + 1,
        nextCount: nextSeq.length,
        nextFirstLabel: nextFirst ? nextFirst.label : "POWER",
      };
      state.activeRepair = null;
      state.doctor.autoTarget = null;
      state.keys.clear();
      state.mode = "levelcomplete";
      state.alertBanner = null;
      syncButtons();
    } else {
      const nextSt = getNextRequiredStation();
      const total = state.repairOrder.length;
      AudioFX.heal(state.combo);
      activateRequiredStation(nextSt);
      const isLvl1Step2 = state.ordersCompleted === 0 && nextSt && nextSt.id === "oxygen";
      pushAlert(
        "success",
        isLvl1Step2 ? `STEP 1/2 COMPLETE  •  +${earned} PTS` : `REPAIR CONFIRMED  •  +${earned} PTS`,
        isLvl1Step2
          ? "POWER is ONLINE! Now cross right to repair OXYGEN (2/2)."
          : `${st.label} is ONLINE! Next required: ${nextSt ? `${nextSt.label} (${state.repairOrderIndex + 1}/${total})` : "COMPLETE"}.`,
        3.0,
        false
      );
    }

    if (state.score > state.highScore) {
      state.highScore = state.score;
      saveHighScore(state.highScore);
    }
  }

  function repairStation(st) {
    const beamTargetY = st.row === "upper" ? st.y + 6 : st.y - 8;
    const required = getNextRequiredStation();

    // Strictly enforce the predefined repair order — reject wrong-order attempts with 5s penalty!
    if (!required || st.id !== required.id) {
      state.combo = 0;
      state.wrongRepairs += 1;
      state.penaltyTimeTotal += WRONG_REPAIR_PENALTY;
      state.missionTimer = Math.max(0, state.missionTimer - WRONG_REPAIR_PENALTY);
      state.penaltyFlash = 1.0;
      state.lastRejectedStation = st.id;
      st.flash = 0.5;
      st.flashColor = "#fb7185";
      triggerShake(6.5, 0.22);
      spawnSparks(st.x, beamTargetY, "#fb7185", 12, 190);
      spawnFloat(
        st.x,
        st.y - (st.row === "upper" ? 64 : 50),
        `WRONG ORDER! -${WRONG_REPAIR_PENALTY}s`,
        "#fb7185",
        14
      );
      spawnFloat(126, 54, `-${WRONG_REPAIR_PENALTY}s`, "#fb7185", 14);
      if (required) {
        spawnFloat(
          st.x,
          st.y - (st.row === "upper" ? 44 : 32),
          `NEXT: ${required.label}`,
          required.color,
          12
        );
      }
      pushAlert(
        "error",
        `WRONG PRIORITY  •  -${WRONG_REPAIR_PENALTY}s PENALTY`,
        `Rejected ${st.label}. Prioritize ${required ? required.label : "NONE"} first!`,
        3.2,
        true
      );
      AudioFX.wrong();

      if (state.missionTimer <= 0) {
        endGame("MISSION TIME EXPIRED");
      }
      return false;
    }

    // Already actively repairing this required station
    if (state.activeRepair && state.activeRepair.stationId === st.id) {
      return true;
    }

    // Start snappy animated channeling repair sequence with live progress bar & welding sparks
    state.activeRepair = {
      stationId: st.id,
      progress: 0,
      duration: 0.72,
      sparkTimer: 0,
    };
    state.lastRejectedStation = null;
    state.doctor.interactFlash = 0.25;
    state.doctor.facing = st.x >= state.doctor.x ? 1 : -1;
    spawnSparks(st.x, beamTargetY, st.color, 8, 190);
    AudioFX.pickup();
    return true;
  }

  function walkToStation(st, autoRepair = true) {
    if (!st) return;
    state.doctor.autoTarget = {
      x: st.interactX,
      y: st.interactY,
      onArrive: autoRepair
        ? () => {
            const dist = Math.hypot(state.doctor.x - st.interactX, state.doctor.y - st.interactY);
            if (dist <= INTERACTION_RANGE) repairStation(st);
          }
        : null,
    };
  }

  function findNearestInteractable(maxDist = INTERACTION_RANGE) {
    let best = null;
    let bestDist = maxDist;
    for (const st of state.pods) {
      const d = Math.hypot(state.doctor.x - st.interactX, state.doctor.y - st.interactY);
      if (d <= bestDist) {
        bestDist = d;
        best = { type: "station", item: st, dist: d };
      }
    }
    return best;
  }

  function performContextInteract() {
    if (state.mode !== "playing") return;
    const target = findNearestInteractable(INTERACTION_RANGE);
    if (!target) {
      // Strictly reject interaction outside INTERACTION_RANGE with clear feedback
      if (state.interactNoticeCooldown <= 0) {
        state.interactNoticeCooldown = 0.55;
        spawnFloat(state.doctor.x, state.doctor.y - 84, "MOVE CLOSER", "#94a3b8", 11);
        AudioFX.clear();
      }
      return;
    }
    repairStation(target.item);
  }

  // ---------------------------------------------------------------------------
  // Input Handling (Keyboard + Pointer)
  // ---------------------------------------------------------------------------
  const MOVE_KEYS = new Set([
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
  ]);

  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)
    ) {
      e.preventDefault();
    }

    // Never trap browser shortcuts like Ctrl+R / Cmd+W / Alt+Tab
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    AudioFX.unlock();

    if (code === "KeyM") {
      toggleMute();
      return;
    }

    if (code === "KeyH") {
      state.showColliders = !state.showColliders;
      return;
    }

    if (code === "KeyP" || code === "Escape") {
      if (state.mode === "instructions" && code === "Escape") {
        state.mode = "title";
        return;
      }
      togglePause();
      return;
    }

    if (state.mode === "title" && (code === "Enter" || code === "Space")) {
      startNewGame();
      return;
    }

    if (state.mode === "instructions" && (code === "Enter" || code === "Space")) {
      state.mode = "title";
      return;
    }

    if (state.mode === "levelcomplete" && (code === "Enter" || code === "Space")) {
      continueToNextLevel();
      return;
    }

    if ((state.mode === "gameover" || state.mode === "victory") && (code === "Enter" || code === "Space")) {
      startNewGame();
      return;
    }

    if (state.mode !== "playing") return;

    if (code === "KeyE") {
      if (!e.repeat) performContextInteract();
      return;
    }

    // Quick-dispatch hotkeys 1-6 walk the astronaut straight to each repair station
    const hotkeyIdx = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"].indexOf(code);
    const numpadIdx = ["Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6"].indexOf(code);
    const stationIdx = hotkeyIdx !== -1 ? hotkeyIdx : numpadIdx;
    if (stationIdx !== -1 && state.pods[stationIdx]) {
      walkToStation(state.pods[stationIdx], true);
      return;
    }

    if (MOVE_KEYS.has(code)) {
      state.keys.add(code);
      state.doctor.autoTarget = null;
    }
  });

  window.addEventListener("keyup", (e) => {
    if (MOVE_KEYS.has(e.code)) {
      state.keys.delete(e.code);
    }
  });

  window.addEventListener("blur", () => {
    state.keys.clear();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) state.keys.clear();
  });

  canvas.addEventListener("pointermove", (e) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    state.pointer.inside = true;
    state.hoverTarget = computeHoverTarget(pt.x, pt.y);
  });

  canvas.addEventListener("pointerleave", () => {
    state.pointer.inside = false;
    state.hoverTarget = null;
  });

  canvas.addEventListener("pointerdown", (e) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    AudioFX.unlock();

    if (state.mode === "title") {
      if (pointInRect(pt.x, pt.y, state.buttons.start)) {
        startNewGame();
      } else if (pointInRect(pt.x, pt.y, state.buttons.instructions)) {
        state.mode = "instructions";
        AudioFX.pickup();
      } else if (pointInRect(pt.x, pt.y, state.buttons.soundMenu)) {
        toggleMute();
      }
      return;
    }

    if (state.mode === "instructions") {
      if (pointInRect(pt.x, pt.y, state.buttons.backMenu)) {
        state.mode = "title";
        AudioFX.clear();
      }
      return;
    }

    if (state.mode === "paused") {
      if (pointInRect(pt.x, pt.y, state.buttons.resume)) {
        togglePause();
      } else if (pointInRect(pt.x, pt.y, state.buttons.restart)) {
        startNewGame();
      } else if (pointInRect(pt.x, pt.y, state.buttons.soundPause)) {
        toggleMute();
      } else if (pointInRect(pt.x, pt.y, state.buttons.mainMenu)) {
        goToMainMenu();
      }
      return;
    }

    if (state.mode === "levelcomplete") {
      if (pointInRect(pt.x, pt.y, state.buttons.continueBtn)) {
        continueToNextLevel();
      }
      return;
    }

    if (state.mode === "gameover" || state.mode === "victory") {
      if (pointInRect(pt.x, pt.y, state.buttons.playAgain)) {
        startNewGame();
      } else if (pointInRect(pt.x, pt.y, state.buttons.endMenu)) {
        goToMainMenu();
      }
      return;
    }

    // Playing: check clicks on any of the 6 repair stations, or open floor
    for (const st of state.pods) {
      const rect = {
        x: st.x - st.w / 2,
        y: st.y - st.h / 2 - (st.row === "upper" ? 20 : 6),
        w: st.w,
        h: st.h + (st.row === "upper" ? 26 : 12),
      };
      if (pointInRect(pt.x, pt.y, rect)) {
        walkToStation(st, true);
        return;
      }
    }

    // Walk to clicked floor position (pushed outside solid obstacles)
    const targetPt = nudgePointOutOfObstacles(pt.x, pt.y);
    state.doctor.autoTarget = {
      x: targetPt.x,
      y: targetPt.y,
      onArrive: null,
    };
  });

  function computeHoverTarget(px, py) {
    if (state.mode === "title") {
      if (pointInRect(px, py, state.buttons.start)) return "btn-start";
      if (pointInRect(px, py, state.buttons.instructions)) return "btn-instructions";
      if (pointInRect(px, py, state.buttons.soundMenu)) return "btn-sound";
      return null;
    }
    if (state.mode === "instructions") {
      return pointInRect(px, py, state.buttons.backMenu) ? "btn-back" : null;
    }
    if (state.mode === "paused") {
      if (pointInRect(px, py, state.buttons.resume)) return "btn-resume";
      if (pointInRect(px, py, state.buttons.restart)) return "btn-restart";
      if (pointInRect(px, py, state.buttons.soundPause)) return "btn-sound-pause";
      if (pointInRect(px, py, state.buttons.mainMenu)) return "btn-menu";
      return null;
    }
    if (state.mode === "levelcomplete") {
      return pointInRect(px, py, state.buttons.continueBtn) ? "btn-continue" : null;
    }
    if (state.mode === "gameover" || state.mode === "victory") {
      if (pointInRect(px, py, state.buttons.playAgain)) return "btn-again";
      if (pointInRect(px, py, state.buttons.endMenu)) return "btn-end-menu";
      return null;
    }
    for (const st of state.pods) {
      if (
        pointInRect(px, py, {
          x: st.x - st.w / 2,
          y: st.y - st.h / 2 - (st.row === "upper" ? 20 : 6),
          w: st.w,
          h: st.h + (st.row === "upper" ? 26 : 12),
        })
      ) {
        return `station-${st.id}`;
      }
    }
    return null;
  }

  muteBtn.addEventListener("click", () => {
    toggleMute();
    canvas.focus?.();
  });

  pauseBtn.addEventListener("click", () => {
    togglePause();
  });

  // ---------------------------------------------------------------------------
  // Update Loop
  // ---------------------------------------------------------------------------
  function update(dt) {
    state.time += dt;

    // Ambient starfield parallax (always active for living cockpit feel)
    for (const s of stars) {
      s.x -= s.speed * dt;
      if (s.x < -4) {
        s.x = WIDTH + 4;
        s.y = rand(46, 152);
      }
    }

    // Occasional distant shooting star
    if (Math.random() < dt * 0.25 && shootingStars.length < 2) {
      shootingStars.push({
        x: rand(120, WIDTH + 40),
        y: rand(52, 92),
        vx: -rand(160, 260),
        vy: rand(18, 42),
        life: rand(0.55, 0.9),
        maxLife: 0.9,
      });
    }
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const ss = shootingStars[i];
      ss.x += ss.vx * dt;
      ss.y += ss.vy * dt;
      ss.life -= dt;
      if (ss.life <= 0) shootingStars.splice(i, 1);
    }

    // Update ambient mist motes & reactor bubbles
    for (const m of ambientMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < 32) m.x = WIDTH - 32;
      if (m.x > WIDTH - 32) m.x = 32;
      if (m.y < 160) m.y = 444;
      if (m.y > 446) m.y = 160;
    }
    for (const b of coolantBubbles) {
      b.y -= b.speed * dt;
      if (b.y < 0) {
        b.y = 62;
        b.x = rand(-9, 9);
      }
    }

    // Screen shake, penalty flash & alert banner decay
    if (state.interactNoticeCooldown > 0) {
      state.interactNoticeCooldown = Math.max(0, state.interactNoticeCooldown - dt);
    }
    if (state.penaltyFlash > 0) {
      state.penaltyFlash = Math.max(0, state.penaltyFlash - dt * 1.4);
    }
    if (state.damageFlash > 0) {
      state.damageFlash = Math.max(0, state.damageFlash - dt * 1.5);
    }
    if (state.alertBanner) {
      state.alertBanner.timer -= dt;
      if (state.alertBanner.timer <= 0) state.alertBanner = null;
    }
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
      if (state.shakeTime === 0) state.shakeStrength = 0;
    }
    if (state.damageFlash > 0) {
      const dmgVig = ctx.createRadialGradient(450, 270, 210, 450, 270, 520);
      dmgVig.addColorStop(0, "rgba(0, 0, 0, 0)");
      dmgVig.addColorStop(1, `rgba(225, 29, 72, ${(state.damageFlash * 0.42).toFixed(3)})`);
      ctx.fillStyle = dmgVig;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    if (state.flashAlpha > 0) {
      state.flashAlpha = Math.max(0, state.flashAlpha - dt * 0.75);
    }

    // Update particles & floating combat/medical text
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i--) {
      const f = state.floats[i];
      f.y += f.vy * dt;
      f.life -= dt;
      if (f.life <= 0) state.floats.splice(i, 1);
    }

    // Handle smooth animated Level 1 -> Level 2 (and higher) environment transition
    if (state.levelTransition) {
      const tr = state.levelTransition;
      tr.timer += dt;
      if (!tr.swapped && tr.timer >= tr.duration * 0.5) {
        tr.swapped = true;
        // 1. Preserve player's score, saved count, bestCombo, and highScore untouched!
        // 2. Reset player position cleanly to center spawn
        resetDoctorPosition();
        // 3. Load the advanced environment (hull palette, stencils, and Level 2+ barriers)
        state.environmentLevel = tr.targetLevel;
        buildStaticInterior(tr.targetLevel);
        buildLevelHazards(tr.targetLevel);
        // 4. Clear transient VFX and initialize the new repair sequence
        state.particles.length = 0;
        state.sparkStreaks.length = 0;
        state.shockwaves.length = 0;
        state.repairBeams.length = 0;
        state.floats.length = 0;
        state.completedSummary = null;
        state.mode = "playing";
        loadRepairProtocol(state.ordersCompleted, true);
        syncButtons();
      }
      if (tr.timer >= tr.duration) {
        state.levelTransition = null;
      }
      return;
    }

    // Dynamically modulate sci-fi background ambience volume/tone
    const criticalNow = hasCriticalPatient() || state.missionTimer <= 15;
    AudioFX.updateAmbience(state.mode, criticalNow || isAdvancedEnvironment());

    // Rate-limited sci-fi emergency klaxon pulse while critical during active play
    if (state.mode === "playing" && criticalNow) {
      AudioFX.emergencyAlert();
    }

    // Always run gentle idle breathing animation even on title/pause/gameover
    state.doctor.idlePhase += dt;

    if (state.mode !== "playing") {
      const doc = state.doctor;
      const idleEase = 1 - Math.exp(-8 * dt);
      doc.moveBlend += (0 - doc.moveBlend) * idleEase;
      doc.tilt += (Math.sin(doc.idlePhase * 0.9) * 0.016 - doc.tilt) * idleEase;
      doc.frontBlend += (1 - doc.frontBlend) * idleEase;
      doc.backBlend += (0 - doc.backBlend) * idleEase;
      doc.squashY += (1 - doc.squashY) * (1 - Math.exp(-12 * dt));
      for (const pod of state.pods) {
        if (pod.flash > 0) pod.flash = Math.max(0, pod.flash - dt);
      }
      return;
    }

    // Doctor movement (smooth acceleration/deceleration with WASD / Arrow keys OR click-to-move)
    const doc = state.doctor;
    if (doc.interactFlash > 0) doc.interactFlash = Math.max(0, doc.interactFlash - dt);

    let mx = 0;
    let my = 0;
    if (state.keys.has("KeyA") || state.keys.has("ArrowLeft")) mx -= 1;
    if (state.keys.has("KeyD") || state.keys.has("ArrowRight")) mx += 1;
    if (state.keys.has("KeyW") || state.keys.has("ArrowUp")) my -= 1;
    if (state.keys.has("KeyS") || state.keys.has("ArrowDown")) my += 1;

    let targetVx = 0;
    let targetVy = 0;
    let blendRate = doc.decel;
    let moveDirX = 0;
    let moveDirY = 0;

    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      moveDirX = mx / len;
      moveDirY = my / len;
      targetVx = moveDirX * doc.speed;
      targetVy = moveDirY * doc.speed;
      blendRate = doc.accel;
    } else if (doc.autoTarget) {
      const dx = doc.autoTarget.x - doc.x;
      const dy = doc.autoTarget.y - doc.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 10) {
        doc.x = doc.autoTarget.x;
        doc.y = doc.autoTarget.y;
        doc.vx = 0;
        doc.vy = 0;
        const cb = doc.autoTarget.onArrive;
        doc.autoTarget = null;
        if (cb) cb();
      } else {
        moveDirX = dx / dist;
        moveDirY = dy / dist;
        const desiredSpeed = Math.min(doc.speed * 1.12, dist * 10);
        targetVx = moveDirX * desiredSpeed;
        targetVy = moveDirY * desiredSpeed;
        blendRate = doc.accel * 1.1;
      }
    }

    // Update movement direction immediately from active input vector
    if (moveDirX !== 0 || moveDirY !== 0) {
      if (Math.abs(moveDirX) > 0.1) {
        doc.facing = moveDirX > 0 ? 1 : -1;
      }
      if (Math.abs(moveDirX) >= Math.abs(moveDirY) * 0.85) {
        doc.direction = moveDirX > 0 ? "right" : "left";
      } else {
        doc.direction = moveDirY < 0 ? "up" : "down";
      }
    }

    // Frame-rate independent smooth exponential velocity interpolation
    const alpha = 1 - Math.exp(-blendRate * dt);
    doc.vx += (targetVx - doc.vx) * alpha;
    doc.vy += (targetVy - doc.vy) * alpha;

    // Snap tiny residual velocity to zero when idle
    if (Math.abs(doc.vx) < 0.8 && targetVx === 0) doc.vx = 0;
    if (Math.abs(doc.vy) < 0.8 && targetVy === 0) doc.vy = 0;

    // Smooth animation state transitions (idle <-> walk) + spring squash/stretch
    const currentSpeed = Math.hypot(doc.vx, doc.vy);
    const speedRatio = clamp(currentSpeed / doc.speed, 0, 1.15);
    const nextAnimState = currentSpeed > 18 || moveDirX !== 0 || moveDirY !== 0 ? "walk" : "idle";
    if (nextAnimState !== doc.animState) {
      doc.animState = nextAnimState;
      // Subtle snappy impulse when starting or stopping
      doc.squashVel += nextAnimState === "walk" ? 1.4 : -1.5;
    }

    const targetMoveBlend = nextAnimState === "walk" ? Math.max(0.25, speedRatio) : 0;
    doc.moveBlend += (targetMoveBlend - doc.moveBlend) * (1 - Math.exp(-(nextAnimState === "walk" ? 13 : 11) * dt));
    if (doc.moveBlend < 0.01 && nextAnimState === "idle") doc.moveBlend = 0;

    // Smooth directional pose blends (side / front / back) & turnaround squeeze
    const targetBack = doc.direction === "up" ? 1 : 0;
    const targetFront = doc.direction === "down" ? 1 : 0;
    doc.backBlend += (targetBack - doc.backBlend) * (1 - Math.exp(-13 * dt));
    doc.frontBlend += (targetFront - doc.frontBlend) * (1 - Math.exp(-13 * dt));
    doc.facingBlend += (doc.facing - doc.facingBlend) * (1 - Math.exp(-16 * dt));
    doc.turnSqueeze = 0.84 + 0.16 * Math.abs(doc.facingBlend);

    // Critically damped spring for squashY
    const springForce = (1 - doc.squashY) * 180;
    doc.squashVel = (doc.squashVel + springForce * dt) * Math.exp(-14 * dt);
    doc.squashY = clamp(doc.squashY + doc.squashVel * dt, 0.9, 1.1);

    // Advance walk cycle proportional to actual movement speed
    if (doc.moveBlend > 0.02) {
      doc.walkPhase += dt * (3.5 + speedRatio * 9.5);
    }

    // Subtle body lean: forward tilt when dashing left/right, gentle sway when idle
    const idleSway = Math.sin(doc.idlePhase * 1.1) * 0.016 * (1 - doc.moveBlend);
    const targetTilt = clamp(doc.vx / doc.speed, -1, 1) * 0.085 + idleSway;
    doc.tilt += (targetTilt - doc.tilt) * (1 - Math.exp(-14 * dt));

    // Apply movement using axis-separated rectangle (AABB) collision detection
    const prevX = doc.x;
    const prevY = doc.y;
    moveDoctorWithCollisions(doc.vx * dt, doc.vy * dt);

    // Subtle metallic thud when bumping into solid walls, barriers, or machinery
    if (doc.colliding && currentSpeed > 90) {
      AudioFX.wallBump();
    }

    // If auto-walk (click / 1-6) is physically blocked by a solid obstacle, stop cleanly
    if (doc.autoTarget) {
      const moved = Math.hypot(doc.x - prevX, doc.y - prevY);
      if (doc.colliding && moved < 0.6) {
        doc.autoStuckTimer = (doc.autoStuckTimer || 0) + dt;
        if (doc.autoStuckTimer > 0.32) {
          doc.autoTarget = null;
          doc.autoStuckTimer = 0;
          doc.vx = 0;
          doc.vy = 0;
          spawnFloat(doc.x, doc.y - 84, "PATH BLOCKED", "#fbbf24", 11);
        }
      } else {
        doc.autoStuckTimer = 0;
      }
    } else {
      doc.autoStuckTimer = 0;
    }

    // Footstep sync puffs + metallic mag-boot audio when sin(walkPhase) crosses zero while walking
    const sinNow = Math.sin(doc.walkPhase);
    if (
      doc.moveBlend > 0.35 &&
      ((doc.prevSinPhase < 0 && sinNow >= 0) || (doc.prevSinPhase > 0 && sinNow <= 0))
    ) {
      const footSide = sinNow >= 0 ? 1 : -1;
      doc.squashVel -= 0.72;
      AudioFX.footstep();
      state.particles.push({
        x: doc.x + footSide * 6,
        y: doc.y + 2,
        vx: -doc.vx * 0.1 + rand(-14, 14),
        vy: rand(-16, -4),
        life: 0.24,
        maxLife: 0.24,
        r: rand(1.6, 2.8),
        color: doc.held ? getTreatment(doc.held).color : "rgba(186, 230, 253, 0.7)",
      });
    }
    doc.prevSinPhase = sinNow;

    // Subtle low-G suit thruster puffs while moving quickly
    if (currentSpeed > 75) {
      doc.trailTimer -= dt;
      if (doc.trailTimer <= 0) {
        doc.trailTimer = 0.075;
        state.particles.push({
          x: doc.x - doc.facing * (doc.direction === "up" || doc.direction === "down" ? 0 : 12) + rand(-4, 4),
          y: doc.y - 10 + rand(-2, 2),
          vx: -doc.vx * 0.14 + rand(-10, 10),
          vy: rand(-10, 14),
          life: 0.26,
          maxLife: 0.26,
          r: rand(1.6, 2.9),
          color: doc.held ? getTreatment(doc.held).color : "#7dd3fc",
        });
      }
    } else {
      doc.trailTimer = 0;
    }

    // Update animated welding spark streaks (velocity-aligned + metallic bounce)
    for (let i = state.sparkStreaks.length - 1; i >= 0; i--) {
      const sp = state.sparkStreaks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 420 * dt;
      if (sp.y > 448 && sp.vy > 0) {
        sp.y = 448;
        sp.vy *= -0.45;
        sp.vx *= 0.72;
      }
      sp.life -= dt;
      if (sp.life <= 0) state.sparkStreaks.splice(i, 1);
    }

    // Update expanding holographic activation shockwaves
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.life -= dt;
      const p = 1 - clamp(sw.life / sw.maxLife, 0, 1);
      sw.r = 16 + (sw.maxR - 16) * (1 - Math.pow(1 - p, 2.2));
      if (sw.life <= 0) state.shockwaves.splice(i, 1);
    }

    // Mission countdown timer ticks during active play
    state.missionTimer = Math.max(0, state.missionTimer - dt);
    if (state.missionTimer <= 0) {
      endGame("MISSION TIME EXPIRED");
      return;
    }

    // Update continuous moving hazards & check player collisions
    updateHazards(dt);
    if (state.mode !== "playing") return;

    // Decay active repair laser beams
    for (let i = state.repairBeams.length - 1; i >= 0; i--) {
      state.repairBeams[i].life -= dt;
      if (state.repairBeams[i].life <= 0) state.repairBeams.splice(i, 1);
    }

    // Advance active channeling repair progress bar & continuous welding sparks
    if (state.activeRepair) {
      const targetSt = getStation(state.activeRepair.stationId);
      const dist = targetSt
        ? Math.hypot(state.doctor.x - targetSt.interactX, state.doctor.y - targetSt.interactY)
        : Infinity;

      if (!targetSt || dist > INTERACTION_RANGE + 14) {
        // Player stepped away — cancel cleanly
        spawnFloat(state.doctor.x, state.doctor.y - 84, "REPAIR CANCELLED", "#94a3b8", 11);
        state.activeRepair = null;
      } else {
        state.activeRepair.progress = clamp(
          state.activeRepair.progress + dt / state.activeRepair.duration,
          0,
          1
        );
        state.activeRepair.sparkTimer -= dt;
        const hitY = targetSt.row === "upper" ? targetSt.y + 6 : targetSt.y - 8;
        if (state.activeRepair.sparkTimer <= 0) {
          state.activeRepair.sparkTimer = 0.045;
          spawnSparks(targetSt.x + rand(-8, 8), hitY + rand(-5, 5), targetSt.color, 3, 210);
          AudioFX.repairTick();
        }
        if (state.activeRepair.progress >= 1) {
          const doneSt = targetSt;
          state.activeRepair = null;
          completeActiveRepair(doneSt);
        }
      }
    }

    // Update all 6 repair stations (both PRIMARY and SECONDARY emergencies spark & drain!)
    const required = getNextRequiredStation();
    const secondary = getSecondaryEmergencyStation();
    for (const st of state.pods) {
      if (st.flash > 0) st.flash = Math.max(0, st.flash - dt);
      if (st.activationAnim > 0) st.activationAnim = Math.max(0, st.activationAnim - dt * 1.15);
      if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - dt);

      const isPrimary = required && st.id === required.id;
      const isSecondary = secondary && st.id === secondary.id;
      if (!st.faulted || (!isPrimary && !isSecondary)) continue;

      // Pause integrity drain while actively welding this station
      const repairingThis = state.activeRepair && state.activeRepair.stationId === st.id;
      if (!repairingThis) {
        st.hp -= st.drainRate * dt;
        // Keep secondary emergency above failure floor until it promotes to Priority 1
        if (isSecondary && st.hp < 0.18) st.hp = 0.18;
      }
      st.sparkTimer -= dt;
      if (st.sparkTimer <= 0) {
        st.sparkTimer = isPrimary
          ? (st.hp < 0.3 ? rand(0.11, 0.22) : rand(0.28, 0.52))
          : rand(0.45, 0.85);
        spawnSparks(st.x + rand(-34, 34), st.y + rand(-18, 8), st.hp < 0.3 ? "#fb7185" : st.color, isPrimary ? 2 : 1, isPrimary ? 140 : 95);
      }

      if (isPrimary && st.hp <= 0) {
        // Required system timed out — lose 1 Ship Integrity and re-arm this step
        state.lives -= 1;
        state.combo = 0;
        st.flash = 0.75;
        st.flashColor = "#fb7185";
        triggerShake(10, 0.34);
        state.flashAlpha = 0.25;
        state.flashColor = "#fb7185";
        spawnParticles(st.x, st.y, "#fb7185", 26, 170);
        spawnFloat(st.x, st.y - (st.row === "upper" ? 50 : 40), `${st.shortCode} OFFLINE!`, "#fb7185", 16);
        AudioFX.criticalFail();
        pushAlert(
          "emergency",
          "EMERGENCY ALERT  •  SYSTEM FAILURE",
          `${st.label} went offline! Ship integrity -1 (${state.lives} remaining).`,
          3.4,
          true
        );

        if (state.lives <= 0) {
          endGame("SHIP INTEGRITY LOST");
          return;
        }
        // Re-arm the required step so the repair sequence never deadlocks
        const maxTime = clamp(20 - (state.shift - 1) * 1.15, 9.5, 20);
        st.hp = 1;
        st.drainRate = 1 / maxTime;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering — Futuristic Spaceship Med-Bay (900x540)
  // ---------------------------------------------------------------------------
  function roundedPath(c, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + radius, y);
    c.arcTo(x + w, y, x + w, y + h, radius);
    c.arcTo(x + w, y + h, x, y + h, radius);
    c.arcTo(x, y + h, x, y, radius);
    c.arcTo(x, y, x + w, y, radius);
    c.closePath();
  }

  function drawRivet(c, x, y, r = 1.6) {
    c.fillStyle = "rgba(2, 6, 14, 0.85)";
    c.beginPath();
    c.arc(x + 0.5, y + 0.7, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#3a5170";
    c.beginPath();
    c.arc(x, y, r * 0.82, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(203, 224, 245, 0.45)";
    c.beginPath();
    c.arc(x - r * 0.25, y - r * 0.25, r * 0.34, 0, Math.PI * 2);
    c.fill();
  }

  function drawHazardStripe(c, x, y, w, h, stripeW = 10, darkCol = "#090f1a", warnCol = "rgba(245, 158, 11, 0.72)") {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.fillStyle = darkCol;
    c.fillRect(x, y, w, h);
    c.fillStyle = warnCol;
    for (let sx = x - h - stripeW; sx < x + w + h; sx += stripeW * 2) {
      c.beginPath();
      c.moveTo(sx, y + h);
      c.lineTo(sx + stripeW, y + h);
      c.lineTo(sx + stripeW + h, y);
      c.lineTo(sx + h, y);
      c.closePath();
      c.fill();
    }
    c.restore();
  }

  function buildStaticInterior(envLevel = state.environmentLevel || 1) {
    const advanced = envLevel >= 2;
    const off = document.createElement("canvas");
    off.width = WIDTH;
    off.height = HEIGHT;
    const c = off.getContext("2d");

    // -----------------------------------------------------------------------
    // 1. Dark Gunmetal Bulkhead Base (Cobalt-Violet tint in Level 2+ Advanced Sector)
    // -----------------------------------------------------------------------
    const wallGrad = c.createLinearGradient(0, 44, 0, 326);
    if (advanced) {
      wallGrad.addColorStop(0, "#120c26");
      wallGrad.addColorStop(0.28, "#191334");
      wallGrad.addColorStop(0.58, "#12102b");
      wallGrad.addColorStop(1, "#070917");
    } else {
      wallGrad.addColorStop(0, "#0b1322");
      wallGrad.addColorStop(0.28, "#0f1b2e");
      wallGrad.addColorStop(0.58, "#0c1626");
      wallGrad.addColorStop(1, "#060c16");
    }
    c.fillStyle = wallGrad;
    c.fillRect(0, 44, WIDTH, 282);

    // Subtle horizontal brushed-metal wall grain
    for (let y = 46; y < 326; y += 3) {
      c.fillStyle = y % 6 === 0 ? "rgba(255, 255, 255, 0.015)" : "rgba(0, 0, 0, 0.06)";
      c.fillRect(0, y, WIDTH, 1);
    }

    // Punch transparent observation window aperture (x=40..860, y=54..148)
    const winX = 40;
    const winY = 54;
    const winW = WIDTH - 80;
    const winH = 94;

    c.save();
    c.globalCompositeOperation = "destination-out";
    roundedPath(c, winX, winY, winW, winH, 10);
    c.fill();
    c.restore();

    // Heavy beveled titanium window frame & reinforced structural mullions
    c.save();
    roundedPath(c, winX, winY, winW, winH, 10);
    c.strokeStyle = "#1c2d45";
    c.lineWidth = 10;
    c.stroke();
    c.strokeStyle = "#040812";
    c.lineWidth = 3;
    c.stroke();
    roundedPath(c, winX + 1, winY + 1, winW - 2, winH - 2, 9);
    c.strokeStyle = "rgba(56, 189, 248, 0.34)";
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();

    // Angled window support ribs / mullions
    for (const mx of [296, 592]) {
      const mGrad = c.createLinearGradient(mx, winY, mx + 14, winY);
      mGrad.addColorStop(0, "#0a1220");
      mGrad.addColorStop(0.5, "#1f324d");
      mGrad.addColorStop(1, "#080f1a");
      c.fillStyle = mGrad;
      c.fillRect(mx, winY - 2, 14, winH + 4);
      c.strokeStyle = "rgba(56, 189, 248, 0.16)";
      c.lineWidth = 1;
      c.strokeRect(mx, winY - 2, 14, winH + 4);
      drawRivet(c, mx + 7, winY + 8, 1.4);
      drawRivet(c, mx + 7, winY + winH - 8, 1.4);
    }

    // Subtle glass glare & corner gusset plates inside window aperture
    c.save();
    roundedPath(c, winX, winY, winW, winH, 10);
    c.clip();
    const glare = c.createLinearGradient(winX, winY, winX + 240, winY + winH);
    glare.addColorStop(0, "rgba(186, 230, 253, 0.08)");
    glare.addColorStop(0.4, "rgba(186, 230, 253, 0.015)");
    glare.addColorStop(1, "rgba(0, 0, 0, 0)");
    c.fillStyle = glare;
    c.fillRect(winX, winY, winW, winH);

    // Corner armored gussets
    c.fillStyle = "#0e1a2c";
    const gussets = [
      [[winX, winY], [winX + 26, winY], [winX, winY + 26]],
      [[winX + winW, winY], [winX + winW - 26, winY], [winX + winW, winY + 26]],
      [[winX, winY + winH], [winX + 26, winY + winH], [winX, winY + winH - 26]],
      [[winX + winW, winY + winH], [winX + winW - 26, winY + winH], [winX + winW, winY + winH - 26]],
    ];
    for (const tri of gussets) {
      c.beginPath();
      c.moveTo(tri[0][0], tri[0][1]);
      c.lineTo(tri[1][0], tri[1][1]);
      c.lineTo(tri[2][0], tri[2][1]);
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(56, 189, 248, 0.2)";
      c.lineWidth = 1;
      c.stroke();
    }

    // Overhead draped cable arcs in upper window corners
    c.strokeStyle = "#060b14";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(winX + 8, winY + 2);
    c.quadraticCurveTo(winX + 80, winY + 24, winX + 150, winY - 2);
    c.moveTo(winX + winW - 8, winY + 2);
    c.quadraticCurveTo(winX + winW - 80, winY + 24, winX + winW - 150, winY - 2);
    c.stroke();
    c.strokeStyle = "rgba(56, 189, 248, 0.28)";
    c.lineWidth = 1;
    c.stroke();
    c.restore();

    // -----------------------------------------------------------------------
    // 2. Ceiling Overhang Beam, Vent Louvers & Horizontal Conduit Pipes
    // -----------------------------------------------------------------------
    const ceilGrad = c.createLinearGradient(0, 44, 0, 56);
    ceilGrad.addColorStop(0, "#152338");
    ceilGrad.addColorStop(1, "#070e1a");
    c.fillStyle = ceilGrad;
    c.fillRect(0, 44, WIDTH, 11);
    c.fillStyle = "rgba(56, 189, 248, 0.24)";
    c.fillRect(0, 54, WIDTH, 1);

    // Lower bulkhead ledge directly beneath window (y=149..163)
    const ledgeGrad = c.createLinearGradient(0, 149, 0, 164);
    ledgeGrad.addColorStop(0, "#243752");
    ledgeGrad.addColorStop(0.4, "#121f33");
    ledgeGrad.addColorStop(1, "#060c16");
    c.fillStyle = ledgeGrad;
    c.fillRect(0, 149, WIDTH, 15);
    c.fillStyle = "rgba(56, 189, 248, 0.34)";
    c.fillRect(28, 160, WIDTH - 56, 1.5);

    // Overhead recessed vent louver grilles along ledge
    for (const vx of [150, 415, 680]) {
      roundedPath(c, vx, 151, 70, 7, 2);
      c.fillStyle = "#040812";
      c.fill();
      for (let i = 6; i < 66; i += 6) {
        c.fillStyle = "#1d2f49";
        c.fillRect(vx + i, 152, 2, 5);
      }
    }

    // -----------------------------------------------------------------------
    // 3. Paneled Mid-Bulkhead Wall with Structural Buttresses & Rivets
    // -----------------------------------------------------------------------
    const wallPanels = [
      { x: 0, w: 92 },
      { x: 92, w: 185 },
      { x: 277, w: 81 },
      { x: 358, w: 184 },
      { x: 542, w: 81 },
      { x: 623, w: 184 },
      { x: 807, w: 93 },
    ];
    for (const p of wallPanels) {
      c.fillStyle = "rgba(255, 255, 255, 0.018)";
      c.fillRect(p.x + 2, 165, p.w - 4, 156);
      c.strokeStyle = "rgba(2, 6, 14, 0.8)";
      c.lineWidth = 2;
      c.strokeRect(p.x + 0.5, 164, p.w - 1, 159);
      // Inner subtle bevel highlight
      c.strokeStyle = "rgba(125, 211, 252, 0.06)";
      c.lineWidth = 1;
      c.strokeRect(p.x + 3, 166, p.w - 6, 155);
      // Corner rivets
      drawRivet(c, p.x + 7, 171, 1.3);
      drawRivet(c, p.x + p.w - 7, 171, 1.3);
      drawRivet(c, p.x + 7, 316, 1.3);
      drawRivet(c, p.x + p.w - 7, 316, 1.3);
    }

    // Horizontal armored pipes running behind pods
    for (const py of [212, 224, 304]) {
      const pGrad = c.createLinearGradient(0, py - 3, 0, py + 4);
      pGrad.addColorStop(0, "#334b6b");
      pGrad.addColorStop(0.5, "#152338");
      pGrad.addColorStop(1, "#050b14");
      c.fillStyle = pGrad;
      c.fillRect(84, py - 3, WIDTH - 168, 7);
    }

    // Heavy left & right vertical side wall bulkheads
    for (const side of ["left", "right"]) {
      const sx = side === "left" ? 0 : WIDTH - 26;
      const sg = c.createLinearGradient(sx, 0, sx + 26, 0);
      if (side === "left") {
        sg.addColorStop(0, "#1c2d45");
        sg.addColorStop(0.6, "#0d1829");
        sg.addColorStop(1, "#050b14");
      } else {
        sg.addColorStop(0, "#050b14");
        sg.addColorStop(0.4, "#0d1829");
        sg.addColorStop(1, "#1c2d45");
      }
      c.fillStyle = sg;
      c.fillRect(sx, 44, 26, 282);

      // Vertical glowing side rail accents
      c.fillStyle = "rgba(56, 189, 248, 0.25)";
      c.fillRect(side === "left" ? 21 : WIDTH - 23, 56, 2, 258);

      // Ribbed bracing segments
      for (let ry = 66; ry < 318; ry += 38) {
        c.fillStyle = "rgba(2, 6, 14, 0.7)";
        c.fillRect(sx + 2, ry, 22, 3);
        c.fillStyle = "rgba(125, 211, 252, 0.08)";
        c.fillRect(sx + 2, ry + 3, 22, 1);
      }
    }

    // -----------------------------------------------------------------------
    // 4. Left Machinery Bay: Bio-Coolant Reactor & Bio-Flora Terrarium Alcove
    // -----------------------------------------------------------------------
    // Armored backing frame
    roundedPath(c, 28, 174, 58, 144, 6);
    const lMach = c.createLinearGradient(28, 174, 86, 174);
    lMach.addColorStop(0, "#182840");
    lMach.addColorStop(0.5, "#0e192a");
    lMach.addColorStop(1, "#08101d");
    c.fillStyle = lMach;
    c.fill();
    c.strokeStyle = "rgba(56, 189, 248, 0.28)";
    c.lineWidth = 1.4;
    c.stroke();

    // Bio-coolant glass cylinder frame (fluid animated dynamically)
    roundedPath(c, 36, 198, 24, 70, 8);
    c.fillStyle = "#030a14";
    c.fill();
    c.strokeStyle = "rgba(45, 212, 191, 0.45)";
    c.lineWidth = 1.4;
    c.stroke();

    // Cylinder end caps
    roundedPath(c, 33, 192, 30, 8, 3);
    c.fillStyle = "#223652";
    c.fill();
    roundedPath(c, 33, 266, 30, 8, 3);
    c.fillStyle = "#192a42";
    c.fill();

    // Secondary sealed Bio-Flora Terrarium tube (futuristic decoration)
    roundedPath(c, 65, 208, 15, 58, 6);
    c.fillStyle = "#051412";
    c.fill();
    c.strokeStyle = "rgba(52, 211, 153, 0.36)";
    c.lineWidth = 1.2;
    c.stroke();

    // Lower valve & gauge housing
    c.fillStyle = "#142238";
    roundedPath(c, 34, 279, 46, 26, 4);
    c.fill();
    c.strokeStyle = "rgba(125, 211, 252, 0.2)";
    c.lineWidth = 1;
    c.stroke();

    // Pressure gauge bezel (needle animated dynamically)
    c.beginPath();
    c.arc(49, 292, 9, 0, Math.PI * 2);
    c.fillStyle = "#040a14";
    c.fill();
    c.strokeStyle = "#4b6a91";
    c.lineWidth = 1.4;
    c.stroke();

    // Tiny red shutoff valve wheel
    c.strokeStyle = "#f43f5e";
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(70, 292, 5.5, 0, Math.PI * 2);
    c.stroke();

    c.font = '700 7.5px "Cascadia Code", Consolas, monospace';
    c.textAlign = "center";
    c.fillStyle = "rgba(45, 212, 191, 0.78)";
    c.fillText("CRYO-A", 57, 186);

    // -----------------------------------------------------------------------
    // 5. Right Machinery Bay: Cryo-Turbine, Capacitor Rack & O2 Tank
    // -----------------------------------------------------------------------
    roundedPath(c, 814, 174, 58, 144, 6);
    const rMach = c.createLinearGradient(814, 174, 872, 174);
    rMach.addColorStop(0, "#08101d");
    rMach.addColorStop(0.5, "#0e192a");
    rMach.addColorStop(1, "#182840");
    c.fillStyle = rMach;
    c.fill();
    c.strokeStyle = "rgba(56, 189, 248, 0.28)";
    c.lineWidth = 1.4;
    c.stroke();

    c.font = '700 7.5px "Cascadia Code", Consolas, monospace';
    c.textAlign = "center";
    c.fillStyle = "rgba(251, 191, 36, 0.78)";
    c.fillText("O2-SCRUB", 843, 186);

    // Circular cryo-turbine fan duct (blades animated dynamically)
    c.beginPath();
    c.arc(843, 219, 20, 0, Math.PI * 2);
    c.fillStyle = "#030710";
    c.fill();
    c.strokeStyle = "#314b70";
    c.lineWidth = 3;
    c.stroke();

    // Recessed vertical capacitor rack frame (cells animated dynamically)
    roundedPath(c, 822, 248, 22, 54, 4);
    c.fillStyle = "#050b14";
    c.fill();
    c.strokeStyle = "rgba(56, 189, 248, 0.24)";
    c.lineWidth = 1;
    c.stroke();

    // Emergency pressurized O2 cylinder beside rack
    roundedPath(c, 850, 252, 14, 48, 6);
    const tankGrad = c.createLinearGradient(850, 252, 864, 252);
    tankGrad.addColorStop(0, "#0d293a");
    tankGrad.addColorStop(0.45, "#38bdf8");
    tankGrad.addColorStop(1, "#0b2030");
    c.fillStyle = tankGrad;
    c.fill();
    c.fillStyle = "#0f172a";
    c.fillRect(850, 272, 14, 8);
    c.fillStyle = "#e0f2fe";
    c.fillRect(853, 247, 8, 5);

    // -----------------------------------------------------------------------
    // 6. Control Console Chassis Between Pods (live screens animated later)
    // -----------------------------------------------------------------------
    for (const cx of [285, 550]) {
      roundedPath(c, cx, 168, 65, 148, 7);
      const consGrad = c.createLinearGradient(cx, 168, cx, 316);
      consGrad.addColorStop(0, "#15253d");
      consGrad.addColorStop(0.5, "#0d182b");
      consGrad.addColorStop(1, "#08111e");
      c.fillStyle = consGrad;
      c.fill();
      c.strokeStyle = "rgba(56, 189, 248, 0.3)";
      c.lineWidth = 1.4;
      c.stroke();
      drawRivet(c, cx + 6, 174, 1.2);
      drawRivet(c, cx + 59, 174, 1.2);
      drawRivet(c, cx + 6, 310, 1.2);
      drawRivet(c, cx + 59, 310, 1.2);

      // Sloped keyboard bezel cutout
      roundedPath(c, cx + 6, 280, 53, 26, 4);
      c.fillStyle = "#050b14";
      c.fill();
      c.strokeStyle = "rgba(56, 189, 248, 0.18)";
      c.lineWidth = 1;
      c.stroke();
    }

    // -----------------------------------------------------------------------
    // 7. Detailed Metallic Deck Floor (y = 324..456)
    // -----------------------------------------------------------------------
    const floorTop = 324;
    const floorH = 132;
    const floorGrad = c.createLinearGradient(0, floorTop, 0, floorTop + floorH);
    floorGrad.addColorStop(0, "#091220");
    floorGrad.addColorStop(0.22, "#101d30");
    floorGrad.addColorStop(0.52, "#142339");
    floorGrad.addColorStop(0.84, "#0d182a");
    floorGrad.addColorStop(1, "#070e1a");
    c.fillStyle = floorGrad;
    c.fillRect(0, floorTop, WIDTH, floorH);

    // Subtle brushed steel floor reflection sheen
    const sheen = c.createRadialGradient(450, 384, 30, 450, 384, 420);
    sheen.addColorStop(0, "rgba(56, 189, 248, 0.08)");
    sheen.addColorStop(0.6, "rgba(45, 212, 191, 0.025)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0)");
    c.fillStyle = sheen;
    c.fillRect(0, floorTop, WIDTH, floorH);

    // Perspective metallic plate seams with top-rim bevel highlights
    const rowYs = [324, 348, 370, 404, 430, 452];
    for (const ry of rowYs) {
      c.strokeStyle = "rgba(2, 6, 14, 0.85)";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(0, ry);
      c.lineTo(WIDTH, ry);
      c.stroke();
      c.strokeStyle = "rgba(148, 192, 232, 0.075)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, ry + 1.5);
      c.lineTo(WIDTH, ry + 1.5);
      c.stroke();
    }

    for (let i = -1; i <= 11; i++) {
      const topX = i * 90;
      const botX = 450 + (topX - 450) * 1.24;
      c.strokeStyle = "rgba(2, 6, 14, 0.72)";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(topX, floorTop);
      c.lineTo(botX, floorTop + floorH);
      c.stroke();
      c.strokeStyle = "rgba(148, 192, 232, 0.065)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(topX + 1.5, floorTop);
      c.lineTo(botX + 1.5, floorTop + floorH);
      c.stroke();
    }

    // Panel corner rivets across the metallic floor
    for (let i = 1; i <= 9; i++) {
      const rxTop = i * 90;
      const rxMid = 450 + (rxTop - 450) * 1.07;
      const rxBot = 450 + (rxTop - 450) * 1.18;
      drawRivet(c, rxTop - 7, 353, 1.3);
      drawRivet(c, rxTop + 7, 353, 1.3);
      drawRivet(c, rxMid - 7, 409, 1.3);
      drawRivet(c, rxMid + 7, 409, 1.3);
      drawRivet(c, rxBot - 7, 435, 1.3);
      drawRivet(c, rxBot + 7, 435, 1.3);
    }

    // Central Recessed Anti-Slip Metallic Grate Walkway (reveals under-floor pipes)
    const gx = 78;
    const gy = 372;
    const gw = WIDTH - 156;
    const gh = 30;
    roundedPath(c, gx, gy, gw, gh, 4);
    c.fillStyle = "#040812";
    c.fill();

    // Glowing under-floor coolant conduits visible through grate
    c.fillStyle = "rgba(45, 212, 191, 0.22)";
    c.fillRect(gx + 6, gy + 7, gw - 12, 4);
    c.fillStyle = "rgba(56, 189, 248, 0.18)";
    c.fillRect(gx + 6, gy + 19, gw - 12, 4);

    // Cross-hatch metallic grating bars
    c.save();
    roundedPath(c, gx, gy, gw, gh, 4);
    c.clip();
    c.strokeStyle = "#1d2f48";
    c.lineWidth = 1.6;
    for (let x = gx - gh; x < gx + gw + gh; x += 12) {
      c.beginPath();
      c.moveTo(x, gy + gh);
      c.lineTo(x + gh, gy);
      c.moveTo(x, gy);
      c.lineTo(x + gh, gy + gh);
      c.stroke();
    }
    c.restore();

    roundedPath(c, gx, gy, gw, gh, 4);
    c.strokeStyle = "rgba(125, 211, 252, 0.22)";
    c.lineWidth = 1.4;
    c.stroke();

    // Hazard Chevron Strips edging pod dock & supply deck
    drawHazardStripe(c, 0, 324, WIDTH, 6, 11, "#070d17", "rgba(245, 158, 11, 0.65)");
    drawHazardStripe(c, 0, 446, WIDTH, 6, 11, "#070d17", "rgba(245, 158, 11, 0.55)");

    // Glowing Floor Guide LED Strips from Supply Dispensers toward Pods
    for (const tr of TREATMENTS) {
      c.save();
      c.strokeStyle = tr.glow;
      c.globalAlpha = 0.35;
      c.lineWidth = 3;
      c.setLineDash([8, 6]);
      c.beginPath();
      c.moveTo(tr.x, 444);
      c.lineTo(tr.x, 405);
      c.stroke();
      c.restore();
    }

    // Floor edge junction boxes & braided cables (outside walkable bounds!)
    for (const jx of [4, 856]) {
      roundedPath(c, jx, 344, 40, 34, 4);
      c.fillStyle = "#101c2f";
      c.fill();
      c.strokeStyle = "#2b4263";
      c.lineWidth = 1.5;
      c.stroke();
      drawRivet(c, jx + 6, 350, 1.3);
      drawRivet(c, jx + 34, 350, 1.3);
      drawRivet(c, jx + 6, 372, 1.3);
      drawRivet(c, jx + 34, 372, 1.3);
      c.fillStyle = jx < 100 ? "rgba(45, 212, 191, 0.7)" : "rgba(245, 158, 11, 0.75)";
      c.fillRect(jx + 12, 358, 16, 4);

      // Thick braided floor cables feeding machinery bays
      c.strokeStyle = "#050911";
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(jx + 20, 378);
      c.lineTo(jx + 20, 444);
      c.stroke();
      c.strokeStyle = jx < 100 ? "rgba(45, 212, 191, 0.35)" : "rgba(245, 158, 11, 0.3)";
      c.lineWidth = 1.5;
      c.stroke();

      // Low-profile glowing floor corner bollard
      roundedPath(c, jx + 8, 412, 24, 24, 5);
      c.fillStyle = "#0b1424";
      c.fill();
      c.strokeStyle = "rgba(56, 189, 248, 0.35)";
      c.lineWidth = 1.2;
      c.stroke();
    }

    // Crisp diegetic deck stencils (change automatically in Level 2+ Advanced Sector)
    c.font = '700 9px "Cascadia Code", Consolas, monospace';
    c.textAlign = "left";
    c.fillStyle = advanced ? "rgba(196, 181, 253, 0.45)" : "rgba(126, 163, 196, 0.38)";
    c.fillText(advanced ? "SEC-07 // ADVANCED DECK" : "SEC-04 // PRESSURIZED", 56, 440);
    c.textAlign = "right";
    c.fillText(
      envLevel === 2
        ? "HIGH VOLTAGE • 4-STEP SEQ"
        : advanced
          ? "HIGH VOLTAGE • 6 SYSTEMS"
          : "O2 98.4%  •  18.2°C",
      WIDTH - 56,
      440
    );
    c.textAlign = "center";
    c.fillStyle = advanced ? "rgba(251, 191, 36, 0.36)" : "rgba(125, 211, 252, 0.28)";
    c.fillText(advanced ? "CORE WING // FULL PROTOCOL" : "CORRIDOR A // TRIAGE ZONE", 450, 390);

    // Subtle amber-gold accent stripe, scorch wear, cracks & red warning rails in Advanced Sector
    if (advanced) {
      c.fillStyle = "rgba(167, 139, 250, 0.52)";
      c.fillRect(28, 160, WIDTH - 56, 2);
      c.fillStyle = "rgba(244, 63, 94, 0.52)";
      c.fillRect(0, 54, WIDTH, 2);

      // Scorch blast marks & damaged casing smudges beside left/right machinery bays
      for (const sm of [
        { x: 90, y: 294, r: 34 },
        { x: 810, y: 240, r: 36 },
        { x: 504, y: 422, r: 32 },
        { x: 396, y: 346, r: 24 },
      ]) {
        const sc = c.createRadialGradient(sm.x, sm.y, 4, sm.x, sm.y, sm.r);
        sc.addColorStop(0, "rgba(0, 0, 0, 0.62)");
        sc.addColorStop(0.55, "rgba(24, 8, 12, 0.34)");
        sc.addColorStop(1, "rgba(0, 0, 0, 0)");
        c.fillStyle = sc;
        c.beginPath();
        c.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
        c.fill();
      }

      // Cracked metallic deck floor fracture lines
      c.strokeStyle = "rgba(2, 6, 14, 0.88)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(476, 408);
      c.lineTo(498, 422);
      c.lineTo(522, 416);
      c.lineTo(542, 434);
      c.moveTo(148, 342);
      c.lineTo(164, 354);
      c.lineTo(156, 370);
      c.moveTo(740, 344);
      c.lineTo(762, 358);
      c.lineTo(754, 372);
      c.stroke();

      // Snapped dangling coolant cable drooping from ceiling corner
      c.strokeStyle = "#080e1a";
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(222, 54);
      c.quadraticCurveTo(234, 82, 224, 108);
      c.moveTo(682, 54);
      c.quadraticCurveTo(670, 76, 678, 98);
      c.stroke();
      c.strokeStyle = "#fb7185";
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(224, 104);
      c.lineTo(221, 112);
      c.moveTo(678, 94);
      c.lineTo(681, 102);
      c.stroke();

      // Recessed red warning floor edge strips
      c.fillStyle = "rgba(244, 63, 94, 0.38)";
      c.fillRect(0, 330, WIDTH, 2);
      c.fillRect(0, 444, WIDTH, 2);
    }

    // Subtle dark corner ambient occlusion vignette around bay interior
    const ao = c.createRadialGradient(450, 290, 260, 450, 290, 560);
    ao.addColorStop(0, "rgba(0, 0, 0, 0)");
    ao.addColorStop(1, "rgba(2, 5, 12, 0.56)");
    c.fillStyle = ao;
    c.fillRect(0, 44, WIDTH, 410);

    staticInteriorCanvas = off;
  }

  function hasCriticalPatient() {
    return state.mode === "playing" && state.pods.some((s) => s.faulted && s.hp < 0.3);
  }

  function drawSpaceViewport() {
    const winX = 40;
    const winY = 54;
    const winW = WIDTH - 80;
    const winH = 94;

    ctx.save();
    roundRect(winX, winY, winW, winH, 10);
    ctx.clip();

    const spaceGrad = ctx.createLinearGradient(0, winY, WIDTH, winY + winH);
    spaceGrad.addColorStop(0, "#01040c");
    spaceGrad.addColorStop(0.45, "#061024");
    spaceGrad.addColorStop(0.78, "#0b1a36");
    spaceGrad.addColorStop(1, "#030712");
    ctx.fillStyle = spaceGrad;
    ctx.fillRect(winX, winY, winW, winH);

    // Deep nebula clouds (shifts to violet/gold deep-sector nebula in Level 2+)
    const advSpace = isAdvancedEnvironment();
    const neb1 = ctx.createRadialGradient(210, 92, 10, 210, 92, 185);
    neb1.addColorStop(0, advSpace ? "rgba(167, 139, 250, 0.26)" : "rgba(56, 189, 248, 0.22)");
    neb1.addColorStop(0.5, advSpace ? "rgba(251, 191, 36, 0.09)" : "rgba(45, 212, 191, 0.08)");
    neb1.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = neb1;
    ctx.fillRect(winX, winY, winW, winH);

    const neb2 = ctx.createRadialGradient(680, 96, 10, 680, 96, 200);
    neb2.addColorStop(0, "rgba(129, 140, 248, 0.2)");
    neb2.addColorStop(0.55, "rgba(244, 63, 94, 0.08)");
    neb2.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = neb2;
    ctx.fillRect(winX, winY, winW, winH);

    // Distant ringed planet
    ctx.save();
    ctx.translate(716, 104);
    ctx.rotate(-0.22);
    ctx.strokeStyle = "rgba(125, 211, 252, 0.34)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 11, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    const pGrad = ctx.createRadialGradient(-10, -12, 4, 0, 0, 30);
    pGrad.addColorStop(0, "#7dd3fc");
    pGrad.addColorStop(0.52, "#1c4575");
    pGrad.addColorStop(1, "#071225");
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 11, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    // Stars
    for (const s of stars) {
      const tw = 0.6 + 0.4 * Math.sin(state.time * 2.1 + s.twinkleOffset);
      ctx.fillStyle = `rgba(226, 244, 255, ${(s.alpha * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shooting stars
    for (const ss of shootingStars) {
      const a = clamp(ss.life / ss.maxLife, 0, 1);
      const grad = ctx.createLinearGradient(ss.x, ss.y, ss.x - ss.vx * 0.16, ss.y - ss.vy * 0.16);
      grad.addColorStop(0, `rgba(224, 242, 254, ${a.toFixed(3)})`);
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ss.x, ss.y);
      ctx.lineTo(ss.x - ss.vx * 0.16, ss.y - ss.vy * 0.16);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawDynamicMachinery(emergency) {
    const t = state.time;

    // 1. Left Bio-Coolant Fluid & Bubbles
    ctx.save();
    roundRect(38, 200, 20, 66, 6);
    ctx.clip();
    const fillPct = 0.72 + Math.sin(t * 1.4) * 0.05;
    const fillH = 66 * fillPct;
    const fluidY = 266 - fillH;
    const fGrad = ctx.createLinearGradient(38, fluidY, 58, 266);
    if (emergency) {
      fGrad.addColorStop(0, "rgba(251, 113, 133, 0.8)");
      fGrad.addColorStop(1, "rgba(136, 19, 55, 0.92)");
    } else {
      fGrad.addColorStop(0, "rgba(45, 212, 191, 0.82)");
      fGrad.addColorStop(1, "rgba(14, 116, 144, 0.92)");
    }
    ctx.fillStyle = fGrad;
    ctx.fillRect(38, fluidY, 20, fillH);

    // Rising bubbles
    ctx.fillStyle = "rgba(224, 255, 250, 0.58)";
    for (const b of coolantBubbles) {
      const by = 204 + b.y;
      if (by > fluidY + 2 && by < 264) {
        ctx.beginPath();
        ctx.arc(48 + b.x * 0.7, by, b.r * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Soft glow emitted by coolant tank onto surrounding wall
    const tankGlow = ctx.createRadialGradient(48, 234, 4, 48, 234, 46);
    tankGlow.addColorStop(0, emergency ? "rgba(244, 63, 94, 0.18)" : "rgba(45, 212, 191, 0.16)");
    tankGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = tankGlow;
    ctx.fillRect(2, 188, 92, 94);

    // 2. Left Bio-Flora Hydroponic Terrarium Tube (futuristic living decor)
    const sway = Math.sin(t * 1.1) * 2;
    ctx.save();
    roundRect(66, 209, 13, 56, 5);
    ctx.clip();
    const plantGlow = ctx.createLinearGradient(66, 209, 66, 265);
    plantGlow.addColorStop(0, "rgba(52, 211, 153, 0.14)");
    plantGlow.addColorStop(1, "rgba(6, 78, 59, 0.55)");
    ctx.fillStyle = plantGlow;
    ctx.fillRect(66, 209, 13, 56);
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(72.5, 263);
    ctx.quadraticCurveTo(72.5 + sway, 244, 72.5 - sway * 0.5, 224);
    ctx.stroke();
    // Little fern leaves
    ctx.fillStyle = "#6ee7b7";
    for (let i = 0; i < 4; i++) {
      const ly = 254 - i * 8;
      const dir = i % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(72.5 + dir * 3 + sway * 0.25, ly, 3.2, 1.5, dir * -0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Animated pressure gauge needle (left bay)
    const needleAngle = -2.2 + (emergency ? Math.sin(t * 14) * 0.45 + 1.6 : Math.sin(t * 2.1) * 0.35 + 0.9);
    ctx.strokeStyle = emergency ? "#fb7185" : "#fbbf24";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(49, 292);
    ctx.lineTo(49 + Math.cos(needleAngle) * 6.5, 292 + Math.sin(needleAngle) * 6.5);
    ctx.stroke();

    // 4. Right Cryo-Turbine Spinning Fan Blades
    ctx.save();
    ctx.translate(843, 219);
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(t * (emergency ? 7.5 : 2.8));
    for (let i = 0; i < 5; i++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.fillStyle = "#2d4466";
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(15, -6);
      ctx.lineTo(17, 2);
      ctx.lineTo(0, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = emergency ? "#fb7185" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5. Right Vertical Capacitor LED Bank
    for (let i = 0; i < 6; i++) {
      const cy = 294 - i * 8;
      const lit = (Math.floor(t * (emergency ? 8 : 3)) + i) % 6 !== 0;
      ctx.fillStyle = !lit
        ? "#101b2c"
        : emergency
          ? i >= 4 ? "#f43f5e" : "#f59e0b"
          : i >= 4 ? "#38bdf8" : "#2dd4bf";
      ctx.fillRect(825, cy, 16, 4.5);
    }
  }

  function drawControlPanels(emergency) {
    const t = state.time;

    // --- Left Gap Console (x=285..350): Vital Signs & Bio-Scan ---
    drawWallMonitor(291, 178, 53, 30, emergency ? "#fb7185" : "#2dd4bf", 0);

    // Middle Bio-Anatomy scan screen
    roundedPath(ctx, 291, 214, 53, 58, 4);
    ctx.fillStyle = "#030a14";
    ctx.fill();
    ctx.strokeStyle = emergency ? "rgba(244, 63, 94, 0.5)" : "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Minimalist sci-fi silhouette + sweeping scan bar
    const scanY = 218 + ((t * 28) % 48);
    ctx.fillStyle = emergency ? "rgba(251, 113, 133, 0.25)" : "rgba(56, 189, 248, 0.22)";
    ctx.beginPath();
    ctx.arc(317.5, 228, 6, 0, Math.PI * 2);
    ctx.fill();
    roundedPath(ctx, 309, 236, 17, 22, 5);
    ctx.fill();
    ctx.fillRect(311, 258, 5, 10);
    ctx.fillRect(319, 258, 5, 10);

    ctx.fillStyle = emergency ? "rgba(244, 63, 94, 0.72)" : "rgba(45, 212, 191, 0.65)";
    ctx.fillRect(293, scanY, 49, 2);

    // Blinking keypad LEDs
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const blink = Math.sin(t * 3 + r * 2.1 + c * 1.4) > 0.2;
        ctx.fillStyle = blink
          ? c === 3 && emergency ? "#f43f5e" : c % 2 === 0 ? "#38bdf8" : "#2dd4bf"
          : "#16263d";
        ctx.fillRect(296 + c * 11, 286 + r * 9, 7, 5);
      }
    }

    // --- Right Gap Console (x=550..615): Proximity Radar & Power Bars ---
    // Circular radar scope
    const radX = 582.5;
    const radY = 204;
    const radR = 23;
    ctx.save();
    ctx.beginPath();
    ctx.arc(radX, radY, radR, 0, Math.PI * 2);
    ctx.fillStyle = "#030a12";
    ctx.fill();
    ctx.strokeStyle = emergency ? "rgba(244, 63, 94, 0.55)" : "rgba(56, 189, 248, 0.4)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.clip();

    // Radar concentric rings & crosshair
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(radX, radY, 12, 0, Math.PI * 2);
    ctx.moveTo(radX - radR, radY);
    ctx.lineTo(radX + radR, radY);
    ctx.moveTo(radX, radY - radR);
    ctx.lineTo(radX, radY + radR);
    ctx.stroke();

    // Rotating sweep sector
    const sweepAngle = t * (emergency ? 4.2 : 2.1);
    ctx.beginPath();
    ctx.moveTo(radX, radY);
    ctx.arc(radX, radY, radR, sweepAngle - 0.65, sweepAngle);
    ctx.closePath();
    ctx.fillStyle = emergency ? "rgba(244, 63, 94, 0.34)" : "rgba(45, 212, 191, 0.28)";
    ctx.fill();

    // Orbiting target blip
    const blipPulse = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.fillStyle = emergency ? "#fb7185" : `rgba(110, 231, 183, ${(0.5 + blipPulse * 0.5).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(radX + 10, radY - 8, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Middle Spectrum / Power Output bars
    roundedPath(ctx, 556, 234, 53, 38, 4);
    ctx.fillStyle = "#030a14";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const level = 0.28 + 0.65 * Math.abs(Math.sin(t * (2.6 + i * 0.35) + i));
      const bh = level * 26;
      ctx.fillStyle = emergency ? "#f43f5e" : i >= 4 ? "#fbbf24" : "#38bdf8";
      ctx.fillRect(561 + i * 7.5, 266 - bh, 5, bh);
    }

    // Bottom diagnostic switch indicators
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const blink = Math.cos(t * 2.4 + r * 1.7 + c * 2.2) > 0;
        ctx.fillStyle = blink
          ? c === 0 && emergency ? "#f43f5e" : r === 0 ? "#fbbf24" : "#34d399"
          : "#16263d";
        ctx.fillRect(561 + c * 11, 286 + r * 9, 7, 5);
      }
    }
  }

  function drawEmergencyLights(emergency) {
    const t = state.time;

    // Ceiling strobe beacon housings & sweeping volumetric light cones
    const beacons = [
      { x: 102, y: 51, phase: 0 },
      { x: 798, y: 51, phase: Math.PI },
    ];

    for (const b of beacons) {
      const pulse = 0.5 + 0.5 * Math.sin(t * (emergency ? 9.5 : 2.1) + b.phase);
      const colorRGB = emergency ? "244, 63, 94" : "245, 158, 11";
      const coreColor = emergency ? "#fb7185" : "#fbbf24";

      // Beacon dome housing
      roundedPath(ctx, b.x - 12, b.y - 5, 24, 9, 4);
      ctx.fillStyle = "#17253b";
      ctx.fill();
      ctx.strokeStyle = "#334b6b";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Glowing bulb
      ctx.beginPath();
      ctx.arc(b.x, b.y + 3, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = emergency ? 0.55 + pulse * 0.45 : 0.35 + pulse * 0.4;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Sweeping radial bloom & volumetric cone down onto the bay
      const bloomR = emergency ? 155 : 68;
      const bloom = ctx.createRadialGradient(b.x, b.y + 4, 2, b.x, b.y + 4, bloomR);
      bloom.addColorStop(0, `rgba(${colorRGB}, ${(emergency ? 0.28 * pulse + 0.08 : 0.14 * pulse).toFixed(3)})`);
      bloom.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(b.x, b.y + 4, bloomR, 0, Math.PI * 2);
      ctx.fill();

      if (emergency) {
        const swing = Math.sin(t * 5.2 + b.phase) * 90;
        const cone = ctx.createLinearGradient(b.x, b.y + 6, b.x + swing, 420);
        cone.addColorStop(0, `rgba(244, 63, 94, ${(0.18 + pulse * 0.12).toFixed(3)})`);
        cone.addColorStop(1, "rgba(244, 63, 94, 0)");
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(b.x - 6, b.y + 6);
        ctx.lineTo(b.x + 6, b.y + 6);
        ctx.lineTo(b.x + swing + 95, 420);
        ctx.lineTo(b.x + swing - 95, 420);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Subtle cool cyan overhead bay work-light cones (always on)
    for (const lx of [185, 450, 715]) {
      const beam = ctx.createLinearGradient(lx, 160, lx, 340);
      beam.addColorStop(0, emergency ? "rgba(244, 63, 94, 0.07)" : "rgba(56, 189, 248, 0.085)");
      beam.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(lx - 44, 160);
      ctx.lineTo(lx + 44, 160);
      ctx.lineTo(lx + 112, 340);
      ctx.lineTo(lx - 112, 340);
      ctx.closePath();
      ctx.fill();
    }

    // Side bulkhead corner emergency indicator strips
    const sidePulse = 0.5 + 0.5 * Math.sin(t * (emergency ? 11 : 1.8));
    const sideColor = emergency
      ? `rgba(244, 63, 94, ${(0.45 + sidePulse * 0.55).toFixed(3)})`
      : `rgba(56, 189, 248, ${(0.25 + sidePulse * 0.35).toFixed(3)})`;
    ctx.fillStyle = sideColor;
    ctx.fillRect(6, 178, 10, 4);
    ctx.fillRect(WIDTH - 16, 178, 10, 4);
    ctx.fillRect(14, 418, 12, 5);
    ctx.fillRect(WIDTH - 26, 418, 12, 5);

    // Subtle floor glow inside bollards
    const bollardGlow = emergency ? `rgba(244, 63, 94, ${(0.3 + sidePulse * 0.45).toFixed(3)})` : "rgba(56, 189, 248, 0.38)";
    ctx.fillStyle = bollardGlow;
    ctx.fillRect(16, 421, 16, 6);
    ctx.fillRect(WIDTH - 32, 421, 16, 6);

    // Dramatic red edge vignette pulse during critical alerts
    if (emergency) {
      const vigAlpha = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 8));
      const vig = ctx.createRadialGradient(450, 270, 240, 450, 270, 520);
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, `rgba(225, 29, 72, ${vigAlpha.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 44, WIDTH, 410);
    }
  }

  function drawAmbientMotes(emergency) {
    ctx.save();
    for (const m of ambientMotes) {
      const tw = 0.5 + 0.5 * Math.sin(state.time * 1.6 + m.phase);
      ctx.fillStyle = emergency
        ? `rgba(251, 113, 133, ${(m.alpha * tw).toFixed(3)})`
        : `rgba(186, 230, 253, ${(m.alpha * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAdvancedEmergencyFX() {
    if (!isAdvancedEnvironment()) return;
    const t = state.time;

    // 1. Glowing high-voltage energy bus-bar racing across upper bulkhead ledge
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const surgeX = ((t * 210 + i * 240) % (WIDTH - 56)) + 28;
      const sGrad = ctx.createLinearGradient(surgeX - 42, 0, surgeX + 42, 0);
      sGrad.addColorStop(0, "rgba(167, 139, 250, 0)");
      sGrad.addColorStop(0.5, i % 2 === 0 ? "rgba(56, 189, 248, 0.85)" : "rgba(251, 191, 36, 0.85)");
      sGrad.addColorStop(1, "rgba(167, 139, 250, 0)");
      ctx.fillStyle = sGrad;
      ctx.fillRect(Math.max(28, surgeX - 42), 159, 84, 3.5);
    }

    // 2. Vertical glowing plasma energy panels tucked cleanly on the side wall edges
    for (const px of [12, WIDTH - 20]) {
      for (let i = 0; i < 5; i++) {
        const py = 198 + i * 20;
        const glowOn = Math.sin(t * 5.2 + i * 1.1 + px) > -0.35;
        ctx.fillStyle = glowOn
          ? (i % 2 === 0 ? "#a78bfa" : "#38bdf8")
          : "#1e1b3a";
        ctx.shadowColor = glowOn ? (i % 2 === 0 ? "#a78bfa" : "#38bdf8") : "transparent";
        ctx.shadowBlur = glowOn ? 8 : 0;
        roundRect(px, py, 8, 12, 2);
        ctx.fill();
      }
    }
    ctx.shadowBlur = 0;

    // 3. Pulsing red warning dome beacons along the upper bulkhead
    const redPulse = 0.5 + 0.5 * Math.sin(t * 8.4);
    for (const rx of [280, 620]) {
      const rGlow = ctx.createRadialGradient(rx, 157, 1, rx, 157, 36);
      rGlow.addColorStop(0, `rgba(244, 63, 94, ${(0.35 + redPulse * 0.45).toFixed(3)})`);
      rGlow.addColorStop(1, "rgba(244, 63, 94, 0)");
      ctx.fillStyle = rGlow;
      ctx.beginPath();
      ctx.arc(rx, 157, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = redPulse > 0.35 ? "#fb7185" : "#7f1d1d";
      ctx.beginPath();
      ctx.arc(rx, 157, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Sputtering electrical sparks from the snapped dangling ceiling cables
    if (Math.sin(t * 17) > 0.72) {
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(222, 110);
      ctx.lineTo(228 + Math.sin(t * 50) * 6, 120);
      ctx.lineTo(218, 126);
      ctx.stroke();
    }
    if (Math.cos(t * 13) > 0.76) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(680, 100);
      ctx.lineTo(686 + Math.cos(t * 44) * 5, 110);
      ctx.lineTo(676, 116);
      ctx.stroke();
    }

    // 5. Soft rising smoke vapor plumes from damaged machinery bays & VENT-07
    for (const vent of [
      { x: 78, y: 288, speed: 24, drift: -6 },
      { x: 822, y: 238, speed: 22, drift: 7 },
      { x: 503, y: 404, speed: 28, drift: 5 },
    ]) {
      for (let i = 0; i < 4; i++) {
        const phase = (t * 0.45 + i * 0.25) % 1;
        const sx = vent.x + Math.sin(t * 2 + i * 1.9) * 6 + phase * vent.drift;
        const sy = vent.y - phase * (vent.speed * 1.8);
        const r = 5 + phase * 11;
        const alpha = (1 - phase) * 0.22;
        ctx.fillStyle = `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawBackground() {
    const emergency = hasCriticalPatient() || isAdvancedEnvironment();

    // Solid dark hull base prevents any ghosting during screen shake
    ctx.fillStyle = "#040812";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // 1. Live deep space viewport visible through the window cutout
    drawSpaceViewport();

    // 2. Cached dark gunmetal walls, metallic floors, grates, machinery bays, decals
    if (!staticInteriorCanvas) buildStaticInterior();
    ctx.drawImage(staticInteriorCanvas, 0, 0);

    // 3. Dynamic animated interior machinery & glowing telemetry consoles
    drawDynamicMachinery(emergency);
    drawControlPanels(emergency);
    drawAdvancedEmergencyFX();

    // 4. Emergency strobes, overhead light cones, and atmospheric cold-mist motes
    drawEmergencyLights(emergency);
    drawAmbientMotes(emergency);
  }

  function drawWallMonitor(x, y, w, h, color, offset) {
    roundRect(x, y, w, h, 4);
    ctx.fillStyle = "#030a14";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.34)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Faint phosphor grid lines inside monitor
    ctx.strokeStyle = "rgba(56, 189, 248, 0.09)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + h / 2);
    ctx.lineTo(x + w - 2, y + h / 2);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + 3, y + h / 2);
    for (let i = 3; i <= w - 3; i += 2.5) {
      const t = (i / w) * Math.PI * 2 + state.time * 4.5 + offset;
      const beat = Math.sin(t) * (Math.abs(Math.sin(t * 2)) > 0.84 ? 8.5 : 2.2);
      ctx.lineTo(x + i, y + h / 2 - beat);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.stroke();
    ctx.restore();
  }

  function drawTreatmentSymbol(symbol, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (symbol === "cross") {
      const t = size * 0.34;
      ctx.fillRect(-t / 2, -size / 2, t, size);
      ctx.fillRect(-size / 2, -t / 2, size, t);
    } else if (symbol === "snowflake") {
      ctx.lineWidth = Math.max(2, size * 0.16);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.5);
        ctx.lineTo(0, size * 0.5);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else if (symbol === "bolt") {
      ctx.beginPath();
      ctx.moveTo(size * 0.14, -size * 0.54);
      ctx.lineTo(-size * 0.34, size * 0.06);
      ctx.lineTo(size * 0.04, size * 0.06);
      ctx.lineTo(-size * 0.16, size * 0.56);
      ctx.lineTo(size * 0.36, -size * 0.06);
      ctx.lineTo(-0.02 * size, -size * 0.06);
      ctx.closePath();
      ctx.fill();
    } else if (symbol === "atom") {
      ctx.lineWidth = Math.max(1.4, size * 0.13);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.5, size * 0.21, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (symbol === "compass") {
      ctx.lineWidth = Math.max(1.4, size * 0.13);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.42);
      ctx.lineTo(size * 0.18, 0);
      ctx.lineTo(0, size * 0.42);
      ctx.lineTo(-size * 0.18, 0);
      ctx.closePath();
      ctx.fill();
    } else if (symbol === "signal") {
      ctx.beginPath();
      ctx.arc(-size * 0.16, size * 0.2, size * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, size * 0.14);
      for (const r of [0.34, 0.56]) {
        ctx.beginPath();
        ctx.arc(-size * 0.16, size * 0.2, size * r, -Math.PI * 0.52, Math.PI * 0.04);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawPowerStationVisual(st, cx, cy, t, alert) {
    // Twin golden Tesla coil pylons + live crackling electric arc
    for (const dx of [-34, 34]) {
      roundRect(cx + dx - 10, cy - 26, 20, 48, 5);
      ctx.fillStyle = "#1b283b";
      ctx.fill();
      ctx.strokeStyle = alert ? "#fb7185" : "#fbbf24";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Glowing copper coil rings
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#fbbf24" : "#b45309";
        ctx.fillRect(cx + dx - 12, cy - 18 + i * 9, 24, 3.5);
      }

      // Electrode dome orb
      ctx.beginPath();
      ctx.arc(cx + dx, cy - 29, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = alert ? "#fb7185" : "#fde68a";
      ctx.fill();
    }

    // Animated jagged electric arc jumping between electrodes
    ctx.save();
    ctx.strokeStyle = alert ? "#fda4af" : "#fef08a";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = alert ? "#fb7185" : "#fbbf24";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy - 29);
    for (let i = 1; i <= 5; i++) {
      const px = cx - 26 + i * 8.6;
      const py = cy - 29 + Math.sin(t * 28 + i * 3.7) * (alert ? 11 : 6);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(cx + 26, cy - 29);
    ctx.stroke();
    ctx.restore();

    // Central voltage charge meter
    roundRect(cx - 18, cy - 8, 36, 22, 4);
    ctx.fillStyle = "#060d18";
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.4)";
    ctx.lineWidth = 1;
    ctx.stroke();
    const bars = Math.max(1, Math.round(st.hp * 4));
    for (let b = 0; b < 4; b++) {
      ctx.fillStyle = b < bars ? (alert ? "#fb7185" : "#fbbf24") : "#1e293b";
      ctx.fillRect(cx - 14 + b * 7.5, cy + 8 - (b + 1) * 3.2, 5.5, (b + 1) * 3.2);
    }
  }

  function drawReactorStationVisual(st, cx, cy, t, alert) {
    // Angled heavy radiator fins flanking fusion chamber
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        roundRect(cx + side * (36 + i * 7) - 3, cy - 22 + i * 4, 6, 36 - i * 6, 2);
        ctx.fillStyle = "#22324a";
        ctx.fill();
        ctx.fillStyle = alert ? "rgba(251, 113, 133, 0.8)" : "rgba(244, 63, 94, 0.45)";
        ctx.fillRect(cx + side * (36 + i * 7) - 1, cy - 18 + i * 4, 2, 28 - i * 6);
      }
    }

    // Counter-rotating magnetic containment rings
    ctx.save();
    ctx.translate(cx, cy - 2);
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.rotate(t * (i === 0 ? 1.8 : -1.5) * (alert ? 2.1 : 1) + i * 0.9);
      ctx.strokeStyle = i === 0 ? "#fb7185" : "#fda4af";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 29, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Pulsing plasma core orb
    const pulse = 1 + Math.sin(t * (alert ? 12 : 4.2)) * 0.14;
    const coreR = 13.5 * pulse;
    const coreGrad = ctx.createRadialGradient(-2, -3, 2, 0, 0, coreR + 6);
    coreGrad.addColorStop(0, "#fff1f2");
    coreGrad.addColorStop(0.45, "#fb7185");
    coreGrad.addColorStop(0.8, "#be123c");
    coreGrad.addColorStop(1, "rgba(190, 18, 60, 0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawOxygenStationVisual(st, cx, cy, t, alert) {
    // Dual tall translucent cyan cryo-O2 liquid tanks
    for (const dx of [-34, 34]) {
      roundRect(cx + dx - 13, cy - 29, 26, 52, 8);
      ctx.fillStyle = "#04111e";
      ctx.fill();
      ctx.strokeStyle = alert ? "#fb7185" : "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Liquid level
      const fillH = Math.max(10, 44 * (st.faulted ? Math.max(0.2, st.hp) : 0.84) + Math.sin(t * 2 + dx) * 2.2);
      ctx.save();
      roundRect(cx + dx - 11, cy - 27, 22, 48, 6);
      ctx.clip();
      const lGrad = ctx.createLinearGradient(0, cy + 21 - fillH, 0, cy + 21);
      lGrad.addColorStop(0, alert ? "rgba(251, 113, 133, 0.75)" : "rgba(125, 211, 252, 0.82)");
      lGrad.addColorStop(1, alert ? "rgba(136, 19, 55, 0.9)" : "rgba(3, 105, 161, 0.92)");
      ctx.fillStyle = lGrad;
      ctx.fillRect(cx + dx - 11, cy + 21 - fillH, 22, fillH);

      // Rising O2 bubbles
      ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
      for (let b = 0; b < 4; b++) {
        const by = cy + 18 - ((t * 22 + b * 14 + dx) % 40);
        const bx = cx + dx + Math.sin(t * 3 + b * 2) * 5;
        ctx.beginPath();
        ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Center intake turbine wheel
    ctx.save();
    ctx.translate(cx, cy - 3);
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#061321";
    ctx.fill();
    ctx.strokeStyle = alert ? "#fb7185" : "#7dd3fc";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.rotate(t * (alert ? 8.5 : 3.2));
    ctx.fillStyle = "#38bdf8";
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(12, -4);
      ctx.lineTo(13, 3);
      ctx.lineTo(0, 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPod(st, isNearest) {
    const x = st.x - st.w / 2;
    const y = st.y - st.h / 2;
    const critical = st.faulted && st.hp < 0.3;
    const pulse = 0.5 + 0.5 * Math.sin(state.time * (critical ? 14 : 4.5));
    const hovered = state.hoverTarget === `station-${st.id}`;

    // Floor interact ring in front of the station
    ctx.save();
    const ringColor = critical
      ? `rgba(251, 113, 133, ${(0.45 + pulse * 0.45).toFixed(3)})`
      : st.faulted
        ? st.glow
        : "rgba(125, 211, 252, 0.22)";
    ctx.strokeStyle = isNearest || hovered ? "#f0f9ff" : ringColor;
    ctx.lineWidth = isNearest || hovered ? 2.6 : st.faulted ? 2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(st.x, st.interactY + 2, 46, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Base shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.beginPath();
    ctx.ellipse(st.x, y + st.h + 4, st.w * 0.48, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const stepPos = getStationOrderStep(st.id);
    const isCompleted = stepPos !== -1 && stepPos < state.repairOrderIndex;
    const isNext = stepPos === state.repairOrderIndex;
    const isOnline = isCompleted || (st.repaired && !st.faulted);
    const actPop = st.activationAnim > 0 ? 1 + Math.sin(st.activationAnim * Math.PI) * 0.045 : 1;

    // Ambient glowing aura behind active or successfully repaired station
    if (isOnline || isNext || critical) {
      ctx.save();
      const auraColor = critical ? "rgba(251, 113, 133, 0.22)" : isOnline ? "rgba(52, 211, 153, 0.2)" : st.glow;
      const auraR = isNext ? 114 + pulse * 10 : isOnline ? 104 : 112;
      const aura = ctx.createRadialGradient(st.x, st.y, 18, st.x, st.y, auraR);
      aura.addColorStop(0, auraColor);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(st.x, st.y, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Apply activation pop scale around station center
    ctx.save();
    if (actPop !== 1) {
      ctx.translate(st.x, st.y);
      ctx.scale(actPop, actPop);
      ctx.translate(-st.x, -st.y);
    }

    // Armored station chassis (shifts to luminous teal-tinted energized steel when repaired!)
    roundRect(x, y, st.w, st.h, 14);
    const bodyGrad = ctx.createLinearGradient(x, y, x, y + st.h);
    if (isOnline) {
      bodyGrad.addColorStop(0, "#14383b");
      bodyGrad.addColorStop(0.55, "#0d2633");
      bodyGrad.addColorStop(1, "#071722");
    } else {
      bodyGrad.addColorStop(0, "#1c2d45");
      bodyGrad.addColorStop(0.55, "#0f1c30");
      bodyGrad.addColorStop(1, "#070e1b");
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    const borderColor = st.flash > 0
      ? st.flashColor
      : critical
        ? "#fb7185"
        : isNearest || hovered
          ? "#e0f2fe"
          : isOnline
            ? "#34d399"
            : st.faulted
              ? st.color
              : "rgba(148, 163, 184, 0.36)";
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = isNearest || hovered || st.flash > 0 || st.faulted || isOnline ? 2.6 : 1.8;
    ctx.stroke();

    // Inner recessed hardware bay (brighter energized glow when repaired)
    roundRect(x + 12, y + 16, st.w - 24, st.h - 46, 10);
    ctx.fillStyle = isOnline
      ? "rgba(8, 38, 38, 0.94)"
      : st.faulted
        ? st.dark
        : "rgba(5, 11, 22, 0.96)";
    ctx.fill();
    ctx.strokeStyle = isOnline ? "rgba(52, 211, 153, 0.65)" : st.faulted ? st.color : "rgba(125, 211, 252, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Colored top header accent bar & dual corner status LEDs
    ctx.fillStyle = isOnline ? "#34d399" : st.color;
    roundRect(x + 28, y + 3, st.w - 56, 3, 1.5);
    ctx.fill();
    for (const lx of [x + 16, x + st.w - 16]) {
      ctx.beginPath();
      ctx.arc(lx, y + 9, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isOnline ? "#34d399" : isNext ? (critical ? "#fb7185" : st.color) : "#334155";
      ctx.fill();
    }

    ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = isOnline ? "#6ee7b7" : st.color;
    ctx.fillText(isOnline ? `✓ ${st.label}` : `[${st.hotkey}] ${st.label}`, st.x, y + 13);

    // Bespoke machinery visual inside each upper station
    const cy = y + 57;
    if (st.id === "power") {
      drawPowerStationVisual(st, st.x, cy, state.time, critical);
    } else if (st.id === "reactor") {
      drawReactorStationVisual(st, st.x, cy, state.time, critical);
    } else if (st.id === "oxygen") {
      drawOxygenStationVisual(st, st.x, cy, state.time, critical);
    }

    // Small glowing check shield stamp on successfully repaired stations
    if (isOnline) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + st.w - 22, y + 26, 9, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(6, 78, 59, 0.92)";
      ctx.fill();
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = "#a7f3d0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + st.w - 26, y + 26);
      ctx.lineTo(x + st.w - 23, y + 29);
      ctx.lineTo(x + st.w - 18, y + 23);
      ctx.stroke();
      ctx.restore();
    }

    // Activation vertical boot-up light sweep animation
    if (st.activationAnim > 0) {
      ctx.save();
      roundRect(x, y, st.w, st.h, 14);
      ctx.clip();
      const sweepY = y + st.h - (1 - st.activationAnim) * (st.h + 24);
      const swGrad = ctx.createLinearGradient(0, sweepY - 18, 0, sweepY + 18);
      swGrad.addColorStop(0, "rgba(52, 211, 153, 0)");
      swGrad.addColorStop(0.5, `rgba(167, 243, 208, ${(st.activationAnim * 0.65).toFixed(3)})`);
      swGrad.addColorStop(1, "rgba(52, 211, 153, 0)");
      ctx.fillStyle = swGrad;
      ctx.fillRect(x, sweepY - 18, st.w, 36);
      ctx.restore();
    }

    // Station footer readout & integrity bar
    const totalSteps = state.repairOrder.length;
    const footerLabel = isNext
      ? (critical ? "CRITICAL" : "NEXT REQ")
      : isOnline
        ? "ONLINE ✓"
        : stepPos === -1
          ? "STANDBY"
          : `STEP ${stepPos + 1}`;
    ctx.font = '700 9px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = isNext ? (critical ? "#fda4af" : st.color) : isOnline ? "#34d399" : "#7ea3c4";
    ctx.fillText(footerLabel, x + 16, y + st.h - 14);

    const barX = x + 76;
    const barY = y + st.h - 22;
    const barW = st.w - 92;
    const barH = 10;
    roundRect(barX, barY, barW, barH, 5);
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fill();

    const hpColor = !st.faulted ? (isOnline ? "#34d399" : st.color) : st.hp > 0.55 ? "#34d399" : st.hp > 0.3 ? "#fbbf24" : "#fb7185";
    roundRect(barX + 1, barY + 1, Math.max(0, (barW - 2) * st.hp), barH - 2, 4);
    ctx.fillStyle = hpColor;
    ctx.fill();

    // Floating holographic badge above the active next-required station
    if (isNext) {
      const badgeY = y - 24 + Math.sin(state.time * 4.5 + st.index) * 2.5;
      const badgeW = 136;
      const badgeH = 28;
      roundRect(st.x - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, 14);
      ctx.fillStyle = "rgba(6, 12, 24, 0.94)";
      ctx.fill();
      ctx.strokeStyle = critical ? "#fb7185" : st.color;
      ctx.lineWidth = critical ? 2.4 : 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(st.x - badgeW / 2 + 16, badgeY, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = st.dark;
      ctx.fill();
      drawTreatmentSymbol(st.symbol, st.x - badgeW / 2 + 16, badgeY, 10, critical ? "#fb7185" : st.color);

      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "left";
      ctx.fillStyle = critical ? "#fda4af" : st.color;
      ctx.fillText(`NEXT ${stepPos + 1}/${totalSteps} [E]`, st.x - badgeW / 2 + 31, badgeY + 3.5);
    } else if (st.id === getSecondaryEmergencyStation()?.id && !isCompleted && !isNext) {
      // Clear secondary emergency badge (works for Level 1 Oxygen & Level 2+ Priority 2 targets)
      const badgeY = y - 24 + Math.sin(state.time * 3.5 + st.index) * 1.8;
      const badgeW = 136;
      const badgeH = 26;
      roundRect(st.x - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, 13);
      ctx.fillStyle = "rgba(22, 16, 8, 0.92)";
      ctx.fill();
      ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = '700 9.5px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#fde68a";
      ctx.fillText(`2ND: ${st.shortCode} (WAIT)`, st.x, badgeY + 3.5);
    }

    // Brief flash overlay on repair / fault trigger
    if (st.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.32, st.flash * 0.65);
      roundRect(x, y, st.w, st.h, 14);
      ctx.fillStyle = st.flashColor;
      ctx.fill();
      ctx.restore();
    }

    ctx.restore(); // End activation scale pop
  }

  function drawDoctorVisorGlint(x, y, w, h, phase) {
    // Periodic diagonal glass glint sweep across the astronaut visor
    const cycle = (phase * 0.42) % 3.2;
    if (cycle > 1.0) return;
    const progress = cycle;
    const gx = x - w * 0.35 + progress * w * 1.7;
    ctx.save();
    roundRect(x, y, w, h, h * 0.45);
    ctx.clip();
    ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + 5.5, y);
    ctx.lineTo(gx - 1.5, y + h);
    ctx.lineTo(gx - 7, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDoctorAntenna(antX, baseY, tilt, idlePhase, tipColor) {
    const antWobble = -tilt * 28 + Math.sin(idlePhase * 2.6) * 1.3;
    ctx.strokeStyle = "#94b3cf";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(antX, baseY);
    ctx.lineTo(antX + antWobble, baseY - 9);
    ctx.stroke();

    const pulse = 0.72 + 0.28 * Math.sin(idlePhase * 5.2);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = tipColor;
    ctx.shadowColor = tipColor;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(antX + antWobble, baseY - 9, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawDoctorHeldItem(cx, cy, held, emergency, idlePhase) {
    if (held) {
      const floatY = Math.sin(idlePhase * 4.5) * 1.4;
      ctx.save();
      ctx.shadowColor = held.color;
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.arc(cx, cy + floatY, 11.2, 0, Math.PI * 2);
      ctx.fillStyle = held.dark;
      ctx.fill();
      ctx.strokeStyle = held.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      drawTreatmentSymbol(held.symbol, cx, cy + floatY, 10.5, held.color);
      ctx.restore();
    } else {
      // Compact handheld holographic med-scanner with subtle pulsing scan dot
      const pulse = 0.55 + 0.45 * Math.sin(idlePhase * 3.6);
      roundRect(cx - 4.5, cy - 5.5, 9, 11, 2);
      ctx.fillStyle = "#17273e";
      ctx.fill();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = emergency ? "#fb7185" : "#2dd4bf";
      ctx.globalAlpha = pulse;
      ctx.fillRect(cx - 2.6, cy - 3.4, 5.2, 4.6);
      ctx.globalAlpha = 1;
    }
  }

  function drawDoctorFrontBack(isBack, opts) {
    const { m, stride, armSwing, breath, held, emergency, tipColor, idlePhase, tilt } = opts;
    const legs = [
      { ox: -6.8, s: stride, shade: "#cbe1f5" },
      { ox: 6.8, s: -stride, shade: "#dff0fc" },
    ];

    // 1. Front/Back Articulated Legs & Boots (vertical lift creates crisp depth)
    for (const leg of legs) {
      const lift = Math.max(0, leg.s * 0.62) * m;
      const drop = Math.max(0, -leg.s * 0.22) * m;
      const ly = -16 - lift + drop;
      roundRect(leg.ox - 5, ly, 10, 15, 4);
      ctx.fillStyle = isBack ? "#b8cfe6" : leg.shade;
      ctx.fill();
      ctx.strokeStyle = "#3a5778";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (!isBack) {
        roundRect(leg.ox - 3.8, ly + 4, 7.6, 4, 1.5);
        ctx.fillStyle = "#1e3450";
        ctx.fill();
      }

      // Chunky magnetized boot
      roundRect(leg.ox - 5.6, ly + 12, 11.2, 7.2, 3);
      ctx.fillStyle = "#17273e";
      ctx.fill();
      ctx.strokeStyle = "#486588";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = held ? held.color : "#38bdf8";
      ctx.fillRect(leg.ox - 4, ly + 17.5, 8, 1.7);
    }

    // 2. Symmetrical Swinging Arms
    for (const side of [-1, 1]) {
      const swingAngle = side === 1 && held ? -0.3 : armSwing * 0.08 * side;
      ctx.save();
      ctx.translate(side * 16.5, -33 - breath * 0.6);
      ctx.rotate(swingAngle);
      roundRect(-4.4, 0, 8.8, 16, 4.4);
      ctx.fillStyle = side === 1 ? "#e6f3fc" : "#cee2f4";
      ctx.fill();
      ctx.strokeStyle = "#3a5a7d";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#0d9488";
      ctx.fillRect(-4.4, 10, 8.8, 3);
      ctx.beginPath();
      ctx.arc(0, 17, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = "#1c2e48";
      ctx.fill();
      ctx.restore();
    }

    // 3. Torso (breathes gently in idle)
    const torsoW = 31 + breath * 0.8;
    const torsoH = 26 + breath * 0.6;
    roundRect(-torsoW / 2, -40 - breath * 0.6, torsoW, torsoH, 9.5);
    const suitGrad = ctx.createLinearGradient(-15, -40, 15, -14);
    suitGrad.addColorStop(0, isBack ? "#dceefb" : "#f8fcff");
    suitGrad.addColorStop(0.6, isBack ? "#b8d2ea" : "#d9ecfa");
    suitGrad.addColorStop(1, "#8eadcb");
    ctx.fillStyle = suitGrad;
    ctx.fill();
    ctx.strokeStyle = "#3d628a";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Shoulder armor medical trim
    ctx.fillStyle = "#0d9488";
    roundRect(-torsoW / 2, -39 - breath * 0.6, 8.5, 6, 3);
    ctx.fill();
    roundRect(torsoW / 2 - 8.5, -39 - breath * 0.6, 8.5, 6, 3);
    ctx.fill();

    // Utility belt
    roundRect(-torsoW / 2 + 0.5, -19, torsoW - 1, 5.5, 2);
    ctx.fillStyle = "#16263c";
    ctx.fill();
    ctx.fillStyle = isBack ? "#2b4261" : "#38bdf8";
    ctx.fillRect(-3.8, -18, 7.6, 3.5);
    ctx.fillStyle = "#2b4261";
    ctx.fillRect(-12.5, -19.5, 5, 6);
    ctx.fillRect(7.5, -19.5, 5, 6);

    if (isBack) {
      // Prominent Centered PLSS Life-Support Backpack (facing UP toward pods)
      roundRect(-13.5, -41 - breath * 0.5, 27, 25, 6);
      const packGrad = ctx.createLinearGradient(-13, -41, 13, -16);
      packGrad.addColorStop(0, "#2f4769");
      packGrad.addColorStop(0.5, "#1f3450");
      packGrad.addColorStop(1, "#111f33");
      ctx.fillStyle = packGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Twin mini O2 canisters on back
      roundRect(-10.5, -38 - breath * 0.5, 7, 16, 3);
      ctx.fillStyle = "#94b3cf";
      ctx.fill();
      roundRect(3.5, -38 - breath * 0.5, 7, 16, 3);
      ctx.fill();

      // Medical cross & blinking LED bar
      drawTreatmentSymbol("cross", 0, -29 - breath * 0.5, 8.5, "#2dd4bf");
      ctx.fillStyle = emergency ? "#fb7185" : held ? held.color : "#38bdf8";
      ctx.fillRect(-7, -20.5 - breath * 0.5, 14, 2.5);

      // Dual thruster flare beneath pack when walking UP
      if (m > 0.25) {
        const flare = (4 + Math.sin(state.time * 36) * 2) * m;
        for (const tx of [-7, 7]) {
          ctx.fillStyle = "rgba(56, 189, 248, 0.65)";
          ctx.beginPath();
          ctx.moveTo(tx - 2.6, -16);
          ctx.lineTo(tx + 2.6, -16);
          ctx.lineTo(tx, -16 + flare);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else {
      // Front Chest Life-Support Plate + Centered Medical Cross Shield
      roundRect(-10, -34 - breath * 0.5, 20, 13.5, 4);
      ctx.fillStyle = "#14263e";
      ctx.fill();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -27.2 - breath * 0.5, 5.8, 0, Math.PI * 2);
      ctx.fillStyle = "#ecfeff";
      ctx.fill();
      drawTreatmentSymbol("cross", 0, -27.2 - breath * 0.5, 7.2, "#0d9488");

      // Tiny blinking life-support LED on chest corner
      ctx.fillStyle = Math.sin(idlePhase * 4) > 0 ? (emergency ? "#fb7185" : "#34d399") : "#1e3a5f";
      ctx.fillRect(-8.2, -32.2 - breath * 0.5, 2.6, 2.6);
    }

    // Neck collar
    roundRect(-12, -43.5 - breath * 0.8, 24, 5.5, 2.8);
    ctx.fillStyle = "#2b4263";
    ctx.fill();

    // 4. Helmet & Antenna
    const hy = -54 - breath * 0.9;
    drawDoctorAntenna(isBack ? 9 : -9, hy - 9, tilt, idlePhase, tipColor);

    ctx.beginPath();
    ctx.arc(0, hy, 15.5, 0, Math.PI * 2);
    const helmGrad = ctx.createRadialGradient(-5, hy - 6, 2, 0, hy, 16);
    helmGrad.addColorStop(0, isBack ? "#eaf5fd" : "#ffffff");
    helmGrad.addColorStop(0.65, isBack ? "#bfd8ee" : "#dceefb");
    helmGrad.addColorStop(1, "#84a6c6");
    ctx.fillStyle = helmGrad;
    ctx.fill();
    ctx.strokeStyle = "#3b6085";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Ear comm-pods on both sides
    for (const side of [-1, 1]) {
      roundRect(side * 15.5 - 2.2, hy - 4, 4.4, 8.5, 2);
      ctx.fillStyle = "#1e324d";
      ctx.fill();
      ctx.fillStyle = Math.sin(idlePhase * 3.2 + side) > -0.2 ? "#2dd4bf" : "#155e75";
      ctx.fillRect(side * 15.5 - 0.8, hy - 1.2, 1.6, 2.4);
    }

    if (isBack) {
      // Rear helmet seam & glowing medical strip
      ctx.strokeStyle = "rgba(59, 96, 133, 0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, hy, 10, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
      roundRect(-4.5, hy + 2, 9, 3.2, 1.5);
      ctx.fillStyle = emergency ? "#fb7185" : held ? held.color : "#38bdf8";
      ctx.fill();
    } else {
      // Wide centered front visor
      roundRect(-11, hy - 7, 22, 13, 6);
      const visorGrad = ctx.createLinearGradient(-11, hy - 7, 11, hy + 6);
      visorGrad.addColorStop(0, "#0b2442");
      visorGrad.addColorStop(0.35, "#0e4f78");
      visorGrad.addColorStop(0.7, "#38bdf8");
      visorGrad.addColorStop(1, "#07213a");
      ctx.fillStyle = visorGrad;
      ctx.fill();
      ctx.strokeStyle = "#93c5fd";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Static specular + periodic moving glint sweep
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      roundRect(-7, hy - 5, 7, 2.4, 1.2);
      ctx.fill();
      drawDoctorVisorGlint(-11, hy - 7, 22, 13, idlePhase);

      // Headlamp brow bar
      roundRect(-4.5, hy - 13.5, 9, 2.8, 1.2);
      ctx.fillStyle = emergency ? "#fb7185" : "#7dd3fc";
      ctx.fill();
    }

    // 5. Held serum canister or diagnostic scanner visible beside right hand
    if (held) {
      drawDoctorHeldItem(20, -24, held, emergency, idlePhase);
    } else if (!isBack) {
      drawDoctorHeldItem(19, -19, null, emergency, idlePhase);
    }
  }

  function drawDoctorSide(f, opts) {
    const { m, stride, armSwing, breath, held, emergency, tipColor, idlePhase, tilt } = opts;

    // 1. PLSS Astronaut Life-Support Med-Backpack (drawn behind torso)
    const packX = f > 0 ? -21 : 5;
    roundRect(packX, -41 - breath * 0.5, 16, 28, 5);
    const packGrad = ctx.createLinearGradient(packX, -41, packX + 16, -41);
    packGrad.addColorStop(0, "#1d2f49");
    packGrad.addColorStop(0.55, "#2f4769");
    packGrad.addColorStop(1, "#122036");
    ctx.fillStyle = packGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#0b1424";
    ctx.fillRect(packX + 3, -38 - breath * 0.5, 10, 8);
    ctx.fillStyle = Math.sin(idlePhase * 4.2) > -0.35
      ? (held ? held.color : emergency ? "#fb7185" : "#2dd4bf")
      : "#0f2a3d";
    ctx.fillRect(packX + 5, -36 - breath * 0.5, 6, 4);

    // Thruster nozzle & subtle exhaust glow when moving
    const thrX = packX + 8;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(thrX - 4, -14, 8, 4);
    if (m > 0.2) {
      const flare = (4.5 + Math.sin(state.time * 36) * 2.2) * m;
      const tGrad = ctx.createLinearGradient(thrX, -10, thrX, -10 + flare);
      tGrad.addColorStop(0, "rgba(186, 230, 253, 0.9)");
      tGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.55)");
      tGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.moveTo(thrX - 3.5, -10);
      ctx.lineTo(thrX + 3.5, -10);
      ctx.lineTo(thrX, -10 + flare);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Back Arm (subtle counter-swing)
    ctx.save();
    ctx.translate(-12 * f, -32 - breath * 0.6);
    ctx.rotate((-armSwing * 0.085 - 0.1 * m) * f);
    roundRect(-4.5, 0, 9, 17, 4.5);
    ctx.fillStyle = "#c8ddf0";
    ctx.fill();
    ctx.strokeStyle = "#3b5878";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#0d9488";
    ctx.fillRect(-4.5, 11, 9, 3);
    ctx.beginPath();
    ctx.arc(0, 18, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#1e324d";
    ctx.fill();
    ctx.restore();

    // 3. Articulated Spacesuit Legs & Magnetized Boots
    const legs = [
      { ox: -6.5, s: stride, shade: "#bcd3e8" },
      { ox: 6.5, s: -stride, shade: "#dbeeff" },
    ];
    for (const leg of legs) {
      const lx = leg.ox + leg.s * 0.72;
      const lift = Math.max(0, -leg.s * 0.34 * f) * m;
      roundRect(lx - 5.2, -16 - lift, 10.4, 15, 4);
      ctx.fillStyle = leg.shade;
      ctx.fill();
      ctx.strokeStyle = "#3a5778";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      roundRect(lx - 4, -12 - lift, 8, 4, 1.5);
      ctx.fillStyle = "#1e3450";
      ctx.fill();

      roundRect(lx - 5.8 + f * 1.4, -4 - lift, 12.6, 7.5, 3);
      ctx.fillStyle = "#17273e";
      ctx.fill();
      ctx.strokeStyle = "#486588";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = held ? held.color : "#38bdf8";
      ctx.fillRect(lx - 4 + f * 1.4, 1.5 - lift, 9, 1.8);
    }

    // 4. Astronaut Doctor Torso (EVA Suit + Medical Cross Emblem + Utility Belt)
    const torsoW = 30 + breath * 0.7;
    const torsoH = 26 + breath * 0.6;
    roundRect(-torsoW / 2, -40 - breath * 0.6, torsoW, torsoH, 9);
    const suitGrad = ctx.createLinearGradient(-15, -40, 15, -14);
    suitGrad.addColorStop(0, "#f8fcff");
    suitGrad.addColorStop(0.6, "#d9ecfa");
    suitGrad.addColorStop(1, "#9cbdd9");
    ctx.fillStyle = suitGrad;
    ctx.fill();
    ctx.strokeStyle = "#3d628a";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#0d9488";
    roundRect(-torsoW / 2, -39 - breath * 0.6, 9, 6, 3);
    ctx.fill();
    roundRect(torsoW / 2 - 9, -39 - breath * 0.6, 9, 6, 3);
    ctx.fill();

    roundRect(-10, -34 - breath * 0.5, 20, 14, 4);
    ctx.fillStyle = "#14263e";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f * 1.5, -27 - breath * 0.5, 5.8, 0, Math.PI * 2);
    ctx.fillStyle = "#ecfeff";
    ctx.fill();
    drawTreatmentSymbol("cross", f * 1.5, -27 - breath * 0.5, 7.2, "#0d9488");

    roundRect(-torsoW / 2 + 0.5, -19, torsoW - 1, 5.5, 2);
    ctx.fillStyle = "#16263c";
    ctx.fill();
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(-3.5, -18, 7, 3.5);
    ctx.fillStyle = "#2b4261";
    ctx.fillRect(-12, -19.5, 5, 6);
    ctx.fillRect(7, -19.5, 5, 6);

    roundRect(-12, -43 - breath * 0.8, 24, 5.5, 2.8);
    ctx.fillStyle = "#2b4263";
    ctx.fill();

    // 5. Bubble Astronaut Helmet, Antenna Beacon & Reflective Visor
    const hy = -54 - breath * 0.9;
    drawDoctorAntenna(-9 * f, hy - 9, tilt, idlePhase, tipColor);

    ctx.beginPath();
    ctx.arc(0, hy, 15.5, 0, Math.PI * 2);
    const helmGrad = ctx.createRadialGradient(-5, hy - 6, 2, 0, hy, 16);
    helmGrad.addColorStop(0, "#ffffff");
    helmGrad.addColorStop(0.65, "#dceefb");
    helmGrad.addColorStop(1, "#8fb0cf");
    ctx.fillStyle = helmGrad;
    ctx.fill();
    ctx.strokeStyle = "#3b6085";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    roundRect(-16.5 * f - 2.5, hy - 4, 5, 9, 2);
    ctx.fillStyle = "#1e324d";
    ctx.fill();
    ctx.fillStyle = Math.sin(idlePhase * 3.5) > -0.25 ? "#2dd4bf" : "#155e75";
    ctx.fillRect(-16.5 * f - 1, hy - 1, 2, 3);

    const visorX = f > 0 ? -4 : -13;
    roundRect(visorX, hy - 7, 17, 13, 6);
    const visorGrad = ctx.createLinearGradient(visorX, hy - 7, visorX + 17, hy + 6);
    visorGrad.addColorStop(0, "#0b2442");
    visorGrad.addColorStop(0.35, "#0e4f78");
    visorGrad.addColorStop(0.7, "#38bdf8");
    visorGrad.addColorStop(1, "#07213a");
    ctx.fillStyle = visorGrad;
    ctx.fill();
    ctx.strokeStyle = "#93c5fd";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    roundRect(visorX + (f > 0 ? 4 : 3), hy - 5, 6.5, 2.5, 1.2);
    ctx.fill();
    drawDoctorVisorGlint(visorX, hy - 7, 17, 13, idlePhase);

    roundRect(-4 + f * 3, hy - 13.5, 8, 2.8, 1.2);
    ctx.fillStyle = emergency ? "#fb7185" : "#7dd3fc";
    ctx.fill();

    // 6. Front Arm + Gloved Hand Holding Serum Canister OR Diagnostic Scanner
    ctx.save();
    ctx.translate(11 * f, -32 - breath * 0.6);
    const reachAngle = held ? -0.45 * f : (armSwing * 0.085 + 0.14 * m) * f;
    ctx.rotate(reachAngle);
    roundRect(-4.5, 0, 9, 16, 4.5);
    ctx.fillStyle = "#e6f3fc";
    ctx.fill();
    ctx.strokeStyle = "#3a5a7d";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#0d9488";
    ctx.fillRect(-4.5, 10, 9, 3);
    ctx.beginPath();
    ctx.arc(0, 17, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = "#1c2e48";
    ctx.fill();
    ctx.restore();

    drawDoctorHeldItem(held ? 20 * f : 14.5 * f, held ? -24 : -19, held, emergency, idlePhase);
  }

  function drawDoctor() {
    const doc = state.doctor;
    const m = doc.moveBlend; // Smooth 0 (idle) -> 1 (full walk) blend
    const idleBreath = Math.sin(doc.idlePhase * 2.3) * (1 - m * 0.65);
    const bob = m * Math.abs(Math.sin(doc.walkPhase)) * -4.6 + (1 - m) * Math.sin(doc.idlePhase * 2.3) * -1.4;
    const stride = Math.sin(doc.walkPhase) * 6.5 * m;
    const armSwing = Math.sin(doc.walkPhase) * 4.4 * m;
    const held = getTreatment(doc.held);
    const emergency = hasCriticalPatient();
    const tipColor = emergency ? "#fb7185" : held ? held.color : "#2dd4bf";

    // Click-to-move destination indicator
    if (doc.autoTarget && state.mode === "playing") {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 9);
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.35 + pulse * 0.35).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(doc.autoTarget.x, doc.autoTarget.y + 4, 14 + pulse * 5, 6 + pulse * 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Contact shadow subtly shrinks during airborne bob peak
    const shadowScale = clamp(1 + bob * 0.025, 0.85, 1.05);
    ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
    ctx.beginPath();
    ctx.ellipse(doc.x, doc.y + 4, 24 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing magnetic-boot floor ring
    ctx.strokeStyle = held
      ? held.glow
      : emergency
        ? "rgba(251, 113, 133, 0.45)"
        : "rgba(56, 189, 248, 0.42)";
    ctx.lineWidth = 1.6 + m * 0.8;
    ctx.beginPath();
    ctx.ellipse(doc.x, doc.y + 4, 19 + m * 2.5, 5.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle interactive flash aura when picking up or treating
    if (doc.interactFlash > 0) {
      ctx.save();
      ctx.globalAlpha = doc.interactFlash * 0.9;
      ctx.strokeStyle = held ? held.color : "#34d399";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(doc.x, doc.y + 4, 28 + (1 - doc.interactFlash) * 18, 9 + (1 - doc.interactFlash) * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Smooth sprite transform: bob + tilt + spring squashY + turnaround squeeze
    const scaleY = doc.squashY;
    const scaleX = (1 / Math.sqrt(scaleY)) * doc.turnSqueeze;

    ctx.save();
    ctx.translate(doc.x, doc.y + bob);
    ctx.rotate(doc.tilt);
    ctx.scale(scaleX, scaleY);

    const opts = {
      m,
      stride,
      armSwing,
      breath: idleBreath,
      held,
      emergency,
      tipColor,
      idlePhase: doc.idlePhase,
      tilt: doc.tilt,
    };

    // Subtle blinking invulnerability feedback right after a hazard zap
    if (doc.invulnTimer > 0 && Math.floor(state.time * 18) % 2 === 0) {
      ctx.globalAlpha = 0.42;
    }

    if (doc.backBlend >= 0.5) {
      drawDoctorFrontBack(true, opts);
    } else if (doc.frontBlend >= 0.5) {
      drawDoctorFrontBack(false, opts);
    } else {
      drawDoctorSide(doc.facing, opts);
    }

    ctx.restore();
  }

  function drawLowerStationVisual(st, vx, vy, t, alert) {
    if (st.id === "lifesupport") {
      // Bio-Medical ECG pulse screen + glowing emerald cross + filter vial
      roundRect(vx, vy, 50, 38, 6);
      ctx.fillStyle = "#03120d";
      ctx.fill();
      ctx.strokeStyle = alert ? "#fb7185" : st.color;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Scrolling heartbeat wave
      ctx.save();
      ctx.strokeStyle = alert ? "#fb7185" : "#34d399";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 4; i <= 46; i += 2.5) {
        const ph = (i / 46) * Math.PI * 2 + t * 5;
        const yOff = Math.abs(Math.sin(ph)) > 0.85 ? -8 * Math.sign(Math.sin(ph * 2)) : Math.sin(ph) * 2;
        if (i === 4) ctx.moveTo(vx + i, vy + 19 + yOff);
        else ctx.lineTo(vx + i, vy + 19 + yOff);
      }
      ctx.stroke();
      ctx.restore();

      // Tiny emerald cross badge corner
      drawTreatmentSymbol("cross", vx + 40, vy + 9, 7.5, "#6ee7b7");
    } else if (st.id === "navigation") {
      // Holographic spinning star-map globe + orbiting waypoint dot
      const gx = vx + 25;
      const gy = vy + 19;
      ctx.save();
      ctx.beginPath();
      ctx.arc(gx, gy, 17, 0, Math.PI * 2);
      ctx.fillStyle = "#0f0722";
      ctx.fill();
      ctx.strokeStyle = alert ? "#fb7185" : st.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Latitude / rotating longitude ellipses
      ctx.strokeStyle = "rgba(167, 139, 250, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 16, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(gx, gy, Math.max(2, Math.abs(Math.sin(t * 1.4)) * 15), 16, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting waypoint beacon
      const wx = gx + Math.cos(t * 2.3) * 12;
      const wy = gy + Math.sin(t * 2.3) * 5;
      ctx.fillStyle = "#e9d5ff";
      ctx.beginPath();
      ctx.arc(wx, wy, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (st.id === "comms") {
      // Miniature subspace dish + expanding animated signal wave arcs + equalizer bars
      roundRect(vx, vy, 50, 38, 6);
      ctx.fillStyle = "#140610";
      ctx.fill();
      ctx.strokeStyle = alert ? "#fb7185" : st.color;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Dish arc
      ctx.strokeStyle = "#f9a8d4";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(vx + 12, vy + 24, 9, -Math.PI * 0.65, Math.PI * 0.12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(vx + 14, vy + 22, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = "#fbcfe8";
      ctx.fill();

      // Expanding signal arcs
      for (let i = 0; i < 3; i++) {
        const phase = ((t * 1.8 + i * 0.33) % 1);
        ctx.strokeStyle = `rgba(244, 114, 182, ${(1 - phase).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(vx + 14, vy + 22, 6 + phase * 18, -Math.PI * 0.52, Math.PI * 0.08);
        ctx.stroke();
      }

      // Spectrum bars
      for (let b = 0; b < 3; b++) {
        const bh = 6 + Math.abs(Math.sin(t * (4 + b) + b)) * 16;
        ctx.fillStyle = alert ? "#fb7185" : "#f472b6";
        ctx.fillRect(vx + 34 + b * 4.5, vy + 33 - bh, 3, bh);
      }
    }
  }

  function drawSupplyDeck(nearest) {
    // Lower dark brushed-steel engineering deck housing 3 lower repair stations
    const deckGrad = ctx.createLinearGradient(0, 452, 0, HEIGHT);
    deckGrad.addColorStop(0, "#122036");
    deckGrad.addColorStop(0.18, "#0b1424");
    deckGrad.addColorStop(1, "#040812");
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, 452, WIDTH, HEIGHT - 452);

    ctx.fillStyle = "#223652";
    ctx.fillRect(0, 452, WIDTH, 2);
    ctx.fillStyle = "rgba(56, 189, 248, 0.42)";
    ctx.fillRect(22, 454, WIDTH - 44, 1.5);

    // Subtle console dividers & rivets
    for (const dx of [94, 324, 576, 806]) {
      ctx.fillStyle = "rgba(2, 6, 14, 0.85)";
      ctx.fillRect(dx, 456, 2, HEIGHT - 458);
      drawRivet(ctx, dx - 5, 464, 1.1);
      drawRivet(ctx, dx + 7, 464, 1.1);
      drawRivet(ctx, dx - 5, HEIGHT - 9, 1.1);
      drawRivet(ctx, dx + 7, HEIGHT - 9, 1.1);
    }

    // Left compact key legend
    ctx.font = '700 9.5px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(125, 211, 252, 0.78)";
    ctx.fillText("STATIONS", 14, 480);
    ctx.font = '600 8.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "rgba(126, 163, 196, 0.72)";
    ctx.fillText("KEYS 1 - 6", 14, 496);
    ctx.fillText("PRESS E", 14, 509);
    ctx.fillText("OR CLICK", 14, 522);

    // 3 bespoke Lower Repair Stations: Life Support, Navigation, Communications
    for (const st of state.pods) {
      if (st.row !== "lower") continue;

      const x = st.x - st.w / 2;
      const y = st.y - st.h / 2;
      const critical = st.faulted && st.hp < 0.3;
      const isNear = nearest && nearest.item.id === st.id;
      const isHover = state.hoverTarget === `station-${st.id}`;

      // Floor interact ring on the corridor just above the lower station
      const ringPulse = 0.5 + 0.5 * Math.sin(state.time * (critical ? 14 : 4.5));
      ctx.save();
      ctx.strokeStyle = isNear || isHover
        ? "#f0f9ff"
        : critical
          ? `rgba(251, 113, 133, ${(0.45 + ringPulse * 0.45).toFixed(3)})`
          : st.faulted
            ? st.glow
            : "rgba(125, 211, 252, 0.18)";
      ctx.lineWidth = isNear || isHover ? 2.4 : st.faulted ? 1.9 : 1.2;
      ctx.beginPath();
      ctx.ellipse(st.x, st.interactY + 4, 40, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const stepPos = getStationOrderStep(st.id);
      const isCompleted = stepPos !== -1 && stepPos < state.repairOrderIndex;
      const isNext = stepPos === state.repairOrderIndex;
      const isOnline = isCompleted || (st.repaired && !st.faulted);

      // Station housing card (shifts to luminous emerald-tinted chassis once repaired!)
      roundRect(x, y, st.w, st.h, 10);
      ctx.fillStyle = isOnline ? "#0c2e2c" : st.faulted ? st.dark : "#091324";
      ctx.fill();
      ctx.strokeStyle = st.flash > 0
        ? st.flashColor
        : critical
          ? "#fb7185"
          : isNear || isHover
            ? "#f0f9ff"
            : isOnline
              ? "#34d399"
              : st.faulted
                ? st.color
                : "rgba(148, 163, 184, 0.32)";
      ctx.lineWidth = isNear || isHover || st.faulted || st.flash > 0 || isOnline ? 2.4 : 1.5;
      ctx.stroke();

      // Top colored LED rail
      roundRect(x + 14, y - 2, st.w - 28, 4.5, 2.2);
      ctx.fillStyle = isOnline ? "#34d399" : critical ? "#fb7185" : st.color;
      ctx.fill();

      // Activation upward glow sweep on lower station
      if (st.activationAnim > 0) {
        ctx.save();
        roundRect(x, y, st.w, st.h, 10);
        ctx.clip();
        const sy = y + st.h - (1 - st.activationAnim) * (st.h + 18);
        ctx.fillStyle = `rgba(167, 243, 208, ${(st.activationAnim * 0.55).toFixed(3)})`;
        ctx.fillRect(x, sy - 8, st.w, 16);
        ctx.restore();
      }

      // Unique station hardware visual
      drawLowerStationVisual(st, x + 10, y + 17, state.time, critical);

      // Station title, subsystem subtitle & integrity bar
      ctx.textAlign = "left";
      ctx.font = st.label.length > 12
        ? '700 9.2px "Cascadia Code", Consolas, monospace'
        : '700 10.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = isOnline ? "#a7f3d0" : "#f0f9ff";
      ctx.fillText(isOnline ? `✓ ${st.label}` : st.label, x + 68, y + 24);

      ctx.font = '600 8.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = isNext ? (critical ? "#fda4af" : st.color) : isOnline ? "#34d399" : "#7ea3c4";
      ctx.fillText(
        isNext
          ? (critical ? "CRITICAL NEXT" : "NEXT REQUIRED")
          : isOnline
            ? "ONLINE ✓"
            : stepPos === -1
              ? "STANDBY"
              : `STEP ${stepPos + 1} / ${state.repairOrder.length}`,
        x + 68,
        y + 38
      );

      // Mini integrity bar
      const bx = x + 68;
      const by = y + 48;
      const bw = st.w - 82;
      roundRect(bx, by, bw, 8, 4);
      ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
      ctx.fill();
      roundRect(bx + 1, by + 1, Math.max(0, (bw - 2) * st.hp), 6, 3);
      ctx.fillStyle = !st.faulted ? st.color : st.hp > 0.55 ? "#34d399" : st.hp > 0.3 ? "#fbbf24" : "#fb7185";
      ctx.fill();

      // Hotkey pill
      roundRect(x + st.w - 23, y + 7, 16, 15, 3.5);
      ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
      ctx.fill();
      ctx.font = '700 9.5px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#e2f1ff";
      ctx.fillText(st.hotkey, x + st.w - 15, y + 18);

      // Alert pill above the active next-required lower station
      if (isNext) {
        const ay = y - 13 + Math.sin(state.time * 5 + st.index) * 1.8;
        roundRect(st.x - 46, ay - 9, 92, 18, 9);
        ctx.fillStyle = "rgba(6, 12, 24, 0.94)";
        ctx.fill();
        ctx.strokeStyle = critical ? "#fb7185" : st.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.font = '700 8.5px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = critical ? "#fda4af" : st.color;
        ctx.fillText(`NEXT ${stepPos + 1}/${state.repairOrder.length} [E]`, st.x, ay + 3);
      } else if (st.id === getSecondaryEmergencyStation()?.id && !isCompleted) {
        const ay = y - 13 + Math.sin(state.time * 3.8 + st.index) * 1.5;
        roundRect(st.x - 44, ay - 9, 88, 18, 9);
        ctx.fillStyle = "rgba(22, 16, 8, 0.92)";
        ctx.fill();
        ctx.strokeStyle = "rgba(251, 191, 36, 0.68)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.font = '700 8.5px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = "#fde68a";
        ctx.fillText("2ND • WAIT", st.x, ay + 3);
      }

      if (st.flash > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.32, st.flash * 0.65);
        roundRect(x, y, st.w, st.h, 10);
        ctx.fillStyle = st.flashColor;
        ctx.fill();
        ctx.restore();
      }
    }

    // Right live 6-Station Status Matrix
    ctx.font = '700 8.5px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(125, 211, 252, 0.72)";
    ctx.fillText("SYS STATUS", 853, 474);
    state.pods.forEach((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = 824 + col * 38;
      const sy = 489 + row * 14;
      const blink = st.faulted && Math.sin(state.time * 12) > 0;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = st.faulted ? (blink ? "#fb7185" : st.color) : "#34d399";
      ctx.fill();
      ctx.font = '600 7.5px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "left";
      ctx.fillStyle = st.faulted ? st.color : "#7ea3c4";
      ctx.fillText(st.shortCode, sx + 6, sy + 2.5);
    });
  }

  function drawInteractionPrompt(nearest) {
    if (state.mode !== "playing" || !nearest) return;
    if (state.activeRepair && state.activeRepair.stationId === nearest.item.id) return;

    const st = nearest.item;
    const required = getNextRequiredStation();
    const isCorrect = required && st.id === required.id;
    const critical = st.faulted && st.hp < 0.3;
    const accent = !isCorrect ? "#fb7185" : critical ? "#fb7185" : st.color;
    const actionLabel = isCorrect
      ? `REPAIR ${st.label} (${state.repairOrderIndex + 1}/${state.repairOrder.length})`
      : `LOCKED • NEXT: ${required ? required.label : "NONE"}`;

    // Soft dashed targeting link from doctor to the targeted station's floor node
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(state.doctor.x, state.doctor.y - 18);
    ctx.lineTo(st.interactX, st.interactY + 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Floating glassmorphic interaction prompt pill right above the astronaut
    ctx.save();
    ctx.font = '700 10.5px "Cascadia Code", Consolas, monospace';
    const textW = ctx.measureText(actionLabel).width;
    const keyW = 20;
    const gap = 8;
    const padX = 9;
    const pillW = padX + keyW + gap + textW + padX;
    const pillH = 26;
    const bob = Math.sin(state.time * 5.2) * 2;
    const px = clamp(state.doctor.x, pillW / 2 + 10, WIDTH - pillW / 2 - 10);
    const py = clamp(state.doctor.y - 98 + bob, 62, HEIGHT - 96);
    const left = px - pillW / 2;
    const top = py - pillH / 2;

    // Subtle drop shadow + dark translucent pill body
    ctx.shadowColor = critical ? "rgba(251, 113, 133, 0.45)" : st.glow;
    ctx.shadowBlur = 12;
    roundRect(left, top, pillW, pillH, 13);
    ctx.fillStyle = "rgba(5, 11, 22, 0.94)";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = accent;
    ctx.lineWidth = critical ? 2 : 1.5;
    ctx.stroke();

    // Tiny caret pointing down toward the astronaut
    const caretX = clamp(state.doctor.x, left + 14, left + pillW - 14);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(caretX - 4.5, top + pillH);
    ctx.lineTo(caretX + 4.5, top + pillH);
    ctx.lineTo(caretX, top + pillH + 5);
    ctx.closePath();
    ctx.fill();

    // Keycap [E] badge
    roundRect(left + padX, top + 4, keyW, 18, 4.5);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.font = '800 11px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#040812";
    ctx.fillText("E", left + padX + keyW / 2, py + 0.5);

    // Prompt message text
    ctx.font = '700 10.5px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = "#f0f9ff";
    ctx.fillText(actionLabel, left + padX + keyW + gap, py + 0.5);
    ctx.restore();
  }

  function drawActiveRepairFX() {
    if (!state.activeRepair) return;
    const st = getStation(state.activeRepair.stationId);
    if (!st) return;

    const p = state.activeRepair.progress;
    const targetY = st.row === "upper" ? st.y + 6 : st.y - 8;
    const docHandX = state.doctor.x + state.doctor.facing * 12;
    const docHandY = state.doctor.y - 26;

    // 1. Live crackling plasma-welding repair beam from doctor to station core
    ctx.save();
    ctx.shadowColor = st.color;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 4.2 + Math.sin(state.time * 42) * 1.1;
    ctx.beginPath();
    ctx.moveTo(docHandX, docHandY);
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const bx = docHandX + (st.x - docHandX) * t + Math.sin(state.time * 55 + i * 2.7) * 5;
      const by = docHandY + (targetY - docHandY) * t + Math.cos(state.time * 48 + i * 3.1) * 5;
      ctx.lineTo(bx, by);
    }
    ctx.lineTo(st.x, targetY);
    ctx.stroke();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Glowing plasma contact flash orb
    const orbR = 9 + Math.sin(state.time * 50) * 3;
    const orb = ctx.createRadialGradient(st.x, targetY, 1, st.x, targetY, orbR * 2.2);
    orb.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    orb.addColorStop(0.4, st.color);
    orb.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(st.x, targetY, orbR * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Crisp Holographic Repair Progress Bar centered on the station
    const barW = 148;
    const barH = 16;
    const bx = st.x - barW / 2;
    const by = st.row === "upper" ? st.y - 12 : st.y - 46;

    ctx.save();
    roundRect(bx - 6, by - 18, barW + 12, 42, 9);
    ctx.fillStyle = "rgba(4, 10, 22, 0.92)";
    ctx.fill();
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = '700 9.5px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = "#f0f9ff";
    ctx.fillText("REPAIRING...", bx, by - 5);
    ctx.textAlign = "right";
    ctx.fillStyle = st.color;
    ctx.fillText(`${Math.round(p * 100)}%`, bx + barW, by - 5);

    // Track
    roundRect(bx, by + 2, barW, barH - 4, 5);
    ctx.fillStyle = "rgba(15, 23, 42, 0.95)";
    ctx.fill();

    // Luminous gradient progress fill
    const fillW = Math.max(4, (barW - 2) * p);
    const fillGrad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
    fillGrad.addColorStop(0, st.color);
    fillGrad.addColorStop(1, "#34d399");
    ctx.shadowColor = st.color;
    ctx.shadowBlur = 10;
    roundRect(bx + 1, by + 3, fillW, barH - 6, 4);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Leading white spark head at tip of progress fill
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(bx + 1 + fillW, by + 8, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSparksAndShockwaves() {
    // Expanding activation shockwave rings
    for (const sw of state.shockwaves) {
      const a = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.8;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3.5 * a + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Elongated velocity-aligned glowing welding spark streaks
    for (const sp of state.sparkStreaks) {
      const a = clamp(sp.life / sp.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.2 * a + 0.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawRepairBeams() {
    for (const beam of state.repairBeams) {
      const a = clamp(beam.life / beam.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = beam.color;
      ctx.lineWidth = 4 * a + 1.5;
      ctx.shadowColor = beam.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      const midX = (beam.x1 + beam.x2) / 2 + Math.sin(state.time * 40) * 8;
      const midY = (beam.y1 + beam.y2) / 2 + Math.cos(state.time * 40) * 6;
      ctx.quadraticCurveTo(midX, midY, beam.x2, beam.y2);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5 * a;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHealthHeart(x, y, size, filled, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.45);
    ctx.bezierCurveTo(-size * 0.85, -size * 0.05, -size * 0.82, -size * 0.72, 0, -size * 0.22);
    ctx.bezierCurveTo(size * 0.82, -size * 0.72, size * 0.85, -size * 0.05, 0, size * 0.45);
    ctx.closePath();
    if (filled) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 7;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#fff1f2";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.fill();
      ctx.strokeStyle = "rgba(251, 113, 133, 0.35)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTopHUD() {
    ctx.fillStyle = "rgba(4, 10, 22, 0.84)";
    ctx.fillRect(0, 0, WIDTH, 44);
    const emergencyHUD =
      state.mode === "playing" &&
      (state.missionTimer <= 15 ||
        state.penaltyFlash > 0 ||
        state.damageFlash > 0 ||
        state.lives === 1 ||
        (getNextRequiredStation()?.faulted && getNextRequiredStation().hp < 0.3));
    ctx.fillStyle = emergencyHUD
      ? `rgba(251, 113, 133, ${(0.55 + 0.4 * Math.sin(state.time * 12)).toFixed(3)})`
      : "rgba(56, 189, 248, 0.34)";
    ctx.fillRect(0, 43, WIDTH, 1.5);

    ctx.textBaseline = "middle";

    // 1. Score
    ctx.textAlign = "left";
    ctx.font = '600 9.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("SCORE", 18, 13);
    ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#f0f9ff";
    ctx.fillText(String(state.score).padStart(5, "0"), 18, 30);

    // 2. 90-second Countdown Timer (flashes crimson on -5s penalty or <= 15s)
    const lowTime = state.missionTimer <= 15;
    const penPulse = state.penaltyFlash > 0;
    ctx.font = '600 9.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = penPulse ? "#fb7185" : "#7ea3c4";
    ctx.fillText(penPulse ? "PENALTY -5s" : "TIME", 94, 13);
    ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = penPulse
      ? "#fda4af"
      : lowTime && Math.sin(state.time * 12) > 0
        ? "#fb7185"
        : lowTime
          ? "#fbbf24"
          : "#38bdf8";
    ctx.fillText(`${state.missionTimer.toFixed(1)}s`, 94, 30);

    // 3. Level Number
    ctx.font = '600 9.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("LEVEL", 178, 13);
    ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(String(state.ordersCompleted + 1).padStart(2, "0"), 178, 30);

    // Center Repair Order Sequence Pills (2 wide on L1, 4 balanced on L2, 6 compact on L3+)
    const required = getNextRequiredStation();
    const total = state.repairOrder.length;
    const doneCount = Math.min(state.repairOrderIndex, total);
    const progressPct = total > 0 ? doneCount / total : 0;
    const isTwoStep = total === 2;
    const isFourStep = total === 4;
    const chipW = isTwoStep ? 96 : isFourStep ? 58 : 42;
    const chipGap = isTwoStep ? 24 : isFourStep ? 10 : 8;
    const barTotalW = total * chipW + (total - 1) * chipGap;
    const seqStartX = Math.round(414 - barTotalW / 2);

    ctx.textAlign = "center";
    ctx.font = '700 8.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = required ? required.color : "#34d399";
    ctx.fillText(
      required
        ? `NEXT: ${required.label} (${doneCount + 1}/${total})`
        : "REPAIR ORDER COMPLETE",
      seqStartX + barTotalW / 2,
      10
    );

    state.repairOrder.forEach((sid, idx) => {
      const s = getStation(sid);
      if (!s) return;
      const cx = seqStartX + idx * (chipW + chipGap);
      const cy = 18;
      const done = idx < state.repairOrderIndex;
      const active = idx === state.repairOrderIndex;

      roundRect(cx, cy, chipW, 17, 5);
      ctx.fillStyle = done
        ? "rgba(52, 211, 153, 0.2)"
        : active
          ? s.dark
          : "rgba(10, 20, 38, 0.85)";
      ctx.fill();
      ctx.strokeStyle = done ? "#34d399" : active ? s.color : "rgba(126, 163, 196, 0.26)";
      ctx.lineWidth = active ? 2 : 1;
      ctx.stroke();

      ctx.font = '700 8.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = done ? "#6ee7b7" : active ? s.color : "rgba(148, 163, 184, 0.65)";
      const chipText = isTwoStep
        ? done
          ? `✓ ${s.label}`
          : `${idx + 1}. ${s.label}`
        : isFourStep
          ? done
            ? `✓ ${s.shortCode}`
            : `${idx + 1}.${s.shortCode}`
          : done
            ? `✓${s.shortCode}`
            : s.shortCode;
      ctx.fillText(chipText, cx + chipW / 2, cy + 9);

      if (idx < total - 1) {
        ctx.fillStyle = done ? "#34d399" : "rgba(126, 163, 196, 0.45)";
        ctx.fillText("›", cx + chipW + chipGap / 2, cy + 9);
      }
    });

    // Razor-sharp mini repair progress fill bar directly under the sequence chips
    const pbarX = seqStartX;
    const pbarY = 38;
    roundRect(pbarX, pbarY, barTotalW, 3.5, 2);
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.fill();
    if (progressPct > 0) {
      const pGrad = ctx.createLinearGradient(pbarX, 0, pbarX + barTotalW, 0);
      pGrad.addColorStop(0, "#38bdf8");
      pGrad.addColorStop(1, "#34d399");
      roundRect(pbarX, pbarY, Math.max(4, barTotalW * progressPct), 3.5, 2);
      ctx.fillStyle = pGrad;
      ctx.fill();
    }

    // 4. Repair Progress Counter (fraction + %)
    ctx.textAlign = "left";
    ctx.font = '600 9.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("REPAIR PROGRESS", 584, 13);
    ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = doneCount === total ? "#34d399" : required ? required.color : "#38bdf8";
    ctx.fillText(`${doneCount}/${total} (${Math.round(progressPct * 100)}%)`, 584, 30);

    // Three-Point Health Indicator (3 glowing heart pips + damage flash label)
    const dmgPulse = state.damageFlash > 0;
    const hpColor =
      state.lives >= 3
        ? "#34d399"
        : state.lives === 2
          ? "#fbbf24"
          : "#fb7185";
    ctx.textAlign = "right";
    ctx.font = '600 9.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = dmgPulse || (state.lives === 1 && Math.sin(state.time * 12) > 0) ? "#fb7185" : "#7ea3c4";
    ctx.fillText(dmgPulse ? "DAMAGE -1" : `HEALTH  ${state.lives}/${state.maxLives}`, 878, 13);

    for (let i = 0; i < state.maxLives; i++) {
      const lx = 868 - (state.maxLives - 1 - i) * 24;
      const ly = 30;
      const alive = i < state.lives;
      drawHealthHeart(lx, ly + 1, 11, alive, hpColor);
    }

    ctx.textBaseline = "alphabetic";
  }

  function drawDualEmergencyHUD() {
    if (state.mode !== "playing") return;
    const primary = getNextRequiredStation();
    const secondary = getSecondaryEmergencyStation();
    if (!primary && !secondary) return;

    const stripY = 48;
    const stripH = 22;
    const pillW = 204;
    const gap = 22;
    const totalW = secondary ? pillW * 2 + gap : pillW;
    const startX = Math.round((WIDTH - totalW) / 2);

    const targets = [{ st: primary, rank: "1ST", label: "PRIORITY", active: true }];
    if (secondary) {
      targets.push({ st: secondary, rank: "2ND", label: "QUEUED", active: false });
    }

    ctx.save();
    ctx.textBaseline = "middle";
    targets.forEach((item, idx) => {
      const st = item.st;
      if (!st) return;
      const px = startX + idx * (pillW + gap);
      const crit = st.hp < 0.3;
      const pulse = 0.5 + 0.5 * Math.sin(state.time * (item.active ? 10 : 4));
      const stroke = crit ? "#fb7185" : item.active ? st.color : "rgba(251, 191, 36, 0.55)";

      roundRect(px, stripY, pillW, stripH, 11);
      ctx.fillStyle = item.active ? "rgba(8, 16, 32, 0.92)" : "rgba(8, 14, 26, 0.84)";
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = item.active ? 1.8 : 1.2;
      ctx.stroke();

      // Pulsing emergency beacon dot
      ctx.beginPath();
      ctx.arc(px + 13, stripY + stripH / 2, 4, 0, Math.PI * 2);
      ctx.fillStyle = crit ? "#fb7185" : st.color;
      ctx.globalAlpha = item.active ? 0.55 + pulse * 0.45 : 0.6;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Priority tag + station name + live HP%
      ctx.textAlign = "left";
      ctx.font = '800 8.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = item.active ? (crit ? "#fda4af" : st.color) : "#fbbf24";
      ctx.fillText(item.rank, px + 22, stripY + stripH / 2 + 0.5);

      ctx.font = '700 9.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText(st.label, px + 46, stripY + stripH / 2 + 0.5, 116);

      ctx.textAlign = "right";
      ctx.font = '700 9px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = crit ? "#fb7185" : item.active ? "#34d399" : "#94a3b8";
      ctx.fillText(`${Math.max(0, Math.round(st.hp * 100))}%`, px + pillW - 10, stripY + stripH / 2 + 0.5);

      // Connecting arrow between Priority 1 -> Priority 2
      if (idx === 0 && secondary) {
        ctx.textAlign = "center";
        ctx.font = '800 12px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
        ctx.fillText("→", px + pillW + gap / 2, stripY + stripH / 2 + 0.5);
      }
    });
    ctx.restore();
  }

  function drawAlertBanner() {
    if (state.mode !== "playing") return;

    // Show explicit alert banner, OR persistent emergency alert if a station/timer is critical
    let banner = state.alertBanner;
    const required = getNextRequiredStation();
    const isCriticalStation = required && required.faulted && required.hp < 0.3;
    const isLowTime = state.missionTimer <= 15;

    if (!banner && (isCriticalStation || isLowTime)) {
      banner = {
        type: "emergency",
        title: "EMERGENCY ALERT",
        message: isCriticalStation
          ? `${required.label} critical (${Math.max(1, Math.round(required.hp * 100))}%) — repair immediately!`
          : `Low mission timer (${state.missionTimer.toFixed(1)}s) — finish repair sequence!`,
        timer: 1,
        duration: 1,
      };
    }
    if (!banner) return;

    const palette = {
      emergency: { accent: "#fb7185", bg: "rgba(42, 8, 18, 0.92)", icon: "!" },
      error: { accent: "#f43f5e", bg: "rgba(40, 10, 22, 0.94)", icon: "✕" },
      success: { accent: "#34d399", bg: "rgba(6, 34, 28, 0.92)", icon: "✓" },
      mission: { accent: "#38bdf8", bg: "rgba(7, 22, 42, 0.92)", icon: "◆" },
    };
    const style = palette[banner.type] || palette.mission;

    // Smooth slide-in & fade-out alpha
    const elapsed = banner.duration - banner.timer;
    const fadeIn = clamp(elapsed / 0.14, 0, 1);
    const fadeOut = banner.duration > 1 ? clamp(banner.timer / 0.35, 0, 1) : 1;
    const alpha = Math.min(fadeIn, fadeOut);
    const pulse = banner.type === "emergency" ? 0.5 + 0.5 * Math.sin(state.time * 12) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    const bw = 490;
    const bh = 42;
    const bx = (WIDTH - bw) / 2;
    const by = 76 - (1 - fadeIn) * 6;

    ctx.shadowColor = style.accent;
    ctx.shadowBlur = banner.type === "emergency" ? 10 + pulse * 10 : 8;
    roundRect(bx, by, bw, bh, 10);
    ctx.fillStyle = style.bg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = banner.type === "emergency" || banner.type === "error" ? 2 : 1.5;
    ctx.stroke();

    // Left icon chip
    roundRect(bx + 9, by + 8, 26, 26, 6);
    ctx.fillStyle = style.accent;
    ctx.fill();
    ctx.font = '800 14px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#040812";
    ctx.fillText(style.icon, bx + 22, by + 21.5);

    // Title & message
    ctx.textAlign = "left";
    ctx.font = '800 10px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = style.accent;
    ctx.fillText(banner.title, bx + 46, by + 14);

    ctx.font = '600 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#f0f9ff";
    ctx.fillText(banner.message, bx + 46, by + 29, bw - 60);

    // Subtle remaining-duration bar along bottom edge of timed banners
    if (state.alertBanner === banner && banner.duration > 0) {
      const pct = clamp(banner.timer / banner.duration, 0, 1);
      ctx.fillStyle = style.accent;
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillRect(bx + 10, by + bh - 3, Math.max(0, (bw - 20) * pct), 2);
    }

    ctx.textBaseline = "alphabetic";
    ctx.restore();
  }

  function drawParticlesAndFloats() {
    for (const p of state.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * a + 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const f of state.floats) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `700 ${f.size}px "Cascadia Code", Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(4, 10, 22, 0.85)";
      ctx.fillText(f.text, f.x + 1.5, f.y + 1.5);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function drawHoloButton(rect, label, activeHover, accent = "#38bdf8") {
    ctx.save();
    roundRect(rect.x, rect.y, rect.w, rect.h, 10);
    const g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    if (activeHover) {
      g.addColorStop(0, "rgba(56, 189, 248, 0.42)");
      g.addColorStop(1, "rgba(13, 148, 136, 0.42)");
    } else {
      g.addColorStop(0, "rgba(14, 42, 74, 0.92)");
      g.addColorStop(1, "rgba(7, 22, 42, 0.94)");
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = activeHover ? "#e0f2fe" : accent;
    ctx.lineWidth = activeHover ? 2.5 : 1.8;
    ctx.stroke();

    ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f0f9ff";
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
    ctx.restore();
  }

  function drawOverlay() {
    if (state.mode === "playing") return;

    // Translucent dark holographic veil
    ctx.fillStyle = "rgba(3, 9, 20, 0.62)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const cardW = state.mode === "instructions" ? 540 : 470;
    const cardH =
      state.mode === "instructions"
        ? 364
        : state.mode === "title" || state.mode === "paused"
          ? 336
          : state.mode === "gameover" || state.mode === "levelcomplete" || state.mode === "victory"
          ? 314
          : 284;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2 + 12;

    ctx.save();
    roundRect(cardX, cardY, cardW, cardH, 18);
    const bg = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    bg.addColorStop(0, "rgba(10, 24, 48, 0.96)");
    bg.addColorStop(1, "rgba(5, 13, 28, 0.97)");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle =
      state.mode === "victory"
        ? "rgba(251, 191, 36, 0.78)"
        : state.mode === "levelcomplete"
          ? "rgba(52, 211, 153, 0.7)"
          : state.mode === "gameover"
            ? "rgba(251, 113, 133, 0.7)"
            : "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Futuristic corner bracket accents on menu card
    const bLen = 18;
    ctx.strokeStyle =
      state.mode === "victory"
        ? "#fbbf24"
        : state.mode === "gameover"
          ? "#fb7185"
          : state.mode === "levelcomplete"
            ? "#34d399"
            : "#38bdf8";
    ctx.lineWidth = 2.5;
    for (const [cx, cy, sx, sy] of [
      [cardX, cardY, 1, 1],
      [cardX + cardW, cardY, -1, 1],
      [cardX, cardY + cardH, 1, -1],
      [cardX + cardW, cardY + cardH, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * bLen);
      ctx.lineTo(cx, cy + sy * 6);
      ctx.moveTo(cx + sx * 6, cy);
      ctx.lineTo(cx + sx * bLen, cy);
      ctx.stroke();
    }

    // Top accent bar
    roundRect(cardX + 32, cardY + 14, cardW - 64, 3, 2);
    ctx.fillStyle = state.mode === "gameover" ? "#fb7185" : state.mode === "levelcomplete" ? "#34d399" : "#2dd4bf";
    ctx.fill();
    ctx.restore();

    ctx.textAlign = "center";

    if (state.mode === "title") {
      // Glowing medical emblem cross icon
      ctx.beginPath();
      ctx.arc(450, 166, 22, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(45, 212, 191, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "#2dd4bf";
      ctx.lineWidth = 2;
      ctx.stroke();
      drawTreatmentSymbol("cross", 450, 166, 20, "#2dd4bf");

      ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("STARSHIP DOCTOR", 450, 218);

      ctx.font = '600 11.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText("USV AURORA  •  EMERGENCY REPAIR SYSTEM", 450, 242);

      // Start Menu Buttons: Play, Instructions, Sound
      drawHoloButton(state.buttons.start, "PLAY", state.hoverTarget === "btn-start", "#34d399");
      drawHoloButton(state.buttons.instructions, "INSTRUCTIONS", state.hoverTarget === "btn-instructions", "#38bdf8");
      drawHoloButton(
        state.buttons.soundMenu,
        AudioFX.muted ? "SOUND: OFF" : "SOUND: ON",
        state.hoverTarget === "btn-sound",
        AudioFX.muted ? "#fb7185" : "#2dd4bf"
      );

      ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "rgba(126, 163, 196, 0.85)";
      ctx.fillText(`HIGH SCORE: ${state.highScore}`, 450, 432);
    } else if (state.mode === "instructions") {
      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#38bdf8";
      ctx.fillText("MISSION BRIEFING & CONTROLS", 450, 132);

      ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("INSTRUCTIONS", 450, 160);

      const rows = [
        { key: "WASD / ARROWS", text: "Move astronaut (or click floor / press 1–6)", color: "#38bdf8" },
        { key: "E KEY", text: "Repair station when inside glowing ring", color: "#34d399" },
        { key: "REPAIR ORDER", text: "Follow 1ST → 2ND HUD order (-5s if wrong)", color: "#fbbf24" },
        { key: "HAZARDS & HP", text: "Dodge moving arcs, orbs & zones (3 HP)", color: "#fb7185" },
        { key: "LEVELS", text: "L1: Power → Oxygen  •  L2: RXR → LIF → NAV → COM", color: "#a78bfa" },
      ];
      rows.forEach((row, i) => {
        const ry = 186 + i * 40;
        roundRect(212, ry, 476, 33, 7);
        ctx.fillStyle = "rgba(12, 28, 52, 0.82)";
        ctx.fill();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
        ctx.lineWidth = 1;
        ctx.stroke();

        roundRect(220, ry + 6, 114, 21, 5);
        ctx.fillStyle = "rgba(4, 10, 22, 0.9)";
        ctx.fill();
        ctx.strokeStyle = row.color;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.font = '700 8.5px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = "center";
        ctx.fillStyle = row.color;
        ctx.fillText(row.key, 277, ry + 19.5);

        ctx.font = '600 11.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = "left";
        ctx.fillStyle = "#e2f1ff";
        ctx.fillText(row.text, 346, ry + 20.5);
      });

      ctx.textAlign = "center";
      drawHoloButton(state.buttons.backMenu, "BACK TO MENU", state.hoverTarget === "btn-back", "#38bdf8");
    } else if (state.mode === "paused") {
      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#fbbf24";
      ctx.fillText("SYSTEM ON STANDBY", 450, 140);

      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("MISSION PAUSED", 450, 168);

      ctx.font = '600 11px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText(
        `LVL ${state.ordersCompleted + 1}  •  SCORE ${state.score}  •  HP ${state.lives}/${state.maxLives}  •  ${state.missionTimer.toFixed(1)}s`,
        450,
        200
      );

      drawHoloButton(state.buttons.resume, "RESUME", state.hoverTarget === "btn-resume", "#34d399");
      drawHoloButton(state.buttons.restart, "RESTART SHIFT", state.hoverTarget === "btn-restart", "#38bdf8");
      drawHoloButton(
        state.buttons.soundPause,
        AudioFX.muted ? "SOUND: OFF" : "SOUND: ON",
        state.hoverTarget === "btn-sound-pause",
        AudioFX.muted ? "#fb7185" : "#2dd4bf"
      );
      drawHoloButton(state.buttons.mainMenu, "MAIN MENU", state.hoverTarget === "btn-menu", "#94a3b8");
    } else if (state.mode === "levelcomplete" && state.completedSummary) {
      const sum = state.completedSummary;

      // Glowing emerald check-shield badge
      ctx.beginPath();
      ctx.arc(450, cardY + 46, 20, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(52, 211, 153, 0.16)";
      ctx.fill();
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = "#a7f3d0";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(441, cardY + 46);
      ctx.lineTo(447, cardY + 52);
      ctx.lineTo(459, cardY + 39);
      ctx.stroke();

      ctx.font = '700 10.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#34d399";
      ctx.fillText(`LEVEL ${sum.level}  •  ALL SYSTEMS ONLINE`, 450, cardY + 78);

      ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("MISSION COMPLETED", 450, cardY + 108);

      const stats = [
        { label: "SCORE", value: String(sum.score), color: "#f0f9ff" },
        { label: "SYSTEMS REPAIRED", value: `${sum.systemsCount} / ${sum.systemsCount}`, color: "#34d399" },
        { label: "TIME REMAINING", value: `${sum.timeLeft.toFixed(1)}s`, color: "#38bdf8" },
        { label: "PENALTIES", value: sum.penaltyTimeTotal > 0 ? `-${sum.penaltyTimeTotal}s` : "NONE", color: sum.penaltyTimeTotal > 0 ? "#fb7185" : "#34d399" },
      ];
      stats.forEach((st, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const sx = 281 + col * 184;
        const sy = cardY + 124 + row * 52;
        roundRect(sx, sy, 154, 42, 8);
        ctx.fillStyle = "rgba(8, 32, 34, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = "#7ea3c4";
        ctx.fillText(st.label, sx + 77, sy + 14);
        ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = st.color;
        ctx.fillText(st.value, sx + 77, sy + 32);
      });

      ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText(
        `NEXT: LEVEL ${sum.nextLevel} (${sum.nextCount} SYSTEMS • START: ${sum.nextFirstLabel})`,
        450,
        cardY + 236
      );

      drawHoloButton(state.buttons.continueBtn, "CONTINUE", state.hoverTarget === "btn-continue", "#34d399");
    } else if (state.mode === "victory" && state.completedSummary) {
      const sum = state.completedSummary;

      // Glowing golden-emerald victory badge
      ctx.beginPath();
      ctx.arc(450, cardY + 46, 21, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(251, 191, 36, 0.16)";
      ctx.fill();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = "#6ee7b7";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(441, cardY + 46);
      ctx.lineTo(447, cardY + 52);
      ctx.lineTo(459, cardY + 39);
      ctx.stroke();

      ctx.font = '700 10.5px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#fbbf24";
      ctx.fillText(`ALL ${TOTAL_LEVELS} LEVELS CLEARED  •  SHIP SAVED`, 450, cardY + 78);

      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("MISSION SUCCESS", 450, cardY + 108);

      const stats = [
        { label: "FINAL SCORE", value: String(sum.score), color: "#f0f9ff" },
        { label: "SYSTEMS FIXED", value: String(sum.systemsCount), color: "#34d399" },
        { label: "HEALTH LEFT", value: `${sum.livesLeft} / ${state.maxLives}`, color: "#38bdf8" },
        { label: "HIGH SCORE", value: String(state.highScore), color: "#fbbf24" },
      ];
      stats.forEach((st, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const sx = 281 + col * 184;
        const sy = cardY + 124 + row * 52;
        roundRect(sx, sy, 154, 42, 8);
        ctx.fillStyle = "rgba(8, 32, 34, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = "#7ea3c4";
        ctx.fillText(st.label, sx + 77, sy + 14);
        ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = st.color;
        ctx.fillText(st.value, sx + 77, sy + 32);
      });

      ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = sum.penaltyTimeTotal > 0 ? "#fda4af" : "#6ee7b7";
      ctx.fillText(
        sum.penaltyTimeTotal > 0
          ? `TIME LEFT: ${sum.timeLeft.toFixed(1)}s  •  PENALTIES: -${sum.penaltyTimeTotal}s`
          : `TIME LEFT: ${sum.timeLeft.toFixed(1)}s  •  PERFECT ORDER!`,
        450,
        cardY + 236
      );

      drawHoloButton(state.buttons.playAgain, "PLAY AGAIN", state.hoverTarget === "btn-again", "#34d399");
      drawHoloButton(state.buttons.endMenu, "MAIN MENU", state.hoverTarget === "btn-end-menu", "#38bdf8");
    } else if (state.mode === "gameover") {
      ctx.font = '700 11px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#fb7185";
      ctx.fillText(state.endReason, 450, cardY + 52);

      ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("MISSION FAILED", 450, cardY + 90);

      // Summary stats grid
      const stats = [
        { label: "FINAL SCORE", value: String(state.score), color: "#f0f9ff" },
        { label: "SYSTEMS FIXED", value: String(state.saved), color: "#34d399" },
        { label: "HEALTH LEFT", value: `${state.lives} / ${state.maxLives}`, color: "#fb7185" },
        { label: "HIGH SCORE", value: String(state.highScore), color: "#38bdf8" },
      ];
      stats.forEach((st, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const sx = 281 + col * 184;
        const sy = cardY + 116 + row * 56;
        roundRect(sx, sy, 154, 44, 8);
        ctx.fillStyle = "rgba(12, 30, 56, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(251, 113, 133, 0.3)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = "#7ea3c4";
        ctx.fillText(st.label, sx + 77, sy + 15);
        ctx.font = '700 16px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = st.color;
        ctx.fillText(st.value, sx + 77, sy + 34);
      });

      // Summary penalty line when wrong repairs occurred
      if (state.wrongRepairs > 0) {
        ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = "#fda4af";
        ctx.fillText(
          `WRONG REPAIRS: ${state.wrongRepairs}  •  PENALTY TIME: -${state.penaltyTimeTotal}s`,
          450,
          cardY + 236
        );
      }

      drawHoloButton(state.buttons.playAgain, "RESTART", state.hoverTarget === "btn-again", "#fb7185");
      drawHoloButton(state.buttons.endMenu, "MAIN MENU", state.hoverTarget === "btn-end-menu", "#38bdf8");
    }
  }

  function drawDeckObstacles(layer) {
    const t = state.time;
    const docY = state.doctor.y;

    for (const obs of getActiveDeckObstacles()) {
      const bottomY = obs.y + obs.h;
      if (layer === "behind" && bottomY > docY) continue;
      if (layer === "front" && bottomY <= docY) continue;

      const { x, y, w, h } = obs;

      // Grounded contact shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h + 2, w * 0.48, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (obs.type === "barrier") {
        // Metallic hazard barrier blocking upper corridor lane
        const topY = y - 10;
        const barH = h + 10;
        roundRect(x, topY, w, barH, 5);
        const bg = ctx.createLinearGradient(x, topY, x, topY + barH);
        bg.addColorStop(0, "#2f4461");
        bg.addColorStop(0.55, "#162338");
        bg.addColorStop(1, "#0a1220");
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = "#4b6a91";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Hazard stripe band across front face
        drawHazardStripe(ctx, x + 5, topY + 12, w - 10, 9, 7, "#090f1a", "rgba(245, 158, 11, 0.82)");

        // Bolted end stanchions + blinking amber beacon caps
        const blink = 0.5 + 0.5 * Math.sin(t * 5.2);
        for (const sx of [x + 6, x + w - 12]) {
          ctx.fillStyle = "#1f324d";
          ctx.fillRect(sx, topY - 4, 6, barH + 4);
          ctx.fillStyle = `rgba(251, 191, 36, ${(0.45 + blink * 0.55).toFixed(2)})`;
          ctx.fillRect(sx + 1, topY - 3, 4, 4);
        }
        drawRivet(ctx, x + 16, topY + 6, 1.2);
        drawRivet(ctx, x + w - 16, topY + 6, 1.2);
      } else if (obs.type === "machine") {
        // Glowing sci-fi diagnostic control machine
        const topY = y - 18;
        const fullH = h + 18;
        roundRect(x, topY, w, fullH, 6);
        const mg = ctx.createLinearGradient(x, topY, x, topY + fullH);
        mg.addColorStop(0, "#243752");
        mg.addColorStop(0.5, "#122036");
        mg.addColorStop(1, "#08101e");
        ctx.fillStyle = mg;
        ctx.fill();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Glowing mini oscilloscope screen on top angled deck
        roundRect(x + 7, topY + 6, w - 14, 18, 3);
        ctx.fillStyle = "#030a14";
        ctx.fill();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let i = 3; i <= w - 17; i += 3) {
          const wy = topY + 15 + Math.sin(t * 5.5 + i * 0.45) * 4;
          if (i === 3) ctx.moveTo(x + 7 + i, wy);
          else ctx.lineTo(x + 7 + i, wy);
        }
        ctx.stroke();

        // Vent louvers & blinking status LEDs on lower cabinet face
        for (let vy = topY + 30; vy < topY + fullH - 8; vy += 5) {
          ctx.fillStyle = "#070e1a";
          ctx.fillRect(x + 8, vy, w - 16, 2.5);
        }
        ctx.fillStyle = Math.sin(t * 4) > 0 ? "#2dd4bf" : "#0e7490";
        ctx.fillRect(x + 8, topY + 26, 6, 3);
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(x + 17, topY + 26, 6, 3);
      } else if (obs.type === "container") {
        // Heavy ribbed cargo storage container blocking middle-right lane
        const topY = y - 16;
        const fullH = h + 16;
        roundRect(x, topY, w, fullH, 6);
        const cg = ctx.createLinearGradient(x, topY, x, topY + fullH);
        cg.addColorStop(0, "#334763");
        cg.addColorStop(0.28, "#1f3048");
        cg.addColorStop(1, "#0d1726");
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.strokeStyle = "#526f94";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Recessed top lid bevel + ribbed steel reinforcements
        roundRect(x + 5, topY + 4, w - 10, 12, 3);
        ctx.fillStyle = "#263a56";
        ctx.fill();
        ctx.strokeStyle = "rgba(186, 230, 253, 0.2)";
        ctx.lineWidth = 1;
        ctx.stroke();

        for (let rx = x + 12; rx < x + w - 10; rx += 12) {
          ctx.fillStyle = "rgba(5, 11, 22, 0.7)";
          ctx.fillRect(rx, topY + 20, 3, fullH - 26);
          ctx.fillStyle = "rgba(148, 192, 232, 0.14)";
          ctx.fillRect(rx + 3, topY + 20, 1, fullH - 26);
        }

        // Amber latch trim, lock LED & cargo stencil
        ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
        ctx.fillRect(x + 6, topY + 18, w - 12, 3);
        ctx.fillStyle = "#34d399";
        ctx.fillRect(x + w - 12, topY + 8, 5, 3);
        ctx.font = '700 7.5px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(226, 241, 255, 0.72)";
        ctx.fillText(obs.label, x + w / 2, topY + fullH - 7);
      } else if (obs.type === "equipment") {
        // Compact futuristic medical/engineering equipment cart
        const topY = y - 14;
        const fullH = h + 14;
        roundRect(x, topY, w, fullH, 5);
        const eg = ctx.createLinearGradient(x, topY, x, topY + fullH);
        eg.addColorStop(0, "#2b4260");
        eg.addColorStop(0.6, "#142338");
        eg.addColorStop(1, "#091220");
        ctx.fillStyle = eg;
        ctx.fill();
        ctx.strokeStyle = obs.id === "equip-left" ? "rgba(52, 211, 153, 0.52)" : "rgba(251, 191, 36, 0.52)";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Top twin glowing canisters / tool tray
        const c1 = obs.id === "equip-left" ? "#34d399" : "#38bdf8";
        const c2 = obs.id === "equip-left" ? "#2dd4bf" : "#fbbf24";
        roundRect(x + 7, topY - 4, 10, 12, 3);
        ctx.fillStyle = c1;
        ctx.fill();
        roundRect(x + 22, topY - 4, 10, 12, 3);
        ctx.fillStyle = c2;
        ctx.fill();

        // Medical cross or wrench stripe on cart front
        if (obs.id === "equip-left") {
          drawTreatmentSymbol("cross", x + w / 2, topY + 24, 9, "#34d399");
        } else {
          ctx.fillStyle = "#fbbf24";
          ctx.fillRect(x + 10, topY + 21, w - 20, 3);
          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(x + 14, topY + 27, w - 28, 3);
        }

        // Corner rivets
        drawRivet(ctx, x + 5, topY + fullH - 5, 1.1);
        drawRivet(ctx, x + w - 5, topY + fullH - 5, 1.1);
      } else if (obs.type === "energy") {
        // Glowing high-voltage energy panel pylon (Level 2+ challenge obstacle)
        const topY = y - 20;
        const fullH = h + 20;
        roundRect(x, topY, w, fullH, 6);
        const eg = ctx.createLinearGradient(x, topY, x, topY + fullH);
        eg.addColorStop(0, "#2c1e54");
        eg.addColorStop(0.55, "#151232");
        eg.addColorStop(1, "#09081a");
        ctx.fillStyle = eg;
        ctx.fill();
        ctx.strokeStyle = "#a78bfa";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Cascading glowing plasma bars
        for (let i = 0; i < 4; i++) {
          const lit = (Math.floor(t * 6) + i) % 4 !== 0;
          const by = topY + fullH - 12 - i * 8;
          ctx.fillStyle = !lit ? "#1f1840" : i >= 2 ? "#38bdf8" : "#a78bfa";
          ctx.fillRect(x + 8, by, w - 16, 4.5);
        }

        // Pulsing top energy node orb
        ctx.save();
        ctx.shadowColor = "#a78bfa";
        ctx.shadowBlur = 12;
        ctx.fillStyle = "#e9d5ff";
        ctx.beginPath();
        ctx.arc(x + w / 2, topY + 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (obs.type === "damaged") {
        // Cracked, scorched damaged machinery vent (Level 2+ challenge obstacle)
        const topY = y - 16;
        const fullH = h + 16;
        roundRect(x, topY, w, fullH, 5);
        const dg = ctx.createLinearGradient(x, topY, x, topY + fullH);
        dg.addColorStop(0, "#2e1a22");
        dg.addColorStop(0.5, "#191018");
        dg.addColorStop(1, "#0a0810");
        ctx.fillStyle = dg;
        ctx.fill();
        ctx.strokeStyle = "#fb7185";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Broken louver grille bars
        for (let gy = topY + 8; gy < topY + fullH - 8; gy += 6) {
          ctx.fillStyle = "#06040a";
          ctx.fillRect(x + 6, gy, w - 12, 3.2);
        }
        // Jagged crack & blinking crimson warning LED
        ctx.strokeStyle = "#040207";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 10, topY + 4);
        ctx.lineTo(x + 22, topY + 20);
        ctx.lineTo(x + 14, topY + fullH - 6);
        ctx.stroke();
        ctx.fillStyle = Math.sin(t * 11) > 0 ? "#fb7185" : "#450a0a";
        ctx.fillRect(x + w - 11, topY + 4, 6, 4);
      }
    }
  }

  function samplePolyline(pts, u) {
    // Returns { x, y, angle } at normalized arc-length u in [0, 1]
    const segs = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const len = Math.hypot(dx, dy);
      segs.push({ x1: pts[i][0], y1: pts[i][1], dx, dy, len, start: total });
      total += len;
    }
    const dist = clamp(u, 0, 1) * total;
    for (const s of segs) {
      if (dist <= s.start + s.len || s === segs[segs.length - 1]) {
        const local = s.len > 0 ? clamp((dist - s.start) / s.len, 0, 1) : 0;
        return {
          x: s.x1 + s.dx * local,
          y: s.y1 + s.dy * local,
          angle: Math.atan2(s.dy, s.dx),
        };
      }
    }
    return { x: pts[0][0], y: pts[0][1], angle: 0 };
  }

  function drawAnimatedRoute(pts, colorRGB, count, speed, t) {
    // Subtle glowing dashed floor guide ribbon
    ctx.save();
    ctx.strokeStyle = `rgba(${colorRGB}, 0.24)`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -t * 28;
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Moving directional chevrons oriented tangent to the actual obstacle-free route
    for (let i = 0; i < count; i++) {
      const phase = (t * speed + i / count) % 1;
      const sample = samplePolyline(pts, phase);
      const a = Math.sin(phase * Math.PI) * 0.92;
      ctx.save();
      ctx.translate(sample.x, sample.y);
      ctx.rotate(sample.angle);
      ctx.strokeStyle = `rgba(${colorRGB}, ${a.toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(6, 0);
      ctx.lineTo(-6, 8);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawLevel1Guidance() {
    if (state.mode !== "playing" || state.ordersCompleted !== 0) return;
    const step = state.repairOrderIndex;
    const power = getStation("power");
    const oxygen = getStation("oxygen");
    if (!power || !oxygen) return;

    const t = state.time;
    ctx.save();

    // Floor step markers directly in front of the two separate Level 1 stations
    for (const marker of [
      { st: power, num: "1", done: step > 0, active: step === 0, rgb: "251, 191, 36" },
      { st: oxygen, num: "2", done: false, active: step === 1, rgb: "56, 189, 248" },
    ]) {
      const mx = marker.st.interactX - 58;
      const my = marker.st.interactY + 2;
      ctx.beginPath();
      ctx.arc(mx, my, 10, 0, Math.PI * 2);
      ctx.fillStyle = marker.done ? "rgba(6, 78, 59, 0.92)" : marker.active ? `rgba(${marker.rgb}, 0.22)` : "rgba(9, 19, 36, 0.85)";
      ctx.fill();
      ctx.strokeStyle = marker.done ? "#34d399" : marker.active ? `rgb(${marker.rgb})` : `rgba(${marker.rgb}, 0.45)`;
      ctx.lineWidth = marker.active ? 2 : 1.4;
      ctx.stroke();
      ctx.font = '800 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = marker.done ? "#6ee7b7" : marker.active ? "#f0f9ff" : `rgba(${marker.rgb}, 0.78)`;
      ctx.fillText(marker.done ? "✓" : marker.num, mx, my + 0.5);
    }
    ctx.textBaseline = "alphabetic";

    if (step === 0) {
      // Collision-free amber route through the west gate to POWER (left)
      const route = [
        [432, 384],
        [322, 384],
        [244, 384],
        [185, 352],
      ];
      drawAnimatedRoute(route, "251, 191, 36", 4, 0.42, t);
      ctx.font = '700 9.5px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(253, 224, 71, 0.9)";
      ctx.fillText("◀  STEP 1: POWER FIRST", 342, 366);
    } else if (step === 1) {
      // Collision-free cyan route weaving through west gate and BELOW container-east to OXYGEN (right)
      const route = [
        [185, 352],
        [244, 384],
        [390, 384],
        [516, 424],
        [636, 424],
        [715, 352],
      ];
      drawAnimatedRoute(route, "56, 189, 248", 6, 0.28, t);
      ctx.font = '700 9.5px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(125, 211, 252, 0.92)";
      ctx.fillText("STEP 2: NOW REPAIR OXYGEN  ▶", 450, 366);
    }

    ctx.restore();
  }

  function drawLevelTransition() {
    const tr = state.levelTransition;
    if (!tr) return;

    const u = clamp(tr.timer / tr.duration, 0, 1);
    // Smooth sine-eased fade in (0..0.5) -> peak darkness at midpoint -> fade out (0.5..1)
    const veilAlpha = Math.sin(u * Math.PI);
    const barPct = clamp(u / 0.88, 0, 1);

    ctx.save();
    ctx.fillStyle = `rgba(4, 6, 16, ${(veilAlpha * 0.96).toFixed(3)})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle horizontal warp streaks across the transition veil
    ctx.strokeStyle = `rgba(167, 139, 250, ${(veilAlpha * 0.28).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const sy = 80 + i * 54;
      const sx = ((tr.timer * 720 + i * 180) % (WIDTH + 240)) - 180;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 140, sy);
      ctx.stroke();
    }

    // Centered holographic transition card
    const cardAlpha = clamp(veilAlpha * 1.35, 0, 1);
    ctx.globalAlpha = cardAlpha;
    const cw = 420;
    const ch = 128;
    const cx = (WIDTH - cw) / 2;
    const cy = (HEIGHT - ch) / 2;

    roundRect(cx, cy, cw, ch, 14);
    ctx.fillStyle = "rgba(12, 16, 36, 0.96)";
    ctx.fill();
    ctx.strokeStyle = tr.targetLevel >= 2 ? "#a78bfa" : "#38bdf8";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = '700 10.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(
      tr.targetLevel >= 2 ? "LOADING ADVANCED ENVIRONMENT" : "INITIALIZING DECK",
      450,
      cy + 28
    );

    ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#f0f9ff";
    ctx.fillText(`LEVEL ${tr.targetLevel}`, 450, cy + 62);

    ctx.font = '600 10.5px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#34d399";
    ctx.fillText(`SCORE PRESERVED: ${state.score}  •  POSITION RESET`, 450, cy + 86);

    // Smooth loading progress bar
    const bx = cx + 52;
    const by = cy + 101;
    const bw = cw - 104;
    roundRect(bx, by, bw, 7, 3.5);
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.fill();
    const lg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    lg.addColorStop(0, "#38bdf8");
    lg.addColorStop(0.5, "#a78bfa");
    lg.addColorStop(1, "#34d399");
    roundRect(bx, by, Math.max(6, bw * barPct), 7, 3.5);
    ctx.fillStyle = lg;
    ctx.fill();

    ctx.restore();
  }

  function drawHazards() {
    if (state.mode === "title") return;
    const t = state.time;

    for (const hz of state.hazards) {
      const cx = hz.x + hz.w / 2;
      const cy = hz.y + hz.h / 2;

      if (hz.type === "arc") {
        // Subtle horizontal patrol guide rail
        ctx.save();
        ctx.strokeStyle = "rgba(253, 224, 71, 0.2)";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(hz.minX, cy);
        ctx.lineTo(hz.maxX + hz.w, cy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Ambient glow halo around electrical arc
        const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
        glow.addColorStop(0, "rgba(253, 224, 71, 0.34)");
        glow.addColorStop(0.5, "rgba(56, 189, 248, 0.14)");
        glow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, 38, 0, Math.PI * 2);
        ctx.fill();

        // Twin hovering emitter nodes
        for (const nx of [hz.x + 6, hz.x + hz.w - 6]) {
          ctx.fillStyle = "#1f2937";
          ctx.beginPath();
          ctx.arc(nx, cy, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(nx, cy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Live crackling jagged lightning bolt between emitters
        ctx.shadowColor = "#fde047";
        ctx.shadowBlur = 10;
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(hz.x + 10, cy);
        for (let i = 1; i <= 4; i++) {
          const bx = hz.x + 10 + i * ((hz.w - 20) / 5);
          const by = cy + Math.sin(t * 36 + i * 2.9 + hz.phase) * 6.5;
          ctx.lineTo(bx, by);
        }
        ctx.lineTo(hz.x + hz.w - 10, cy);
        ctx.stroke();
        ctx.restore();
      } else if (hz.type === "plasma") {
        // Vertical track rail for animated plasma energy obstacle
        ctx.save();
        ctx.strokeStyle = "rgba(167, 139, 250, 0.25)";
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(cx, hz.minY + 4);
        ctx.lineTo(cx, hz.maxY + hz.h - 4);
        ctx.stroke();
        ctx.setLineDash([]);

        // Radiant plasma aura
        const pGlow = ctx.createRadialGradient(cx, cy, 3, cx, cy, 32);
        pGlow.addColorStop(0, "rgba(233, 213, 255, 0.65)");
        pGlow.addColorStop(0.4, "rgba(167, 139, 250, 0.35)");
        pGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = pGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, 32, 0, Math.PI * 2);
        ctx.fill();

        // Spinning concentric energy containment rings
        ctx.translate(cx, cy);
        for (let i = 0; i < 2; i++) {
          ctx.save();
          ctx.rotate(t * (i === 0 ? 4.2 : -3.6) + i * 1.1);
          ctx.strokeStyle = i === 0 ? "#c4b5fd" : "#f472b6";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, 15, 6.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Bright plasma orb core
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "#a78bfa";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (hz.type === "danger") {
        // Drifting crimson radiation / arc danger zone with scrolling hazard stripes
        const pulse = 0.5 + 0.5 * Math.sin(t * 7 + hz.phase);
        ctx.save();
        roundRect(hz.x, hz.y, hz.w, hz.h, 8);
        ctx.fillStyle = `rgba(225, 29, 72, ${(0.18 + pulse * 0.14).toFixed(3)})`;
        ctx.fill();

        ctx.save();
        roundRect(hz.x, hz.y, hz.w, hz.h, 8);
        ctx.clip();
        ctx.strokeStyle = `rgba(251, 113, 133, ${(0.34 + pulse * 0.25).toFixed(3)})`;
        ctx.lineWidth = 3;
        const offset = (t * 28) % 14;
        for (let sx = hz.x - hz.h - 14; sx < hz.x + hz.w + hz.h; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(sx + offset, hz.y + hz.h);
          ctx.lineTo(sx + offset + hz.h, hz.y);
          ctx.stroke();
        }
        ctx.restore();

        roundRect(hz.x, hz.y, hz.w, hz.h, 8);
        ctx.strokeStyle = `rgba(251, 113, 133, ${(0.55 + pulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Warning glyph & mini tag
        ctx.font = '800 11px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffe4e6";
        ctx.fillText("⚠ DANGER", cx, cy + 0.5);
        ctx.restore();
      }
    }
  }

  function render() {
    ctx.save();

    if (state.shakeTime > 0) {
      const mag = state.shakeStrength * (state.shakeTime / 0.34);
      ctx.translate(rand(-mag, mag), rand(-mag, mag));
    }

    drawBackground();

    const nearest = state.mode === "playing" ? findNearestInteractable(INTERACTION_RANGE) : null;
    state.nearbyStation = nearest ? nearest.item.id : null;
    state.nearbyDistance = nearest ? Math.round(nearest.dist) : null;

    for (const st of state.pods) {
      if (st.row !== "upper") continue;
      const isNear = nearest && nearest.item.id === st.id;
      drawPod(st, isNear);
    }

    drawLevel1Guidance();
    drawHazards();
    // Navigation challenge corridor props drawn with 2.5D Y-depth sorting around the doctor
    drawDeckObstacles("behind");
    drawDoctor();
    drawDeckObstacles("front");
    drawSupplyDeck(nearest);
    drawRepairBeams();
    drawActiveRepairFX();
    drawSparksAndShockwaves();
    drawInteractionPrompt(nearest);
    drawDebugColliders();
    drawParticlesAndFloats();
    drawTopHUD();
    drawDualEmergencyHUD();
    drawAlertBanner();

    // Subtle full-screen scanline texture for crisp sci-fi feel
    ctx.fillStyle = "rgba(255, 255, 255, 0.015)";
    for (let y = 0; y < HEIGHT; y += 4) {
      ctx.fillRect(0, y, WIDTH, 1);
    }

    if (state.damageFlash > 0) {
      const dmgVig = ctx.createRadialGradient(450, 270, 210, 450, 270, 520);
      dmgVig.addColorStop(0, "rgba(0, 0, 0, 0)");
      dmgVig.addColorStop(1, `rgba(225, 29, 72, ${(state.damageFlash * 0.42).toFixed(3)})`);
      ctx.fillStyle = dmgVig;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    if (state.flashAlpha > 0) {
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = state.flashAlpha;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.globalAlpha = 1;
    }

    drawOverlay();
    drawLevelTransition();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Main Animation Loop & Initialization
  // ---------------------------------------------------------------------------
  let lastTimestamp = 0;

  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, MAX_DT);
    lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function init() {
    if (!canvas || !ctx) {
      console.error("Starship Doctor: could not initialize 2D canvas context.");
      return;
    }
    buildStaticInterior();
    setupCanvasResolution();
    seedTitlePreview();
    syncButtons();
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", setupCanvasResolution);
  window.StarshipDoctor = {
    WIDTH,
    HEIGHT,
    getState: () => ({
      mode: state.mode,
      score: state.score,
      saved: state.saved,
      lives: state.lives,
      health: state.lives,
      maxHealth: state.maxLives,
      shift: state.shift,
      animState: state.doctor.animState,
      direction: state.doctor.direction,
      colliding: state.doctor.colliding,
      lastObstacle: state.doctor.lastObstacle,
      obstacleCount: getActiveSolidObstacles().length,
      environmentLevel: state.environmentLevel,
      environment: isAdvancedEnvironment() ? "advanced" : "standard",
      transitioning: Boolean(state.levelTransition),
      hazardCount: state.hazards.length,
    // Always expose current audio muted state
      hazardHits: state.hazardHits,
      audioMuted: AudioFX.muted,
      interactionRange: INTERACTION_RANGE,
      nearbyStation: state.nearbyStation,
      nearbyDistance: state.nearbyDistance,
      repairOrder: [...state.repairOrder],
      repairOrderIndex: state.repairOrderIndex,
      nextRequiredStation: getNextRequiredStation()?.id || null,
      primaryEmergency: getNextRequiredStation()?.id || null,
      secondaryEmergency: getSecondaryEmergencyStation()?.id || null,
      ordersCompleted: state.ordersCompleted,
      level: state.ordersCompleted + 1,
      wrongRepairs: state.wrongRepairs,
      missionDuration: MISSION_DURATION,
      pointsPerRepair: POINTS_PER_REPAIR,
      penaltySeconds: WRONG_REPAIR_PENALTY,
      penaltyTimeTotal: state.penaltyTimeTotal,
      missionTimer: Number(state.missionTimer.toFixed(1)),
      activeAlert: state.alertBanner ? state.alertBanner.type : null,
      activeRepair: state.activeRepair
        ? {
            stationId: state.activeRepair.stationId,
            progress: Number(state.activeRepair.progress.toFixed(2)),
          }
        : null,
    }),
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
