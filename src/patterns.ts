export type Rgb = readonly [number, number, number];

export type PhaseKind = "inhale" | "hold_in" | "exhale" | "hold_out";

export interface PhaseStep {
  readonly kind: PhaseKind;
  readonly sec: number;
}

export interface BreathPattern {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly cadence: string;
  readonly hint: string;
  readonly accent: Rgb;
  readonly steps: readonly PhaseStep[];
}

export type VisualStyle = "bloom" | "orb" | "wave" | "lungs";

export const STYLES: readonly { readonly id: VisualStyle; readonly label: string }[] = [
  { id: "bloom", label: "BLOOM" },
  { id: "orb", label: "ORB" },
  { id: "wave", label: "WAVE" },
  { id: "lungs", label: "LUNGS" },
];

/** Presets cycled on the Home screen via OK; 0 means endless. */
export const DURATION_PRESETS: readonly number[] = [2, 3, 5, 10, 0];

export const PATTERNS: readonly BreathPattern[] = [
  {
    id: "box",
    name: "Box Breathing",
    shortName: "BOX",
    cadence: "4-4-4-4",
    hint: "Focus & Calm",
    accent: [40, 195, 255],
    steps: [
      { kind: "inhale", sec: 4 },
      { kind: "hold_in", sec: 4 },
      { kind: "exhale", sec: 4 },
      { kind: "hold_out", sec: 4 },
    ],
  },
  {
    id: "478",
    name: "4-7-8 Relax",
    shortName: "4-7-8",
    cadence: "4-7-8",
    hint: "Wind Down",
    accent: [135, 115, 255],
    steps: [
      { kind: "inhale", sec: 4 },
      { kind: "hold_in", sec: 7 },
      { kind: "exhale", sec: 8 },
    ],
  },
  {
    id: "coherent",
    name: "Coherent",
    shortName: "CALM",
    cadence: "5-5",
    hint: "Balance",
    accent: [45, 215, 155],
    steps: [
      { kind: "inhale", sec: 5 },
      { kind: "exhale", sec: 5 },
    ],
  },
  {
    id: "sigh",
    name: "Physio Sigh",
    shortName: "SIGH",
    cadence: "3-1-6",
    hint: "Stress Reset",
    accent: [60, 170, 255],
    steps: [
      { kind: "inhale", sec: 3 },
      { kind: "hold_in", sec: 1 },
      { kind: "exhale", sec: 6 },
    ],
  },
  {
    id: "awake",
    name: "Energize",
    shortName: "AWAKE",
    cadence: "4-2-4",
    hint: "Quick Boost",
    accent: [255, 155, 40],
    steps: [
      { kind: "inhale", sec: 4 },
      { kind: "hold_in", sec: 2 },
      { kind: "exhale", sec: 4 },
    ],
  },
];

export const PHASE_LABEL: Record<PhaseKind, string> = {
  inhale: "IN",
  hold_in: "HOLD",
  exhale: "OUT",
  hold_out: "REST",
};

export const PHASE_COLOR: Record<PhaseKind, Rgb> = {
  inhale: [40, 195, 255],   // crisp cyan-blue
  hold_in: [145, 120, 255], // soft violet
  exhale: [40, 215, 150],   // calm mint-green
  hold_out: [75, 105, 175], // deep twilight blue
};

export const PHASE_HEX: Record<PhaseKind, string> = {
  inhale: "#28C3FFFF",
  hold_in: "#9178FFFF",
  exhale: "#28D796FF",
  hold_out: "#6488D0FF",
};

export const PHASE_LED: Record<PhaseKind, string> = {
  inhale: "#20B8FFFF",
  hold_in: "#8870FFFF",
  exhale: "#20D090FF",
  hold_out: "#4060B0FF",
};

export const DONE_SOUND = "shared/calendar_reminder_ends.snd";
