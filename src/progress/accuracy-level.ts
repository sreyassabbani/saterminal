export type AccuracyLevel = "strong" | "fair" | "weak";

export function accuracyLevel(value: number): AccuracyLevel {
  if (value >= 0.8) return "strong";
  if (value >= 0.6) return "fair";
  return "weak";
}
