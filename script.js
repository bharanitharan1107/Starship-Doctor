(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // Constants & Configuration (Single-Screen 900x540 Environment)
  // ---------------------------------------------------------------------------
  const WIDTH = 900;
  const HEIGHT = 540;
  const STORAGE_KEY = "starship_doctor_highscore_v1";
  const MAX_DT = 0.05;

  const FLOOR_BOUNDS = {
    minX: 62,
    maxX: 838,
    minY: 332,
    maxY: 432,
  };

  const TREATMENTS = [
    {
      id: "gel",
      code: "MED-GEL",
      ailment: "SUIT BREACH",
      color: "#34d399",
      glow: "rgba(52, 211, 153, 0.45)",
      dark: "#0f4c3a",
      hotkey: "1",
      symbol: "cross",
      x: 225,
      y: 494,
      interactX: 225,
      interactY: 430,
    },
    {
      id: "cryo",
      code: "CRYO-SERUM",
      ailment: "PLASMA FEVER",
      color: "#38bdf8",
      glow: "rgba(56, 189, 248, 0.45)",
      dark: "#0e3e66",
      hotkey: "2",
      symbol: "snowflake",
      x: 450,
      y: 494,
      interactX: 450,
      interactY: 430,
    },
    {
      id: "nano",
      code: "NANO-CELL",
      ailment: "NEURAL SHOCK",
      color: "#fbbf24",
      glow: "rgba(251, 191, 36, 0.45)",
      dark: "#5c410a",
      hotkey: "3",
      symbol: "bolt",
      x: 675,
      y: 494,
      interactX: 675,
      interactY: 430,
    },
  ];

  const EJECT_PAD = {
    x: 822,
    y: 494,
    w: 92,
    h: 52,
    interactX: 816,
    interactY: 430,
  };

  const POD_POSITIONS = [
    { index: 0, label: "POD-01", x: 185, y: 266, w: 184, h: 128, interactY: 340 },
    { index: 1, label: "POD-02", x: 450, y: 266, w: 184, h: 128, interactY: 340 },
    { index: 2, label: "POD-03", x: 715, y: 266, w: 184, h: 128, interactY: 340 },
  ];

  const CREW_NAMES = [
    "LT. VEGA",
    "ENS. KORA",
    "CMD. ORIN",
    "ENG. SATO",
    "SPEC. LYRA",
    "PILOT DAX",
    "BIO. NALA",
    "TECH. RHO",
  ];

  const SKIN_TONES = ["#f2c6a0", "#d9a27b", "#9f6c4f", "#7ec8e3", "#b8e0d2", "#c8b6ff"];
  const SUIT_ACCENTS = ["#38bdf8", "#818cf8", "#2dd4bf", "#f472b6", "#fb923c"];

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const muteBtn = document.getElementById("muteBtn");
  const pauseBtn = document.getElementById("pauseBtn");

  // ---------------------------------------------------------------------------
  // Synthesized Web Audio (Zero External Assets)
  // ---------------------------------------------------------------------------
  const AudioFX = {
    ctx: null,
    muted: false,

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    },

    tone(freq, endFreq, duration, type = "sine", volume = 0.08, delay = 0) {
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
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
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    pickup() {
      this.tone(440, 660, 0.09, "triangle", 0.08);
      this.tone(660, 880, 0.08, "sine", 0.05, 0.05);
    },

    clear() {
      this.tone(360, 220, 0.08, "triangle", 0.05);
    },

    heal(combo) {
      const pitchBoost = Math.min(combo, 6) * 28;
      this.tone(523.25 + pitchBoost, 523.25 + pitchBoost, 0.14, "sine", 0.09, 0);
      this.tone(659.25 + pitchBoost, 659.25 + pitchBoost, 0.16, "triangle", 0.07, 0.06);
      this.tone(783.99 + pitchBoost, 1046.5 + pitchBoost, 0.22, "sine", 0.08, 0.12);
    },

    wrong() {
      this.tone(200, 140, 0.16, "sawtooth", 0.06, 0);
      this.tone(160, 110, 0.18, "sawtooth", 0.05, 0.1);
    },

    criticalFail() {
      this.tone(240, 95, 0.42, "sawtooth", 0.09, 0);
      this.tone(180, 75, 0.45, "square", 0.05, 0.08);
    },

    arrive() {
      this.tone(580, 740, 0.07, "sine", 0.045, 0);
      this.tone(740, 740, 0.09, "sine", 0.035, 0.08);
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
    buttons: {
      start: { x: 350, y: 342, w: 200, h: 46 },
      resume: { x: 350, y: 266, w: 200, h: 44 },
      restart: { x: 350, y: 324, w: 200, h: 44 },
      playAgain: { x: 342, y: 374, w: 216, h: 46 },
    },
    keys: new Set(),
    doctor: {
      x: 450,
      y: 386,
      vx: 0,
      vy: 0,
      speed: 315,
      facing: 1,
      walkPhase: 0,
      held: null,
      autoTarget: null, // { x, y, onArrive }
      interactFlash: 0,
    },
    pods: POD_POSITIONS.map((pos) => ({
      ...pos,
      patient: null,
      flash: 0,
      flashColor: "#34d399",
      cooldown: 0,
    })),
    particles: [],
    floats: [],
    pointer: { x: 0, y: 0, inside: false },
  };

  // Seed one calm decorative patient on the title screen so the bay feels alive
  function seedTitlePreview() {
    state.pods.forEach((pod) => {
      pod.patient = null;
      pod.flash = 0;
      pod.cooldown = 0;
    });
    state.pods[0].patient = {
      name: "ENS. KORA",
      treatmentId: "gel",
      hp: 0.86,
      maxTime: 18,
      drainRate: 0,
      skin: SKIN_TONES[1],
      accent: SUIT_ACCENTS[0],
      pulseOffset: 0,
      savedAnim: 0,
    };
    state.pods[2].patient = {
      name: "CMD. ORIN",
      treatmentId: "cryo",
      hp: 0.72,
      maxTime: 18,
      drainRate: 0,
      skin: SKIN_TONES[3],
      accent: SUIT_ACCENTS[2],
      pulseOffset: 1.8,
      savedAnim: 0,
    };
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
    muteBtn.textContent = AudioFX.muted ? "SFX: OFF" : "SFX: ON";
    muteBtn.setAttribute("aria-pressed", String(AudioFX.muted));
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
    state.spawnTimer = 0.65;
    state.shakeTime = 0;
    state.flashAlpha = 0.28;
    state.flashColor = "#38bdf8";
    state.particles.length = 0;
    state.floats.length = 0;
    state.keys.clear();

    state.doctor.x = 450;
    state.doctor.y = 386;
    state.doctor.vx = 0;
    state.doctor.vy = 0;
    state.doctor.held = null;
    state.doctor.autoTarget = null;
    state.doctor.interactFlash = 0;

    state.pods.forEach((pod) => {
      pod.patient = null;
      pod.flash = 0;
      pod.cooldown = 0;
    });

    // Spawn the first patient immediately so action begins right away.
    spawnPatient(1);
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
    AudioFX.muted = !AudioFX.muted;
    if (!AudioFX.muted) AudioFX.unlock();
    syncButtons();
  }

  function endGame() {
    state.mode = "gameover";
    state.keys.clear();
    state.doctor.autoTarget = null;
    if (state.score > state.highScore) {
      state.highScore = state.score;
      saveHighScore(state.highScore);
    }
    syncButtons();
  }

  // ---------------------------------------------------------------------------
  // Patient & Interaction Logic
  // ---------------------------------------------------------------------------
  function spawnPatient(forcedPodIndex = null) {
    const emptyPods = state.pods.filter((p) => !p.patient && p.cooldown <= 0);
    if (emptyPods.length === 0) return false;

    let pod = null;
    if (forcedPodIndex !== null) {
      pod = emptyPods.find((p) => p.index === forcedPodIndex) || emptyPods[0];
    } else {
      pod = pick(emptyPods);
    }

    const treatment = pick(TREATMENTS);
    const maxTime = clamp(16.5 - (state.shift - 1) * 0.9, 8.2, 16.5);

    pod.patient = {
      name: pick(CREW_NAMES),
      treatmentId: treatment.id,
      hp: 1,
      maxTime,
      drainRate: 1 / maxTime,
      skin: pick(SKIN_TONES),
      accent: pick(SUIT_ACCENTS),
      pulseOffset: rand(0, Math.PI * 2),
      arriveAnim: 1,
    };
    pod.flash = 0.35;
    pod.flashColor = treatment.color;
    spawnParticles(pod.x, pod.y - 8, treatment.color, 10, 80);
    AudioFX.arrive();
    return true;
  }

  function pickupTreatment(treatment) {
    state.doctor.held = treatment.id;
    state.doctor.interactFlash = 0.25;
    spawnParticles(treatment.x, treatment.y - 26, treatment.color, 12, 95);
    spawnFloat(state.doctor.x, state.doctor.y - 48, treatment.code, treatment.color, 13);
    AudioFX.pickup();
  }

  function clearHeldItem() {
    if (!state.doctor.held) return;
    state.doctor.held = null;
    state.doctor.interactFlash = 0.2;
    spawnParticles(EJECT_PAD.x, EJECT_PAD.y - 18, "#94a3b8", 8, 70);
    spawnFloat(state.doctor.x, state.doctor.y - 48, "CLEARED", "#cbd5e1", 12);
    AudioFX.clear();
  }

  function treatPod(pod) {
    if (!pod.patient) {
      spawnFloat(pod.x, pod.y - 46, "POD EMPTY", "#94a3b8", 12);
      return;
    }

    const needed = getTreatment(pod.patient.treatmentId);

    if (!state.doctor.held) {
      spawnFloat(pod.x, pod.y - 54, `NEED ${needed.code}`, needed.color, 13);
      pod.flash = 0.28;
      pod.flashColor = needed.color;
      AudioFX.wrong();
      return;
    }

    if (state.doctor.held === pod.patient.treatmentId) {
      // Successful stabilization!
      const speedBonus = Math.round(pod.patient.hp * 80);
      state.combo += 1;
      if (state.combo > state.bestCombo) state.bestCombo = state.combo;
      const comboBonus = (state.combo - 1) * 35;
      const earned = 100 + speedBonus + comboBonus;
      state.score += earned;
      state.saved += 1;
      state.shift = 1 + Math.floor(state.saved / 6);

      if (state.score > state.highScore) {
        state.highScore = state.score;
        saveHighScore(state.highScore);
      }

      spawnParticles(pod.x, pod.y, needed.color, 24, 155);
      spawnParticles(pod.x, pod.y, "#ffffff", 10, 95);
      spawnFloat(pod.x, pod.y - 52, `+${earned} SAVED`, "#34d399", 16);
      if (state.combo >= 2) {
        spawnFloat(pod.x, pod.y - 72, `COMBO x${state.combo}`, "#fbbf24", 13);
      }

      pod.patient = null;
      pod.cooldown = 0.75;
      pod.flash = 0.55;
      pod.flashColor = "#34d399";
      state.doctor.held = null;
      state.doctor.interactFlash = 0.35;
      state.flashAlpha = 0.12;
      state.flashColor = needed.color;
      AudioFX.heal(state.combo);
    } else {
      // Wrong treatment — brief penalty & buzzer
      pod.patient.hp = Math.max(0.08, pod.patient.hp - 0.14);
      state.combo = 0;
      pod.flash = 0.45;
      pod.flashColor = "#fb7185";
      triggerShake(5, 0.18);
      spawnParticles(pod.x, pod.y, "#fb7185", 14, 115);
      spawnFloat(pod.x, pod.y - 54, "WRONG SERUM!", "#fb7185", 14);
      AudioFX.wrong();
    }
  }

  function findNearestInteractable(maxDist = 82) {
    let best = null;
    let bestDist = maxDist;

    // Check pods
    for (const pod of state.pods) {
      const dx = state.doctor.x - pod.x;
      const dy = state.doctor.y - pod.interactY;
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "pod", item: pod, dist: d };
      }
    }

    // Check supply dispensers
    for (const tr of TREATMENTS) {
      const dx = state.doctor.x - tr.interactX;
      const dy = state.doctor.y - tr.interactY;
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = { type: "dispenser", item: tr, dist: d };
      }
    }

    // Check eject pad
    const edx = state.doctor.x - EJECT_PAD.interactX;
    const edy = state.doctor.y - EJECT_PAD.interactY;
    const ed = Math.hypot(edx, edy);
    if (ed < bestDist) {
      best = { type: "eject", item: EJECT_PAD, dist: ed };
    }

    return best;
  }

  function performContextInteract() {
    if (state.mode !== "playing") return;
    const target = findNearestInteractable(96);
    if (!target) return;

    if (target.type === "dispenser") {
      pickupTreatment(target.item);
    } else if (target.type === "pod") {
      treatPod(target.item);
    } else if (target.type === "eject") {
      clearHeldItem();
    }
  }

  // ---------------------------------------------------------------------------
  // Input Handling (Keyboard + Pointer)
  // ---------------------------------------------------------------------------
  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)
    ) {
      e.preventDefault();
    }

    AudioFX.unlock();

    if (code === "KeyM") {
      toggleMute();
      return;
    }

    if (code === "KeyP" || code === "Escape") {
      togglePause();
      return;
    }

    if (state.mode === "title" && (code === "Enter" || code === "Space")) {
      startNewGame();
      return;
    }

    if (state.mode === "gameover" && (code === "Enter" || code === "Space")) {
      startNewGame();
      return;
    }

    if (state.mode !== "playing") return;

    if (code === "Space" || code === "KeyE") {
      performContextInteract();
      return;
    }

    // Quick-dispense hotkeys 1, 2, 3 let keyboard players stay snappy too
    if (code === "Digit1" || code === "Numpad1") {
      pickupTreatment(TREATMENTS[0]);
      return;
    }
    if (code === "Digit2" || code === "Numpad2") {
      pickupTreatment(TREATMENTS[1]);
      return;
    }
    if (code === "Digit3" || code === "Numpad3") {
      pickupTreatment(TREATMENTS[2]);
      return;
    }
    if (code === "KeyX" || code === "KeyQ") {
      clearHeldItem();
      return;
    }

    state.keys.add(code);
    state.doctor.autoTarget = null;
  });

  window.addEventListener("keyup", (e) => {
    state.keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    state.keys.clear();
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
      }
      return;
    }

    if (state.mode === "paused") {
      if (pointInRect(pt.x, pt.y, state.buttons.resume)) {
        togglePause();
      } else if (pointInRect(pt.x, pt.y, state.buttons.restart)) {
        startNewGame();
      }
      return;
    }

    if (state.mode === "gameover") {
      if (pointInRect(pt.x, pt.y, state.buttons.playAgain)) {
        startNewGame();
      }
      return;
    }

    // Playing: check clicks on pods, dispensers, eject pad, or open floor
    for (const pod of state.pods) {
      const rect = {
        x: pod.x - pod.w / 2,
        y: pod.y - pod.h / 2 - 20,
        w: pod.w,
        h: pod.h + 44,
      };
      if (pointInRect(pt.x, pt.y, rect)) {
        state.doctor.autoTarget = {
          x: pod.x,
          y: pod.interactY,
          onArrive: () => treatPod(pod),
        };
        return;
      }
    }

    for (const tr of TREATMENTS) {
      const rect = { x: tr.x - 86, y: 454, w: 172, h: 78 };
      if (pointInRect(pt.x, pt.y, rect)) {
        state.doctor.autoTarget = {
          x: tr.interactX,
          y: tr.interactY,
          onArrive: () => pickupTreatment(tr),
        };
        return;
      }
    }

    const ejectRect = {
      x: EJECT_PAD.x - EJECT_PAD.w / 2,
      y: EJECT_PAD.y - EJECT_PAD.h / 2 - 6,
      w: EJECT_PAD.w,
      h: EJECT_PAD.h + 12,
    };
    if (pointInRect(pt.x, pt.y, ejectRect)) {
      state.doctor.autoTarget = {
        x: EJECT_PAD.interactX,
        y: EJECT_PAD.interactY,
        onArrive: () => clearHeldItem(),
      };
      return;
    }

    // Walk to clicked floor position
    state.doctor.autoTarget = {
      x: clamp(pt.x, FLOOR_BOUNDS.minX, FLOOR_BOUNDS.maxX),
      y: clamp(pt.y, FLOOR_BOUNDS.minY, FLOOR_BOUNDS.maxY),
      onArrive: null,
    };
  });

  function computeHoverTarget(px, py) {
    if (state.mode === "title") {
      return pointInRect(px, py, state.buttons.start) ? "btn-start" : null;
    }
    if (state.mode === "paused") {
      if (pointInRect(px, py, state.buttons.resume)) return "btn-resume";
      if (pointInRect(px, py, state.buttons.restart)) return "btn-restart";
      return null;
    }
    if (state.mode === "gameover") {
      return pointInRect(px, py, state.buttons.playAgain) ? "btn-again" : null;
    }
    for (const pod of state.pods) {
      if (
        pointInRect(px, py, {
          x: pod.x - pod.w / 2,
          y: pod.y - pod.h / 2 - 20,
          w: pod.w,
          h: pod.h + 44,
        })
      ) {
        return `pod-${pod.index}`;
      }
    }
    for (const tr of TREATMENTS) {
      if (pointInRect(px, py, { x: tr.x - 86, y: 454, w: 172, h: 78 })) {
        return `tr-${tr.id}`;
      }
    }
    if (
      pointInRect(px, py, {
        x: EJECT_PAD.x - EJECT_PAD.w / 2,
        y: EJECT_PAD.y - EJECT_PAD.h / 2 - 6,
        w: EJECT_PAD.w,
        h: EJECT_PAD.h + 12,
      })
    ) {
      return "eject";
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

    // Screen shake & flash decay
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
      if (state.shakeTime === 0) state.shakeStrength = 0;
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

    if (state.mode !== "playing") {
      // Gentle idle animation on title screen
      state.doctor.walkPhase += dt * 1.4;
      for (const pod of state.pods) {
        if (pod.flash > 0) pod.flash = Math.max(0, pod.flash - dt);
      }
      return;
    }

    // Doctor movement (WASD / Arrow keys OR click-to-move autoTarget)
    const doc = state.doctor;
    if (doc.interactFlash > 0) doc.interactFlash = Math.max(0, doc.interactFlash - dt);

    let mx = 0;
    let my = 0;
    if (state.keys.has("KeyA") || state.keys.has("ArrowLeft")) mx -= 1;
    if (state.keys.has("KeyD") || state.keys.has("ArrowRight")) mx += 1;
    if (state.keys.has("KeyW") || state.keys.has("ArrowUp")) my -= 1;
    if (state.keys.has("KeyS") || state.keys.has("ArrowDown")) my += 1;

    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      doc.vx = (mx / len) * doc.speed;
      doc.vy = (my / len) * doc.speed;
      if (mx !== 0) doc.facing = mx > 0 ? 1 : -1;
      doc.walkPhase += dt * 11;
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
        const move = Math.min(dist, doc.speed * 1.15 * dt);
        doc.vx = (dx / dist) * (move / dt);
        doc.vy = (dy / dist) * (move / dt);
        if (Math.abs(dx) > 2) doc.facing = dx > 0 ? 1 : -1;
        doc.walkPhase += dt * 11;
      }
    } else {
      doc.vx *= Math.pow(0.001, dt);
      doc.vy *= Math.pow(0.001, dt);
      doc.walkPhase += dt * 2.2;
    }

    doc.x = clamp(doc.x + doc.vx * dt, FLOOR_BOUNDS.minX, FLOOR_BOUNDS.maxX);
    doc.y = clamp(doc.y + doc.vy * dt, FLOOR_BOUNDS.minY, FLOOR_BOUNDS.maxY);

    // Patient spawning cadence scales smoothly with shift level
    const activeCount = state.pods.reduce((acc, p) => acc + (p.patient ? 1 : 0), 0);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const spawned = spawnPatient();
      const baseInterval = clamp(4.8 - (state.shift - 1) * 0.45, 1.9, 4.8);
      state.spawnTimer = spawned
        ? activeCount === 0
          ? baseInterval * 0.65
          : baseInterval
        : 0.7;
    } else if (activeCount === 0 && state.spawnTimer > 1.1) {
      state.spawnTimer = 1.0;
    }

    // Update each patient pod
    for (const pod of state.pods) {
      if (pod.flash > 0) pod.flash = Math.max(0, pod.flash - dt);
      if (pod.cooldown > 0) pod.cooldown = Math.max(0, pod.cooldown - dt);

      const pt = pod.patient;
      if (!pt) continue;

      if (pt.arriveAnim > 0) pt.arriveAnim = Math.max(0, pt.arriveAnim - dt * 3);
      pt.hp -= pt.drainRate * dt;

      if (pt.hp <= 0) {
        // Patient flatlined
        state.lives -= 1;
        state.combo = 0;
        pod.patient = null;
        pod.cooldown = 1.1;
        pod.flash = 0.75;
        pod.flashColor = "#fb7185";
        triggerShake(10, 0.34);
        state.flashAlpha = 0.25;
        state.flashColor = "#fb7185";
        spawnParticles(pod.x, pod.y, "#fb7185", 28, 175);
        spawnFloat(pod.x, pod.y - 48, "CRITICAL LOSS!", "#fb7185", 17);
        AudioFX.criticalFail();

        if (state.lives <= 0) {
          endGame();
          return;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering — Futuristic Spaceship Med-Bay (900x540)
  // ---------------------------------------------------------------------------
  function drawBackground() {
    // Deep hull interior base
    const wallGrad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    wallGrad.addColorStop(0, "#071122");
    wallGrad.addColorStop(0.32, "#0d1f3a");
    wallGrad.addColorStop(0.58, "#0f243f");
    wallGrad.addColorStop(0.62, "#09172b");
    wallGrad.addColorStop(1, "#050d1a");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Panoramic deep-space observation window
    const winX = 28;
    const winY = 48;
    const winW = WIDTH - 56;
    const winH = 104;

    ctx.save();
    roundRect(winX, winY, winW, winH, 10);
    ctx.clip();

    const spaceGrad = ctx.createLinearGradient(0, winY, WIDTH, winY + winH);
    spaceGrad.addColorStop(0, "#020611");
    spaceGrad.addColorStop(0.42, "#08142c");
    spaceGrad.addColorStop(0.75, "#0d1f42");
    spaceGrad.addColorStop(1, "#040916");
    ctx.fillStyle = spaceGrad;
    ctx.fillRect(winX, winY, winW, winH);

    // Nebula glow clouds
    const neb1 = ctx.createRadialGradient(230, 88, 12, 230, 88, 190);
    neb1.addColorStop(0, "rgba(56, 189, 248, 0.24)");
    neb1.addColorStop(0.5, "rgba(45, 212, 191, 0.08)");
    neb1.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = neb1;
    ctx.fillRect(winX, winY, winW, winH);

    const neb2 = ctx.createRadialGradient(690, 96, 10, 690, 96, 200);
    neb2.addColorStop(0, "rgba(129, 140, 248, 0.22)");
    neb2.addColorStop(0.55, "rgba(244, 114, 182, 0.07)");
    neb2.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = neb2;
    ctx.fillRect(winX, winY, winW, winH);

    // Distant ringed gas planet
    const px = 716;
    const py = 104;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.22);
    ctx.strokeStyle = "rgba(125, 211, 252, 0.34)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 11, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    const pGrad = ctx.createRadialGradient(-10, -12, 4, 0, 0, 32);
    pGrad.addColorStop(0, "#7dd3fc");
    pGrad.addColorStop(0.55, "#1e4d82");
    pGrad.addColorStop(1, "#09182f");
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 11, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    // Stars
    for (const s of stars) {
      const tw = 0.65 + 0.35 * Math.sin(state.time * 2.1 + s.twinkleOffset);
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

    // Window mullions / structural ribs
    ctx.fillStyle = "#0e223d";
    ctx.fillRect(298, winY, 12, winH);
    ctx.fillRect(590, winY, 12, winH);

    // Subtle glass glare stripe
    const glare = ctx.createLinearGradient(winX, winY, winX + 180, winY + winH);
    glare.addColorStop(0, "rgba(255, 255, 255, 0.08)");
    glare.addColorStop(0.5, "rgba(255, 255, 255, 0.02)");
    glare.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glare;
    ctx.fillRect(winX, winY, winW, winH);

    ctx.restore();

    // Window metallic border
    roundRect(winX, winY, winW, winH, 10);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.38)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Mid-bulkhead telemetry strip above the pods
    const stripY = 158;
    const stripGrad = ctx.createLinearGradient(0, stripY, 0, 326);
    stripGrad.addColorStop(0, "#10233d");
    stripGrad.addColorStop(0.25, "#0d1d34");
    stripGrad.addColorStop(1, "#091527");
    ctx.fillStyle = stripGrad;
    ctx.fillRect(0, stripY, WIDTH, 170);

    // Accent light rail
    ctx.fillStyle = "rgba(56, 189, 248, 0.55)";
    ctx.fillRect(28, 160, WIDTH - 56, 2);

    // Wall ECG monitors flanking & between pods
    drawWallMonitor(32, 168, 52, 22, "#2dd4bf", 0);
    drawWallMonitor(292, 168, 52, 22, "#38bdf8", 1.3);
    drawWallMonitor(556, 168, 52, 22, "#fbbf24", 2.7);
    drawWallMonitor(816, 168, 52, 22, "#34d399", 4.1);

    // Navigable deck floor (perspective sci-fi plating)
    const floorTop = 324;
    const floorGrad = ctx.createLinearGradient(0, floorTop, 0, 456);
    floorGrad.addColorStop(0, "#0b1a2e");
    floorGrad.addColorStop(0.5, "#112642");
    floorGrad.addColorStop(1, "#0b182a");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorTop, WIDTH, 134);

    // Subtle glowing floor seam lines
    ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
    ctx.lineWidth = 1;
    for (let y = floorTop + 22; y < 454; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
    for (let i = -2; i <= 12; i++) {
      const topX = i * 90;
      const botX = 450 + (topX - 450) * 1.24;
      ctx.beginPath();
      ctx.moveTo(topX, floorTop);
      ctx.lineTo(botX, 456);
      ctx.stroke();
    }

    // Guiding bay trim
    ctx.fillStyle = "rgba(45, 212, 191, 0.35)";
    ctx.fillRect(0, floorTop, WIDTH, 2);
    ctx.fillStyle = "rgba(56, 189, 248, 0.42)";
    ctx.fillRect(0, 452, WIDTH, 2);

    // Subtle floor bay labels
    ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(126, 163, 196, 0.38)";
    ctx.fillText("CORRIDOR A // TRIAGE ZONE", 450, 402);
  }

  function drawWallMonitor(x, y, w, h, color, offset) {
    roundRect(x, y, w, h, 4);
    ctx.fillStyle = "#040c18";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + 4, y + h / 2);
    for (let i = 4; i <= w - 4; i += 3) {
      const t = (i / w) * Math.PI * 2 + state.time * 4 + offset;
      const beat = Math.sin(t) * (Math.abs(Math.sin(t * 2)) > 0.85 ? 7 : 2);
      ctx.lineTo(x + i, y + h / 2 - beat);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.85;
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
    }
    ctx.restore();
  }

  function drawPod(pod, isNearest) {
    const x = pod.x - pod.w / 2;
    const y = pod.y - pod.h / 2;
    const pt = pod.patient;
    const tr = pt ? getTreatment(pt.treatmentId) : null;
    const critical = pt && pt.hp < 0.3;
    const pulse = 0.5 + 0.5 * Math.sin(state.time * (critical ? 14 : 4.5));
    const hovered = state.hoverTarget === `pod-${pod.index}`;

    // Floor interact ring
    ctx.save();
    const ringColor = critical
      ? `rgba(251, 113, 133, ${(0.35 + pulse * 0.45).toFixed(3)})`
      : tr
        ? tr.glow
        : "rgba(56, 189, 248, 0.2)";
    ctx.strokeStyle = isNearest || hovered ? "#e0f2fe" : ringColor;
    ctx.lineWidth = isNearest || hovered ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.ellipse(pod.x, pod.interactY + 2, 46, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Base shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(pod.x, y + pod.h + 4, pod.w * 0.48, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pod outer metallic housing
    roundRect(x, y, pod.w, pod.h, 16);
    const bodyGrad = ctx.createLinearGradient(x, y, x, y + pod.h);
    bodyGrad.addColorStop(0, "#1c3556");
    bodyGrad.addColorStop(0.6, "#10233d");
    bodyGrad.addColorStop(1, "#0a172a");
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    const borderColor = pod.flash > 0
      ? pod.flashColor
      : critical
        ? "#fb7185"
        : isNearest || hovered
          ? "#7dd3fc"
          : tr
            ? tr.color
            : "rgba(56, 189, 248, 0.34)";
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = isNearest || hovered || pod.flash > 0 ? 3 : 2;
    ctx.stroke();

    // Inner glass chamber
    roundRect(x + 12, y + 14, pod.w - 24, pod.h - 44, 12);
    const chamberGrad = ctx.createLinearGradient(x, y + 14, x, y + pod.h - 30);
    if (pt) {
      chamberGrad.addColorStop(0, "rgba(15, 42, 70, 0.96)");
      chamberGrad.addColorStop(1, critical ? "rgba(84, 16, 36, 0.92)" : "rgba(6, 20, 38, 0.96)");
    } else {
      chamberGrad.addColorStop(0, "rgba(8, 22, 40, 0.95)");
      chamberGrad.addColorStop(1, "rgba(4, 12, 24, 0.95)");
    }
    ctx.fillStyle = chamberGrad;
    ctx.fill();
    ctx.strokeStyle = pt ? (critical ? "rgba(251, 113, 133, 0.7)" : tr.glow) : "rgba(56, 189, 248, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Pod label badge on top housing
    ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#8cb4d9";
    ctx.fillText(pod.label, pod.x, y + 10);

    if (pt) {
      // Draw patient lying/resting inside cryo-glass pod
      const bob = Math.sin(state.time * 2.6 + pt.pulseOffset) * 1.4;

      // Bed cushion
      roundRect(pod.x - 62, y + 60, 124, 16, 6);
      ctx.fillStyle = "#122c4a";
      ctx.fill();

      // Crew torso / space suit
      roundRect(pod.x - 20, y + 40 + bob, 82, 28, 12);
      ctx.fillStyle = "#dceeff";
      ctx.fill();
      ctx.fillStyle = pt.accent;
      ctx.fillRect(pod.x - 2, y + 40 + bob, 14, 28);
      ctx.fillStyle = "rgba(15, 23, 42, 0.25)";
      ctx.fillRect(pod.x + 26, y + 40 + bob, 8, 28);

      // Crew head & helmet collar
      ctx.beginPath();
      ctx.arc(pod.x - 36, y + 52 + bob, 16, 0, Math.PI * 2);
      ctx.fillStyle = pt.skin;
      ctx.fill();
      ctx.strokeStyle = "rgba(226, 241, 255, 0.65)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Eyes (worried when critical)
      ctx.fillStyle = "#0b172a";
      if (critical) {
        ctx.fillRect(pod.x - 42, y + 48 + bob, 4, 2);
        ctx.fillRect(pod.x - 34, y + 48 + bob, 4, 2);
      } else {
        ctx.beginPath();
        ctx.arc(pod.x - 40, y + 50 + bob, 1.8, 0, Math.PI * 2);
        ctx.arc(pod.x - 32, y + 50 + bob, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glass reflection sheen
      ctx.save();
      roundRect(x + 12, y + 14, pod.w - 24, pod.h - 44, 12);
      ctx.clip();
      ctx.fillStyle = "rgba(186, 230, 253, 0.08)";
      ctx.beginPath();
      ctx.moveTo(x + 24, y + 14);
      ctx.lineTo(x + 62, y + 14);
      ctx.lineTo(x + 34, y + 98);
      ctx.lineTo(x + 4, y + 98);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Patient name & stability meter in pod footer
      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "left";
      ctx.fillStyle = "#e2f1ff";
      ctx.fillText(pt.name, x + 16, y + pod.h - 14);

      const barX = x + 84;
      const barY = y + pod.h - 22;
      const barW = pod.w - 100;
      const barH = 10;
      roundRect(barX, barY, barW, barH, 5);
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      ctx.fill();

      const hpColor = pt.hp > 0.55 ? "#34d399" : pt.hp > 0.3 ? "#fbbf24" : "#fb7185";
      roundRect(barX + 1, barY + 1, Math.max(0, (barW - 2) * pt.hp), barH - 2, 4);
      ctx.fillStyle = hpColor;
      ctx.fill();

      // Floating holographic ailment badge above the pod
      const badgeY = y - 24 + Math.sin(state.time * 4 + pod.index) * 2.5;
      const badgeW = 136;
      const badgeH = 30;
      roundRect(pod.x - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, 15);
      ctx.fillStyle = "rgba(7, 17, 34, 0.94)";
      ctx.fill();
      ctx.strokeStyle = critical ? "#fb7185" : tr.color;
      ctx.lineWidth = critical ? 2.5 : 2;
      ctx.stroke();

      // Icon chip
      ctx.beginPath();
      ctx.arc(pod.x - badgeW / 2 + 17, badgeY, 10, 0, Math.PI * 2);
      ctx.fillStyle = tr.dark;
      ctx.fill();
      drawTreatmentSymbol(tr.symbol, pod.x - badgeW / 2 + 17, badgeY, 11, tr.color);

      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "left";
      ctx.fillStyle = critical ? "#fda4af" : tr.color;
      ctx.fillText(tr.code, pod.x - badgeW / 2 + 33, badgeY + 3.5);
    } else {
      // Empty standby pod readout
      ctx.font = '600 11px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(125, 211, 252, 0.35)";
      ctx.fillText("STANDBY", pod.x, y + 58);

      // Subtle flat pulse line
      ctx.strokeStyle = "rgba(45, 212, 191, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 36, y + 72);
      ctx.lineTo(x + pod.w - 36, y + 72);
      ctx.stroke();

      ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "rgba(126, 163, 196, 0.45)";
      ctx.fillText("READY FOR CREW", pod.x, y + pod.h - 14);
    }

    // Brief flash overlay on interact/damage
    if (pod.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.32, pod.flash * 0.65);
      roundRect(x, y, pod.w, pod.h, 16);
      ctx.fillStyle = pod.flashColor;
      ctx.fill();
      ctx.restore();
    }
  }

  function drawDoctor() {
    const doc = state.doctor;
    const moving = Math.hypot(doc.vx, doc.vy) > 15;
    const bob = moving ? Math.abs(Math.sin(doc.walkPhase)) * -4.5 : Math.sin(doc.walkPhase) * -1.4;
    const held = getTreatment(doc.held);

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

    // Soft hover shadow under doctor
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(doc.x, doc.y + 4, 22, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle cyan thruster/hover ring under boots
    ctx.strokeStyle = held ? held.glow : "rgba(56, 189, 248, 0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(doc.x, doc.y + 4, 18, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(doc.x, doc.y + bob);

    // Med-pack behind shoulders
    roundRect(-16 * doc.facing - 6, -34, 12, 22, 4);
    ctx.fillStyle = "#1e3a5f";
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Legs / boots
    const stride = moving ? Math.sin(doc.walkPhase) * 5 : 0;
    roundRect(-10 + stride, -12, 8, 14, 4);
    ctx.fillStyle = "#1b3352";
    ctx.fill();
    roundRect(2 - stride, -12, 8, 14, 4);
    ctx.fill();

    // White futuristic medical coat / suit torso
    roundRect(-15, -36, 30, 28, 10);
    const suitGrad = ctx.createLinearGradient(-15, -36, 15, -8);
    suitGrad.addColorStop(0, "#f0f9ff");
    suitGrad.addColorStop(1, "#bdd7ef");
    ctx.fillStyle = suitGrad;
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Teal medical stripe & tiny cross emblem on coat
    ctx.fillStyle = "#0d9488";
    ctx.fillRect(-3, -34, 6, 24);
    drawTreatmentSymbol("cross", 8 * doc.facing, -24, 8, "#0d9488");

    // Helmet head
    ctx.beginPath();
    ctx.arc(0, -47, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#e8f5ff";
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Glowing holographic visor
    roundRect(doc.facing > 0 ? -4 : -10, -52, 14, 9, 4);
    const visorGrad = ctx.createLinearGradient(0, -52, 0, -43);
    visorGrad.addColorStop(0, "#7dd3fc");
    visorGrad.addColorStop(1, "#0284c7");
    ctx.fillStyle = visorGrad;
    ctx.fill();

    // Headlight gleam on visor
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.fillRect(doc.facing > 0 ? 4 : -8, -50, 4, 2);

    // Held medical canister glowing in doctor's hands
    if (held) {
      const cx = 19 * doc.facing;
      const cy = -22;
      ctx.save();
      ctx.shadowColor = held.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      ctx.fillStyle = held.dark;
      ctx.fill();
      ctx.strokeStyle = held.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      drawTreatmentSymbol(held.symbol, cx, cy, 11, held.color);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawSupplyDeck(nearest) {
    // Lower console base
    const deckGrad = ctx.createLinearGradient(0, 454, 0, HEIGHT);
    deckGrad.addColorStop(0, "#10233d");
    deckGrad.addColorStop(1, "#060e1d");
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, 454, WIDTH, HEIGHT - 454);

    // Left deck badge
    ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(125, 211, 252, 0.65)";
    ctx.fillText("SUPPLY DECK", 22, 488);
    ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "rgba(126, 163, 196, 0.65)";
    ctx.fillText("PRESS 1 / 2 / 3", 22, 504);
    ctx.fillText("OR CLICK STATION", 22, 517);

    // 3 futuristic supply dispensers
    for (const tr of TREATMENTS) {
      const w = 172;
      const h = 64;
      const x = tr.x - w / 2;
      const y = tr.y - h / 2;
      const isHeld = state.doctor.held === tr.id;
      const isNear = nearest && nearest.type === "dispenser" && nearest.item.id === tr.id;
      const isHover = state.hoverTarget === `tr-${tr.id}`;

      roundRect(x, y, w, h, 10);
      ctx.fillStyle = isHeld ? tr.dark : "#0b1a30";
      ctx.fill();
      ctx.strokeStyle = isHeld || isNear || isHover ? tr.color : "rgba(56, 189, 248, 0.3)";
      ctx.lineWidth = isHeld || isNear || isHover ? 2.6 : 1.5;
      ctx.stroke();

      // Glow strip on top
      roundRect(x + 12, y - 3, w - 24, 6, 3);
      ctx.fillStyle = isHeld || isHover ? tr.color : tr.glow;
      ctx.fill();

      // Icon orb
      ctx.beginPath();
      ctx.arc(x + 32, tr.y, 17, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4, 10, 22, 0.85)";
      ctx.fill();
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      drawTreatmentSymbol(tr.symbol, x + 32, tr.y, 16, tr.color);

      // Text labels
      ctx.textAlign = "left";
      ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText(tr.code, x + 58, tr.y - 3);

      ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = tr.color;
      ctx.fillText(tr.ailment, x + 58, tr.y + 13);

      // Hotkey pill
      roundRect(x + w - 26, y + 7, 19, 17, 4);
      ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
      ctx.fill();
      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#e2f1ff";
      ctx.fillText(tr.hotkey, x + w - 16.5, y + 19);
    }

    // Eject / Clear pad
    const ex = EJECT_PAD.x - EJECT_PAD.w / 2;
    const ey = EJECT_PAD.y - EJECT_PAD.h / 2;
    const eNear = nearest && nearest.type === "eject";
    const eHover = state.hoverTarget === "eject";

    roundRect(ex, ey, EJECT_PAD.w, EJECT_PAD.h, 8);
    ctx.fillStyle = state.doctor.held ? "rgba(51, 65, 85, 0.55)" : "rgba(11, 26, 48, 0.7)";
    ctx.fill();
    ctx.strokeStyle = eNear || eHover ? "#e2e8f0" : "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = eNear || eHover ? 2 : 1.4;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = '700 11px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = state.doctor.held ? "#f8fafc" : "#64748b";
    ctx.fillText("CLEAR", EJECT_PAD.x, EJECT_PAD.y - 2);
    ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("[X]", EJECT_PAD.x, EJECT_PAD.y + 13);
  }

  function drawTopHUD() {
    ctx.fillStyle = "rgba(4, 10, 22, 0.84)";
    ctx.fillRect(0, 0, WIDTH, 44);
    ctx.fillStyle = "rgba(56, 189, 248, 0.34)";
    ctx.fillRect(0, 43, WIDTH, 1.5);

    ctx.textBaseline = "middle";

    // Score
    ctx.textAlign = "left";
    ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("SCORE", 22, 14);
    ctx.font = '700 16px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#f0f9ff";
    ctx.fillText(String(state.score).padStart(5, "0"), 22, 30);

    // Saved
    ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("SAVED", 122, 14);
    ctx.font = '700 16px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#34d399";
    ctx.fillText(String(state.saved), 122, 30);

    // Shift level
    ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("SHIFT", 206, 14);
    ctx.font = '700 16px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#38bdf8";
    ctx.fillText(`0${state.shift}`.slice(-2), 206, 30);

    // Center live title / combo pill
    ctx.textAlign = "center";
    if (state.combo >= 2 && state.mode === "playing") {
      roundRect(382, 8, 136, 28, 14);
      ctx.fillStyle = "rgba(251, 191, 36, 0.16)";
      ctx.fill();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = '700 12px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#fde68a";
      ctx.fillText(`COMBO x${state.combo}`, 450, 22);
    } else {
      ctx.font = '700 11px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
      ctx.fillText("USV AURORA // MED-BAY 04", 450, 22);
    }

    // Held item mini readout
    const held = getTreatment(state.doctor.held);
    ctx.textAlign = "left";
    ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("EQUIPPED", 580, 14);
    ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = held ? held.color : "#475569";
    ctx.fillText(held ? held.code : "EMPTY", 580, 30);

    // Crew Integrity / Lives (3 glowing hearts/shields)
    ctx.textAlign = "right";
    ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = "#7ea3c4";
    ctx.fillText("MED INTEGRITY", 878, 14);

    for (let i = 0; i < state.maxLives; i++) {
      const lx = 868 - i * 24;
      const ly = 30;
      const alive = i < state.lives;
      ctx.beginPath();
      ctx.arc(lx, ly, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = alive ? "rgba(52, 211, 153, 0.2)" : "rgba(251, 113, 133, 0.12)";
      ctx.fill();
      ctx.strokeStyle = alive ? "#34d399" : "rgba(251, 113, 133, 0.45)";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      if (alive) {
        drawTreatmentSymbol("cross", lx, ly, 7, "#34d399");
      }
    }

    ctx.textBaseline = "alphabetic";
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

    const cardW = 470;
    const cardH = state.mode === "gameover" ? 314 : 284;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = (HEIGHT - cardH) / 2 + 12;

    ctx.save();
    roundRect(cardX, cardY, cardW, cardH, 18);
    const bg = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    bg.addColorStop(0, "rgba(10, 24, 48, 0.96)");
    bg.addColorStop(1, "rgba(5, 13, 28, 0.97)");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top accent bar
    roundRect(cardX + 32, cardY + 14, cardW - 64, 3, 2);
    ctx.fillStyle = state.mode === "gameover" ? "#fb7185" : "#2dd4bf";
    ctx.fill();
    ctx.restore();

    ctx.textAlign = "center";

    if (state.mode === "title") {
      // Emblem cross icon
      ctx.beginPath();
      ctx.arc(450, cardY + 62, 24, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(45, 212, 191, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "#2dd4bf";
      ctx.lineWidth = 2;
      ctx.stroke();
      drawTreatmentSymbol("cross", 450, cardY + 62, 22, "#2dd4bf");

      ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("STARSHIP DOCTOR", 450, cardY + 124);

      ctx.font = '600 12px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText("USV AURORA  •  EMERGENCY MED-BAY 04", 450, cardY + 148);

      ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#b4cfe8";
      ctx.fillText("Grab the matching serum and stabilize crew pods before flatline.", 450, cardY + 184);

      drawHoloButton(state.buttons.start, "START SHIFT", state.hoverTarget === "btn-start", "#2dd4bf");

      ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "rgba(126, 163, 196, 0.85)";
      ctx.fillText(`HIGH SCORE: ${state.highScore}`, 450, cardY + 266);
    } else if (state.mode === "paused") {
      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("SHIFT PAUSED", 450, cardY + 78);

      ctx.font = '600 12px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText(`SCORE ${state.score}  •  SAVED ${state.saved}  •  SHIFT ${state.shift}`, 450, cardY + 108);

      drawHoloButton(state.buttons.resume, "RESUME", state.hoverTarget === "btn-resume", "#2dd4bf");
      drawHoloButton(state.buttons.restart, "RESTART SHIFT", state.hoverTarget === "btn-restart", "#38bdf8");
    } else if (state.mode === "gameover") {
      ctx.font = '600 11px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "#fb7185";
      ctx.fillText("MED-BAY INTEGRITY LOST", 450, cardY + 52);

      ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText("SHIFT ENDED", 450, cardY + 90);

      // Summary stats grid
      const stats = [
        { label: "FINAL SCORE", value: String(state.score), color: "#f0f9ff" },
        { label: "CREW SAVED", value: String(state.saved), color: "#34d399" },
        { label: "BEST COMBO", value: `x${Math.max(1, state.bestCombo)}`, color: "#fbbf24" },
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
        ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = '600 9px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = "#7ea3c4";
        ctx.fillText(st.label, sx + 77, sy + 15);
        ctx.font = '700 16px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = st.color;
        ctx.fillText(st.value, sx + 77, sy + 34);
      });

      drawHoloButton(state.buttons.playAgain, "PLAY AGAIN", state.hoverTarget === "btn-again", "#2dd4bf");
    }
  }

  function render() {
    ctx.save();

    if (state.shakeTime > 0) {
      const mag = state.shakeStrength * (state.shakeTime / 0.34);
      ctx.translate(rand(-mag, mag), rand(-mag, mag));
    }

    drawBackground();

    const nearest = state.mode === "playing" ? findNearestInteractable(96) : null;

    for (const pod of state.pods) {
      const isNear = nearest && nearest.type === "pod" && nearest.item.index === pod.index;
      drawPod(pod, isNear);
    }

    drawDoctor();
    drawSupplyDeck(nearest);
    drawParticlesAndFloats();
    drawTopHUD();

    // Subtle full-screen scanline texture for crisp sci-fi feel
    ctx.fillStyle = "rgba(255, 255, 255, 0.015)";
    for (let y = 0; y < HEIGHT; y += 4) {
      ctx.fillRect(0, y, WIDTH, 1);
    }

    if (state.flashAlpha > 0) {
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = state.flashAlpha;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.globalAlpha = 1;
    }

    drawOverlay();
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
      shift: state.shift,
    }),
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
