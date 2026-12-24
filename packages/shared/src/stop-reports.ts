export const stopReasons = ["closed", "wrong_price", "too_far", "poor_fit"] as const;
export type StopReason = (typeof stopReasons)[number];

export type StopReport = {
  id: string;
  draft: string;
  version: number;
  place: string;
  reason: StopReason;
  reportedAt: string;
  date: string;
  runId: string | null;
};

export type SavedRun = {
  runId: string;
  mode: "manual" | "agent";
  openedAtMs: number;
  validatedAtMs: number;
  edits: number;
  repairs: number;
  validation: "passed";
  blocked: Record<string, number>;
  steps: (
    | { seq: number; tool: string; atMs: number; durationMs: number; errors?: string[] }
    | { round: number; atMs: number }
  )[];
};
