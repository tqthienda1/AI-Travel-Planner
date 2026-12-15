"use client";

import { useEffect, useState } from "react";
import { LoginPrompt, useAccount } from "../../account";
import { MAX_STOPS } from "../../../../../packages/shared/src/stop-count";
import { type DraftForm, type Location, PlanFlow } from "./plan-flow";

export type TripPrefill = Partial<Omit<DraftForm, "name" | "stopCount">>;

const empty: DraftForm = {
  name: "",
  date: "",
  start: "09:00",
  end: "17:00",
  origin: "",
  budget: "",
  stopCount: "auto",
};

function applyPrefill(base: DraftForm, prefill?: TripPrefill): DraftForm {
  if (!prefill) return base;
  return {
    ...base,
    date: prefill.date || base.date,
    start: prefill.start || base.start,
    end: prefill.end || base.end,
    origin: prefill.origin || base.origin,
    budget: prefill.budget || base.budget,
  };
}

type Props = { prefill?: TripPrefill; places: Location[] };

export function TripForm(props: Props) {
  const { user } = useAccount();
  if (!user?.verified) return <LoginPrompt />;
  return <PersonalTrip key={user.id} {...props} draftKey={`atp.trip-draft.v2.${user.id}`} />;
}

function PersonalTrip({ prefill, places, draftKey }: Props & { draftKey: string }) {
  const [draft, setDraft] = useState<DraftForm>(() => applyPrefill(empty, prefill));
  const [hydrated, setHydrated] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const values: unknown = JSON.parse(raw);
        if (typeof values === "object" && values !== null) {
          setDraft((current) => {
            const restored = { ...current };
            for (const key of Object.keys(empty) as (keyof DraftForm)[]) {
              const value = (values as Partial<DraftForm>)[key];
              if (
                key === "stopCount" &&
                value !== "auto" &&
                !(
                  typeof value === "string" &&
                  /^\d+$/.test(value) &&
                  Number(value) >= 1 &&
                  Number(value) <= MAX_STOPS
                )
              )
                continue;
              if (typeof value === "string" && value) restored[key] = value;
            }
            return applyPrefill(restored, prefill);
          });
        }
      }
    } catch {
      /* Storage may be restricted; keep in-memory state working. */
    } finally {
      setHydrated(true);
    }
  }, [prefill, draftKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(draft));
      setDraftSaved(true);
    } catch {
      setDraftSaved(false);
    }
  }, [draft, draftKey, hydrated]);

  return (
    <PlanFlow
      draftSaved={draftSaved}
      namePrefix={`${draftKey}.name.`}
      draft={draft}
      onDraftChange={setDraft}
      places={places}
    />
  );
}
