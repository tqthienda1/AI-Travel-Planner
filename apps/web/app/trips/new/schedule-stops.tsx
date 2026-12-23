import { NordicSelect } from "../../nordic-select";
import { StopList } from "./stop-list";
import { LegTime, type SavedPlan } from "./saved-calendar";
import { money } from "./planner-api";

export type Stop = SavedPlan["stops"][number];
export type Choice = {
  id: string;
  name: string;
  menu: { id: string; name: string; price: number }[];
};

export function ScheduleStops({
  stops,
  choices,
  memberIds,
  editable,
  busy,
  moveStop,
  update,
  legs,
  start,
}: {
  stops: Stop[];
  choices: Choice[];
  memberIds: string[];
  editable: boolean;
  busy: boolean;
  moveStop: (from: number, to: number) => Promise<boolean>;
  update: (index: number, patch: Partial<Stop>) => void;
  legs: number[] | undefined;
  start: string;
}) {
  return (
    <StopList
      rows={stops.map((s) => ({
        id: s.id,
        start: s.start,
        end: s.end,
        name: choices.find((p) => p.id === s.id)?.name ?? s.id,
      }))}
      editable={editable}
      busy={busy}
      onMove={moveStop}
      onTimeChange={update}
      leg={(i) =>
        legs && (
          <LegTime
            previous={stops[i - 1]?.end ?? start}
            start={stops[i]?.start ?? start}
            travel={legs[i]}
          />
        )
      }
    >
      {(i) => {
        const s = stops[i];
        if (!s) return null;
        const c = choices.find((p) => p.id === s.id);
        return (
          <div className="stop-items" data-single={s.items.length === 1}>
            {s.items.map((item, j) => (
              <div className="field-group" key={memberIds[j]}>
                {s.items.length > 1 && <span className="field-label">Người {j + 1}</span>}
                <NordicSelect
                  variant="compact"
                  ariaLabel={`Món của Người ${j + 1} tại ${c?.name ?? s.id}`}
                  disabled={busy || !editable}
                  value={item}
                  options={
                    c?.menu.map((m) => ({
                      value: m.id,
                      label: m.name,
                      hint: money(m.price),
                    })) ?? []
                  }
                  onChange={(nextValue) =>
                    update(i, {
                      items: s.items.map((old, k) => (j === k ? nextValue : old)),
                    })
                  }
                />
              </div>
            ))}
          </div>
        );
      }}
    </StopList>
  );
}
