"use client";
import { useMemo, useState } from "react";
import { Icon } from "../../ui-icon";
import type { OpenReports } from "./stop-reports";

type Stop = { id: string; start: string; end: string; items: string[] };
export type SavedPlan = {
  draft: string;
  version?: number;
  runId?: string;
  name?: string;
  date: string;
  stops: Stop[];
  legs?: (number | null)[];
  total: number;
  perPerson: number[];
};
type PlaceRef = { id: string; name: string; district: string };

function minutes(value: string) {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

export function LegTime({
  previous,
  start,
  travel,
}: {
  previous: string;
  start: string;
  travel: number | null | undefined;
}) {
  if (travel == null || !Number.isFinite(travel)) return null;
  const idle = minutes(start) - minutes(previous) - travel;
  if (travel === 0 && idle === 0) return null;
  return (
    <small className="leg-time">
      {travel > 0 && (
        <span>
          <Icon name="arrow" />
          {travel} phút đi
        </span>
      )}
      {idle > 0 && (
        <span>
          <Icon name="clock" />
          {idle} phút {idle > 10 ? "trống" : "nghỉ"}
        </span>
      )}
    </small>
  );
}

export function SavedStops({
  plan,
  places,
  onReports,
  busy = false,
}: { plan: SavedPlan; places: PlaceRef[]; onReports?: OpenReports; busy?: boolean }) {
  return (
    <ol className="saved-stops">
      {plan.stops.map((stop, index) => {
        const previous = plan.stops[index - 1];
        return (
          <li key={stop.id}>
            {previous && (
              <LegTime previous={previous.end} start={stop.start} travel={plan.legs?.[index]} />
            )}
            <div className="saved-visit">
              <span>
                {stop.start} – {stop.end}
              </span>
              <a href={`/dia-diem/${stop.id}`} target="_blank" rel="noreferrer">
                {places.find((place) => place.id === stop.id)?.name ?? stop.id}
              </a>
              {onReports && (
                <button
                  type="button"
                  className="link-btn report-stop"
                  disabled={busy}
                  aria-haspopup="dialog"
                  aria-label={`Báo lỗi tại ${places.find((p) => p.id === stop.id)?.name ?? stop.id}`}
                  onClick={() =>
                    onReports({
                      kind: "new",
                      draft: plan.draft,
                      version: plan.version ?? 0,
                      place: stop.id,
                    })
                  }
                >
                  Báo lỗi
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const weekdayHeaders = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const money = (v: number) => `${v.toLocaleString("vi-VN")} đ`;

function parseDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y || 2026, month: (m || 1) - 1, day: d || 1 };
}

function formatIso(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatViDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function todayIso() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "01";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

type Props = {
  saved: SavedPlan[];
  places: PlaceRef[];
  owner: boolean;
  busy: boolean;
  onEdit: (plan: SavedPlan) => void;
  onReports: OpenReports;
  initialSelection?: string | undefined;
  onPlanDate: (isoDate: string) => void;
};

export function SavedCalendar({
  saved,
  places,
  owner,
  onPlanDate,
  initialSelection,
  busy,
  onEdit,
  onReports,
}: Props) {
  const today = useMemo(() => todayIso(), []);
  const byDate = useMemo(() => {
    const map = new Map<string, SavedPlan[]>();
    for (const plan of saved) {
      const list = map.get(plan.date) ?? [];
      list.push(plan);
      map.set(plan.date, list);
    }
    return map;
  }, [saved]);

  const initialDate = useMemo(() => {
    if (initialSelection && byDate.has(initialSelection)) return initialSelection;
    const sorted = [...saved].sort((a, b) => b.date.localeCompare(a.date));
    return sorted[0]?.date ?? today;
  }, [saved, today, byDate, initialSelection]);

  const initial = parseDate(initialDate);
  const [cursor, setCursor] = useState({ year: initial.year, month: initial.month });
  const [selectedDate, setSelectedDate] = useState<string | null>(
    saved.length > 0 ? initialDate : null,
  );

  const cells = useMemo(() => {
    const firstDay = new Date(Date.UTC(cursor.year, cursor.month, 1));
    const offset = (firstDay.getUTCDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
    const list: ({ kind: "pad"; key: string } | { kind: "day"; iso: string; day: number })[] = [];
    for (let pad = 0; pad < offset; pad++) {
      list.push({ kind: "pad", key: `${cursor.year}-${cursor.month}-p${pad}` });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      list.push({ kind: "day", iso: formatIso(cursor.year, cursor.month, day), day });
    }
    return list;
  }, [cursor]);

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setSelectedDate(null);
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  }

  const displayed = selectedDate
    ? (byDate.get(selectedDate) ?? [])
    : [...saved].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="calendar-layout">
      <section className="trip-form calendar-card" aria-label="Lịch trình theo tháng">
        <div className="calendar-nav">
          <button
            type="button"
            className="cal-arrow"
            aria-label="Tháng trước"
            onClick={() => shiftMonth(-1)}
          >
            <Icon name="arrow-left" />
          </button>
          <h2>
            Tháng {cursor.month + 1}, {cursor.year}
          </h2>
          <button
            type="button"
            className="cal-arrow"
            aria-label="Tháng sau"
            onClick={() => shiftMonth(1)}
          >
            <Icon name="arrow" />
          </button>
        </div>
        <div className="calendar-grid calendar-weekdays" aria-hidden="true">
          {weekdayHeaders.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="calendar-grid">
          {cells.map((cell) => {
            if (cell.kind === "pad") return <span key={cell.key} className="cal-pad" />;
            const plans = byDate.get(cell.iso);
            const hasPlans = Boolean(plans?.length);
            const isSelected = selectedDate === cell.iso;
            const isToday = cell.iso === today;
            return (
              <button
                key={cell.iso}
                type="button"
                className="cal-day"
                data-has-plan={hasPlans || undefined}
                data-selected={isSelected || undefined}
                data-today={isToday || undefined}
                aria-pressed={isSelected}
                aria-label={`${formatViDate(cell.iso)}${hasPlans ? `, có ${plans?.length} lịch trình` : ""}`}
                onClick={() => setSelectedDate(isSelected ? null : cell.iso)}
              >
                <span>{cell.day}</span>
                {hasPlans && <span className="cal-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <div className="calendar-foot">
          <span className="cal-legend">
            <span className="cal-dot" aria-hidden="true" /> Đã lưu ({saved.length})
          </span>
          {selectedDate && (
            <button type="button" className="link-btn" onClick={() => setSelectedDate(null)}>
              Xem tất cả
            </button>
          )}
        </div>
      </section>

      <section className="trip-form calendar-detail" aria-live="polite">
        <div className="section-head">
          <h2>{selectedDate ? `Ngày ${formatViDate(selectedDate)}` : "Tất cả lịch"}</h2>
          <span>{displayed.length} lịch</span>
        </div>

        <button
          type="button"
          className="link-btn"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => onReports({ kind: "list" })}
        >
          Báo cáo của nhóm
        </button>
        {displayed.length === 0 ? (
          <div className="cal-empty">
            <p>{selectedDate ? "Chưa có lịch cho ngày này." : "Nhóm chưa lưu lịch nào."}</p>
            {owner && (
              <button
                type="button"
                className="button button-dark"
                onClick={() => onPlanDate(selectedDate ?? today)}
              >
                <Icon name="plus" /> {selectedDate ? "Lập lịch ngày này" : "Lập lịch mới"}
              </button>
            )}
          </div>
        ) : (
          <div className="saved-stack">
            {displayed.map((plan) => (
              <article key={plan.draft} className="saved">
                <div className="saved-head">
                  <div>
                    <h3>{plan.name || formatViDate(plan.date)}</h3>
                    {plan.name && !selectedDate && <small>{formatViDate(plan.date)}</small>}
                  </div>
                  <strong>{money(plan.total)}</strong>
                </div>
                <SavedStops plan={plan} places={places} onReports={onReports} busy={busy} />
                {plan.runId && (
                  <button
                    type="button"
                    className="link-btn"
                    aria-haspopup="dialog"
                    disabled={busy}
                    onClick={() => {
                      if (plan.runId) onReports({ kind: "log", runId: plan.runId });
                    }}
                  >
                    Nhật ký lượt chạy
                  </button>
                )}
                <small>
                  {plan.perPerson.map((v, i) => `Người ${i + 1}: ${money(v)}`).join(" · ")}
                </small>
                {plan.version ? (
                  <div className="actions">
                    <button
                      type="button"
                      className="button secondary"
                      disabled={busy}
                      onClick={() => onEdit(plan)}
                    >
                      Chỉnh sửa lịch nhóm
                    </button>
                    <small>Phiên bản {plan.version}</small>
                  </div>
                ) : (
                  <small>Lịch cũ chỉ hỗ trợ xem.</small>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
