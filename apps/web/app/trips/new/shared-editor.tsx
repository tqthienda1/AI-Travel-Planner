"use client";
import { useState } from "react";
import { api, canRecheck, explain, money, PlannerError } from "./planner-api";
import { ScheduleStops, type Choice, type Stop } from "./schedule-stops";
import { SavedStops, type SavedPlan } from "./saved-calendar";

type Reviewed = {
  stops: Stop[];
  report: { errors: string[]; perPerson: number[]; total: number; legs: number[] };
};
export type EditSession = Reviewed & {
  version: number;
  choices: (Choice & { district: string })[];
  memberIds: string[];
  start: string;
  end: string;
  budget: number;
};
function CostSummary({ edit }: { edit: EditSession }) {
  return (
    <>
      <div className="total">
        <div className="total-head">
          <h3>Tổng dự kiến</h3>
          <strong>
            {money(edit.report.total)} / {money(edit.budget)}
          </strong>
        </div>
        <dl className="total-split">
          {edit.report.perPerson.map((value, i) => (
            <div key={edit.memberIds[i]}>
              <dt>Người {i + 1}</dt>
              <dd>{money(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      {edit.report.errors.length > 0 && <p role="alert">{explain(edit.report.errors)}</p>}
    </>
  );
}

export function SharedEditor({
  plan,
  initial,
  onClose,
}: {
  plan: SavedPlan;
  initial: EditSession;
  onClose: (saved?: SavedPlan) => void;
}) {
  const [edit, setEdit] = useState(initial);
  const [pending, setPending] = useState("");
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<"CHANGED" | "CONFLICT">();
  const [latest, setLatest] = useState<EditSession>();
  const busy = !!pending;
  const key = { draft: plan.draft };
  const body = { ...key, version: edit.version, stops: edit.stops };
  function failure(e: unknown) {
    if (e instanceof PlannerError && e.codes.includes("CHANGED")) {
      setLatest(undefined);
      setConflict("CHANGED");
      setError(
        "Thông tin nhóm đã thay đổi. Hãy kiểm tra thành viên và hạn mức mới trước khi tiếp tục.",
      );
      return;
    }
    if (e instanceof PlannerError && e.codes.includes("CONFLICT")) {
      setLatest(undefined);
      setConflict("CONFLICT");
    }
    setError(
      e instanceof PlannerError
        ? e.message
        : "Không thể kết nối. Thay đổi của bạn vẫn được giữ lại.",
    );
  }
  async function submit(action: "edit-save" | "edit-review" | "edit-open") {
    setPending(action);
    setError("");
    try {
      if (action === "edit-save") onClose(await api<SavedPlan>(action, body));
      else if (action === "edit-open") setLatest(await api<EditSession>(action, key));
      else {
        const reviewed = await api<Reviewed>(action, body);
        setEdit({ ...edit, ...reviewed });
        setDirty(false);
        setLatest(undefined);
        setConflict(undefined);
      }
    } catch (e) {
      failure(e);
    } finally {
      setPending("");
    }
  }
  async function moveStop(from: number, to: number): Promise<boolean> {
    const stops = [...edit.stops];
    const [moved] = stops.splice(from, 1);
    if (!moved) return false;
    stops.splice(to, 0, moved);
    setPending("move");
    setError("");
    try {
      const reviewed = await api<Reviewed>("edit-review", { ...body, stops, reorder: true });
      setEdit({ ...edit, ...reviewed });
      setDirty(false);
      return true;
    } catch (e) {
      if (
        e instanceof PlannerError &&
        (e.codes.includes("CONFLICT") || e.codes.includes("CHANGED"))
      ) {
        failure(e);
        return false;
      }
      throw e;
    } finally {
      setPending("");
    }
  }
  function update(index: number, patch: Partial<Stop>) {
    setEdit({ ...edit, stops: edit.stops.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
    setDirty(true);
    setError("");
  }
  return (
    <section className="trip-form wide" aria-busy={busy}>
      <h2>Chỉnh sửa lịch nhóm</h2>
      <p className="proposal-meta">
        {plan.date.split("-").reverse().join("/")} · {edit.start} – {edit.end} · Phiên bản{" "}
        {edit.version}
      </p>
      <p className="selection-hint">
        Đổi giờ, thứ tự hoặc món cho từng người. Nhóm chỉ thấy thay đổi khi bạn lưu.
      </p>
      <ScheduleStops
        stops={edit.stops}
        choices={edit.choices}
        memberIds={edit.memberIds}
        busy={busy}
        editable={!conflict}
        moveStop={moveStop}
        update={update}
        start={edit.start}
        legs={dirty ? undefined : edit.report.legs}
      />
      {!dirty && <CostSummary edit={edit} />}
      {error && <p role="alert">{error}</p>}
      {conflict && (
        <section className="saved">
          <h3>Lịch nhóm đã thay đổi</h3>
          {latest ? (
            <>
              <p>Phiên bản {latest.version}</p>
              <CostSummary edit={latest} />
              <SavedStops
                plan={{ ...plan, stops: latest.stops, legs: latest.report.legs }}
                places={latest.choices}
              />
              {latest.stops.map((s) => (
                <p key={s.id}>
                  <strong>{latest.choices.find((p) => p.id === s.id)?.name ?? s.id}</strong>
                  {" · "}
                  {s.items
                    .map((item, i) => {
                      const entry = latest.choices
                        .find((p) => p.id === s.id)
                        ?.menu.find((m) => m.id === item);
                      return `Người ${i + 1}: ${entry?.name ?? item}`;
                    })
                    .join(" · ")}
                </p>
              ))}
              {conflict === "CHANGED" && canRecheck(edit, latest) && (
                <button
                  type="button"
                  className="button button-dark"
                  disabled={busy}
                  onClick={() => submit("edit-review")}
                >
                  {busy ? "Đang kiểm tra…" : "Giữ thay đổi của tôi và kiểm tra lại"}
                </button>
              )}
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  setEdit(latest);
                  setDirty(false);
                  setLatest(undefined);
                  setConflict(undefined);
                  setError("");
                }}
              >
                Bỏ thay đổi của tôi và sửa từ bản mới
              </button>
            </>
          ) : (
            <button
              type="button"
              className="button button-dark"
              disabled={busy}
              onClick={() => submit("edit-open")}
            >
              {busy ? "Đang tải…" : "So sánh với lịch mới"}
            </button>
          )}
        </section>
      )}
      <div className="actions">
        {!conflict && (
          <button
            type="button"
            className="button button-dark"
            disabled={busy || (!dirty && edit.report.errors.length > 0)}
            onClick={() => submit(dirty ? "edit-review" : "edit-save")}
          >
            {busy ? "Đang xử lý…" : dirty ? "Kiểm tra lại" : "Lưu thay đổi cho nhóm"}
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => onClose()}
        >
          Hủy chỉnh sửa
        </button>
      </div>
    </section>
  );
}
