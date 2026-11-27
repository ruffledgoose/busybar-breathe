import { device } from "@shared/device";
import { loadValues, saveValues } from "@shared/settings";
import type { DisplayDrawParams } from "@busy-app/busy-lib";
import manifest from "./appmeta/manifest.json";
import {
  DONE_SOUND,
  DURATION_PRESETS,
  PATTERNS,
  PHASE_COLOR,
  PHASE_HEX,
  PHASE_LABEL,
  PHASE_LED,
  STYLES,
  type BreathPattern,
  type PhaseStep,
} from "./patterns";
import { breathVisual, phaseLevel, VISUAL_W } from "./visuals";

const APP = manifest.id;

type Element = NonNullable<DisplayDrawParams["elements"]>[number];
type Screen = "home" | "run" | "done";

/** Target frame interval while breathing (coalesced via inFlight so it never queues). */
const RUN_FRAME_MS = 50;
/** How long the style toast stays visible after turning the encoder mid-session. */
const STYLE_TOAST_MS = 1300;
/** Debounce before persisting settings changes to flash. */
const SAVE_DEBOUNCE_MS = 1500;

const WHITE = "#FFFFFFFF";
const MUTED = "#B4BED2FF";
const DONE_COLOR = "#28D796FF";
const PAUSE_COLOR = "#FFCC00FF";
const PROGRESS_BG = "#222A35FF";
const CARD_BG = "#161B24FF";
const CARD_BORDER = "#3B4658FF";

// Right-side info column on the 72×16 front display (x: 45..71, width 27px).
const INFO_X = VISUAL_W + 2; // 46
const INFO_W = 72 - INFO_X; // 26
const INFO_MID = INFO_X + Math.floor(INFO_W / 2); // 59

interface State {
  screen: Screen;
  patternIdx: number;
  durationMin: number; // 0 = endless
  styleIdx: number;
  sound: boolean;
  ledPulse: boolean;
  // Running session state
  paused: boolean;
  stepIdx: number;
  stepElapsedMs: number;
  sessionElapsedMs: number;
  cyclesDone: number;
  lastStepTimeMs: number;
  tick: number;
  styleToastUntilMs: number;
  pendingLed: string | undefined;
  pendingSound: string | undefined;
}

function report(err: unknown): void {
  console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
}

function intVal(v: unknown, fallback: number, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  const n = Math.round(v);
  return n < min ? min : n > max ? max : n;
}

function currentPattern(s: State): BreathPattern {
  return PATTERNS[s.patternIdx] ?? PATTERNS[0];
}

function currentStep(s: State): PhaseStep {
  const pat = currentPattern(s);
  return pat.steps[s.stepIdx] ?? pat.steps[0];
}

function formatDuration(min: number): string {
  return min <= 0 ? "MAX" : `${min}m`;
}

function formatClock(sec: number): string {
  const total = Math.max(0, Math.ceil(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function rgbToHex(c: readonly [number, number, number], scale = 1): string {
  const h = (n: number): string => {
    const v = Math.max(0, Math.min(255, Math.round(n * scale))).toString(16);
    return v.length === 1 ? `0${v}` : v;
  };
  return `#${h(c[0])}${h(c[1])}${h(c[2])}FF`;
}

function buildHomeElements(s: State): Element[] {
  const pat = currentPattern(s);
  const accentHex = rgbToHex(pat.accent);
  const accentFill = rgbToHex(pat.accent, 0.22);
  // Font "small" has 2 px top padding & 5 px cap height: y=0 -> rows 2..6, y=7 -> rows 9..13.
  const els: Element[] = [
    // Left card (x: 0..42): selected breathing pattern + cadence
    {
      id: "home_pat_bg",
      type: "rectangle",
      x: 0,
      y: 0,
      width: 43,
      height: 16,
      radius: 2,
      border_width: 1,
      border_color: accentHex,
      fill: "solid",
      fill_colors: [accentFill],
      z_index: 0,
    },
    {
      id: "home_name",
      type: "text",
      text: pat.shortName,
      font: "small",
      color: WHITE,
      align: "top_mid",
      x: 21,
      y: 0,
      z_index: 2,
    },
    {
      id: "home_cadence",
      type: "text",
      text: pat.cadence,
      font: "small",
      color: accentHex,
      align: "top_mid",
      x: 21,
      y: 7,
      z_index: 2,
    },
    // Right card (x: 47..71): session duration (cycled via OK)
    {
      id: "home_dur_bg",
      type: "rectangle",
      x: 47,
      y: 0,
      width: 25,
      height: 16,
      radius: 2,
      border_width: 1,
      border_color: CARD_BORDER,
      fill: "solid",
      fill_colors: [CARD_BG],
      z_index: 0,
    },
    {
      id: "home_dur_lbl",
      type: "text",
      text: "TIME",
      font: "small",
      color: MUTED,
      align: "top_mid",
      x: 59,
      y: 0,
      z_index: 2,
    },
    {
      id: "home_dur",
      type: "text",
      text: formatDuration(s.durationMin),
      font: "small",
      color: WHITE,
      align: "top_mid",
      x: 59,
      y: 7,
      z_index: 2,
    },
  ];

  // Vertical pattern indicator dots between the two cards (x: 44..45, 5 dots at y = 1,4,7,10,13).
  for (let i = 0; i < PATTERNS.length; i++) {
    els.push({
      id: `home_dot_${i}`,
      type: "rectangle",
      x: 44,
      y: 1 + i * 3,
      width: 2,
      height: 2,
      fill: "solid",
      fill_colors: [i === s.patternIdx ? accentHex : CARD_BORDER],
      border_width: 0,
      z_index: 2,
    });
  }

  // Back display (160×80 grayscale)
  const durLabel = s.durationMin <= 0 ? "ENDLESS" : `${s.durationMin} MIN`;
  els.push(
    {
      id: "bk_title",
      type: "text",
      display: "back",
      text: `BREATHE  ${s.patternIdx + 1}/${PATTERNS.length}`,
      font: "small",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 4,
    },
    {
      id: "bk_name",
      type: "text",
      display: "back",
      text: pat.name.toUpperCase(),
      font: "normal",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 22,
    },
    {
      id: "bk_meta",
      type: "text",
      display: "back",
      text: `${pat.cadence}  ${pat.hint.toUpperCase()}`,
      font: "small",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 40,
    },
    {
      id: "bk_dur",
      type: "text",
      display: "back",
      text: `TIME: ${durLabel}  STYLE: ${STYLES[s.styleIdx].label}`,
      font: "small",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 54,
    },
    {
      id: "bk_hint",
      type: "text",
      display: "back",
      text: "DIAL: MODE  OK: TIME  START: GO",
      font: "small",
      color: WHITE,
      align: "bottom_left",
      x: 4,
      y: 76,
    },
  );

  return els;
}

function buildRunElements(s: State, nowMs: number): Element[] {
  const pat = currentPattern(s);
  const step = currentStep(s);
  const style = STYLES[s.styleIdx];
  const stepDurMs = step.sec * 1000;
  const progress = stepDurMs > 0 ? Math.min(1, s.stepElapsedMs / stepDurMs) : 1;
  const secLeft = Math.max(1, Math.ceil((stepDurMs - s.stepElapsedMs) / 1000));
  const level = phaseLevel(step.kind, progress, s.tick);
  const color = PHASE_COLOR[step.kind];
  const showToast = nowMs < s.styleToastUntilMs;

  const topLabel = s.paused ? "PAUSE" : showToast ? style.label : PHASE_LABEL[step.kind];
  const topColor = s.paused ? PAUSE_COLOR : showToast ? WHITE : PHASE_HEX[step.kind];

  // small at y=0 -> ink on rows 2..6; bold at y=6 -> ink on rows 8..14; progress bar on row 15.
  const els: Element[] = [
    {
      id: "run_vis",
      type: "xpmbitmap",
      data: breathVisual(style.id, color, level, step.kind, s.tick),
      x: 0,
      y: 0,
      z_index: 1,
    },
    {
      id: "run_phase",
      type: "text",
      text: topLabel,
      font: "small",
      color: topColor,
      align: "top_mid",
      x: INFO_MID,
      y: 0,
      z_index: 2,
    },
    {
      id: "run_sec",
      type: "text",
      text: String(secLeft),
      font: "bold",
      color: s.paused ? MUTED : WHITE,
      align: "top_mid",
      x: INFO_MID,
      y: 6,
      z_index: 2,
    },
  ];

  // Subtle 1px session progress bar at bottom right when timed
  if (s.durationMin > 0) {
    const totalMs = s.durationMin * 60_000;
    const frac = Math.max(0, Math.min(1, s.sessionElapsedMs / totalMs));
    const barW = INFO_W - 2; // 24px
    const fillW = Math.max(1, Math.round(barW * frac));
    els.push(
      {
        id: "run_prog_bg",
        type: "rectangle",
        x: INFO_X + 1,
        y: 15,
        width: barW,
        height: 1,
        fill: "solid",
        fill_colors: [PROGRESS_BG],
        border_width: 0,
        z_index: 2,
      },
      {
        id: "run_prog_fg",
        type: "rectangle",
        x: INFO_X + 1,
        y: 15,
        width: fillW,
        height: 1,
        fill: "solid",
        fill_colors: [PHASE_HEX[step.kind]],
        border_width: 0,
        z_index: 3,
      },
    );
  }

  // Back display (160×80 grayscale)
  const timeInfo =
    s.durationMin > 0
      ? `LEFT ${formatClock(s.durationMin * 60 - s.sessionElapsedMs / 1000)}`
      : `TIME ${formatClock(s.sessionElapsedMs / 1000)}`;

  els.push(
    {
      id: "bk_title",
      type: "text",
      display: "back",
      text: s.paused ? `${pat.shortName}  PAUSED` : pat.name.toUpperCase(),
      font: "small",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 4,
    },
    {
      id: "bk_meta",
      type: "text",
      display: "back",
      text: `${PHASE_LABEL[step.kind]}  ${secLeft}s`,
      font: "normal",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 22,
    },
    {
      id: "bk_dur",
      type: "text",
      display: "back",
      text: `${timeInfo}  CYC ${s.cyclesDone}`,
      font: "small",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 44,
    },
    {
      id: "bk_hint",
      type: "text",
      display: "back",
      text: `STYLE: ${style.label}  (DIAL)`,
      font: "small",
      color: WHITE,
      align: "bottom_left",
      x: 4,
      y: 76,
    },
  );

  return els;
}

function buildDoneElements(s: State): Element[] {
  const pat = currentPattern(s);
  const mins = Math.max(1, Math.round(s.sessionElapsedMs / 60_000));
  const summary = `${s.cyclesDone} CYC  ${mins}m`;

  return [
    {
      id: "done_bg",
      type: "rectangle",
      x: 0,
      y: 0,
      width: 72,
      height: 16,
      radius: 2,
      border_width: 1,
      border_color: DONE_COLOR,
      fill: "solid",
      fill_colors: [rgbToHex(PHASE_COLOR.exhale, 0.2)],
      z_index: 0,
    },
    {
      id: "done_title",
      type: "text",
      text: "DONE",
      font: "small",
      color: DONE_COLOR,
      align: "top_mid",
      x: 36,
      y: 0,
      z_index: 2,
    },
    {
      id: "done_sub",
      type: "text",
      text: summary,
      font: "small",
      color: WHITE,
      align: "top_mid",
      x: 36,
      y: 7,
      z_index: 2,
    },
    {
      id: "bk_title",
      type: "text",
      display: "back",
      text: "SESSION DONE",
      font: "normal",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 6,
    },
    {
      id: "bk_meta",
      type: "text",
      display: "back",
      text: `${pat.name.toUpperCase()}: ${s.cyclesDone}x (${mins}m)`,
      font: "small",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 30,
    },
    {
      id: "bk_hint",
      type: "text",
      display: "back",
      text: "START: AGAIN  OK: MENU",
      font: "small",
      color: WHITE,
      align: "bottom_left",
      x: 4,
      y: 76,
    },
  ];
}

function buildFrame(s: State, nowMs: number): Element[] {
  if (s.screen === "home") return buildHomeElements(s);
  if (s.screen === "run") return buildRunElements(s, nowMs);
  return buildDoneElements(s);
}

function main(): void {
  const state: State = {
    screen: "home",
    patternIdx: 0,
    durationMin: 3,
    styleIdx: 0,
    sound: true,
    ledPulse: true,
    paused: false,
    stepIdx: 0,
    stepElapsedMs: 0,
    sessionElapsedMs: 0,
    cyclesDone: 0,
    lastStepTimeMs: Date.now(),
    tick: 0,
    styleToastUntilMs: 0,
    pendingLed: undefined,
    pendingSound: undefined,
  };

  let stopped = false;
  let inFlight = false;
  let dirty = false;
  let failures = 0;
  let retryAt = 0;
  const shown = new Map<string, string>();

  let frameTimer: ReturnType<typeof setInterval> | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  const stopFrameTimer = (): void => {
    if (frameTimer !== null) {
      clearInterval(frameTimer);
      frameTimer = null;
    }
  };

  const stopSaveTimer = (): void => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  };

  const scheduleSave = (): void => {
    stopSaveTimer();
    saveTimer = setTimeout(() => {
      saveTimer = null;
      if (stopped) return;
      void saveValues({
        pattern: state.patternIdx,
        duration_min: state.durationMin,
        style: state.styleIdx,
        sound: state.sound,
        led_pulse: state.ledPulse,
      }).catch(report);
    }, SAVE_DEBOUNCE_MS);
  };

  const draw = (force = false): void => {
    if (stopped) return;
    if (inFlight) {
      dirty = true;
      return;
    }
    const nowMs = Date.now();
    if (!force && nowMs < retryAt) return;

    const els = buildFrame(state, nowMs);
    const changed: Element[] = [];
    const next = new Map<string, string>();
    for (const el of els) {
      const json = JSON.stringify(el);
      next.set(el.id, json);
      if (shown.get(el.id) !== json) changed.push(el);
    }

    const gone: string[] = [];
    shown.forEach((_, id) => {
      if (!next.has(id)) gone.push(id);
    });

    const led = state.pendingLed;
    const soundFile = state.pendingSound;
    if (changed.length === 0 && gone.length === 0 && led === undefined && soundFile === undefined) return;

    const toSend = changed.length > 0 ? changed : led !== undefined && els.length > 0 ? [els[0]] : [];
    const params: DisplayDrawParams = {
      application_name: APP,
      priority: 50,
      elements: toSend,
    };
    if (led !== undefined) {
      params.led_notification_color = led;
      state.pendingLed = undefined;
    }
    if (soundFile !== undefined) {
      state.pendingSound = undefined;
    }

    inFlight = true;
    dirty = false;

    const work = toSend.length ? device.DisplayDraw(params) : Promise.resolve();
    void work
      .then(() => (gone.length ? device.DisplayClear({ application_name: APP, element_ids: gone }) : undefined))
      .then(() =>
        soundFile !== undefined
          ? device.AudioPlay({ application_name: APP, stock_path: soundFile }).catch(report)
          : undefined,
      )
      .then(() => {
        shown.clear();
        next.forEach((v, k) => shown.set(k, v));
        failures = 0;
        retryAt = 0;
      })
      .catch((err: unknown) => {
        shown.clear();
        failures++;
        retryAt = Date.now() + Math.min(15, Math.pow(2, failures)) * 1000;
        if ((err as { status?: number }).status !== 409) report(err);
      })
      .then(() => {
        inFlight = false;
        if (dirty && !stopped) draw();
      });
  };

  const playCue = (file: string): void => {
    if (!state.sound || stopped) return;
    state.pendingSound = file;
  };

  const advanceSession = (nowMs: number): void => {
    const dt = Math.max(0, Math.min(1000, nowMs - state.lastStepTimeMs));
    state.lastStepTimeMs = nowMs;
    state.stepElapsedMs += dt;
    state.sessionElapsedMs += dt;

    const pat = currentPattern(state);
    let step = currentStep(state);
    while (state.stepElapsedMs >= step.sec * 1000) {
      state.stepElapsedMs -= step.sec * 1000;
      state.stepIdx++;
      if (state.stepIdx >= pat.steps.length) {
        state.stepIdx = 0;
        state.cyclesDone++;
        if (state.durationMin > 0 && state.sessionElapsedMs >= state.durationMin * 60_000) {
          state.screen = "done";
          if (state.ledPulse) state.pendingLed = DONE_COLOR;
          playCue(DONE_SOUND);
          syncTimer();
          return;
        }
      }
      step = currentStep(state);
      if (state.ledPulse) state.pendingLed = PHASE_LED[step.kind];
    }
  };

  const syncTimer = (): void => {
    stopFrameTimer();
    if (stopped) return;
    if (state.screen !== "run" || state.paused) return;

    frameTimer = setInterval(() => {
      if (stopped) return;
      state.tick++;
      advanceSession(Date.now());
      draw();
    }, RUN_FRAME_MS);
  };

  const startSession = (): void => {
    state.screen = "run";
    state.paused = false;
    state.stepIdx = 0;
    state.stepElapsedMs = 0;
    state.sessionElapsedMs = 0;
    state.cyclesDone = 0;
    state.lastStepTimeMs = Date.now();
    state.styleToastUntilMs = 0;
    if (state.ledPulse) state.pendingLed = PHASE_LED[currentStep(state).kind];
    syncTimer();
    draw(true);
  };

  const goHome = (): void => {
    state.screen = "home";
    state.paused = false;
    state.pendingLed = undefined;
    syncTimer();
    draw(true);
  };

  const quit = (): void => {
    if (stopped) return;
    // Flush a pending debounced save so a quick dial turn + Back is not lost.
    const savePending = saveTimer !== null;
    stopSaveTimer();
    if (savePending) {
      void saveValues({
        pattern: state.patternIdx,
        duration_min: state.durationMin,
        style: state.styleIdx,
        sound: state.sound,
        led_pulse: state.ledPulse,
      }).catch(report);
    }
    stopped = true;
    stopFrameTimer();
    void device.DisplayClear({ application_name: APP }).catch(report);
    setTimeout(unbind, 0);
  };

  const unbind = listen("input", (event) => {
    if (stopped) return;

    if (state.screen === "home") {
      if (event.key === "encoder") {
        state.patternIdx = (state.patternIdx + event.delta + PATTERNS.length) % PATTERNS.length;
        scheduleSave();
        draw(true);
      } else if (event.key === "ok" && event.action === "short") {
        const idx = DURATION_PRESETS.indexOf(state.durationMin);
        state.durationMin = DURATION_PRESETS[(idx + 1) % DURATION_PRESETS.length];
        scheduleSave();
        draw(true);
      } else if (event.key === "start" && event.action === "short") {
        startSession();
      } else if (event.key === "back" && event.action === "short") {
        quit();
      }
      return;
    }

    if (state.screen === "run") {
      if (event.key === "start" && event.action === "short") {
        state.paused = !state.paused;
        state.lastStepTimeMs = Date.now();
        syncTimer();
        draw(true);
      } else if (event.key === "encoder") {
        state.styleIdx = (state.styleIdx + event.delta + STYLES.length) % STYLES.length;
        state.styleToastUntilMs = Date.now() + STYLE_TOAST_MS;
        scheduleSave();
        draw(true);
      } else if (event.key === "ok" && event.action === "short") {
        // Restart current cycle cleanly
        state.stepIdx = 0;
        state.stepElapsedMs = 0;
        state.lastStepTimeMs = Date.now();
        if (state.ledPulse) state.pendingLed = PHASE_LED[currentStep(state).kind];
        draw(true);
      } else if (event.key === "back" && event.action === "short") {
        goHome();
      }
      return;
    }

    // Done screen
    if (event.key === "start" && event.action === "short") {
      startSession();
    } else if ((event.key === "ok" || event.key === "back") && event.action === "short") {
      goHome();
    }
  });

  // Load persisted settings asynchronously, then redraw.
  void loadValues()
    .then((values) => {
      if (stopped || !values) return;
      state.patternIdx = intVal(values.pattern, state.patternIdx, 0, PATTERNS.length - 1);
      state.durationMin = intVal(values.duration_min, state.durationMin, 0, 20);
      state.styleIdx = intVal(values.style, state.styleIdx, 0, STYLES.length - 1);
      if (typeof values.sound === "boolean") state.sound = values.sound;
      if (typeof values.led_pulse === "boolean") state.ledPulse = values.led_pulse;
      draw(true);
    })
    .catch(report);

  syncTimer();
  draw(true);
}

main();
