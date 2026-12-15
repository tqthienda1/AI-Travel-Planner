"use server";

// Display-only estimate. The planner computes and validates actual prices on Save.
export async function budgetPreview(budget: number, caps: (number | null)[]) {
  if (
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 1_000_000_000 ||
    !Array.isArray(caps) ||
    !caps.length ||
    caps.length > 12 ||
    caps.some((cap) => cap !== null && (!Number.isInteger(cap) || cap < 1 || cap > 1_000_000_000))
  )
    return null;

  const share = budget ? Math.floor(budget / caps.length) : null;
  const limits = caps.filter((cap): cap is number => cap !== null);
  const lowest = limits.length ? Math.min(...limits) : null;
  const ceiling = lowest === null || share === null ? (lowest ?? share) : Math.min(lowest, share);
  return { share, lowest, ceiling };
}
