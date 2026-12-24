"use client";
import { useEffect, useRef, useState } from "react";
import {
  stopReasons,
  type StopReason,
  type StopReport,
  type SavedRun,
} from "../../../../../packages/shared/src/stop-reports";
import { Icon } from "../../ui-icon";
import { api, explain, PlannerError } from "./planner-api";

type Target =
  | { kind: "new"; draft: string; version: number; place: string }
  | { kind: "list"; submitted?: StopReport }
  | { kind: "log"; runId: string };
export type OpenReports = (target: Target) => void;
type Log = { run: SavedRun; reports: StopReport[] };
const labels: Record<StopReason, string> = {
  closed: "Đã đóng cửa",
  wrong_price: "Sai giá",
  too_far: "Quá xa",
  poor_fit: "Không phù hợp",
};
const time = (value: string | number) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const failure = (error: unknown) =>
  error instanceof PlannerError ? error.message : "Chưa kết nối được máy chủ. Vui lòng thử lại.";

function RunDetails({ run }: { run: SavedRun }) {
  return (
    <section className="run-details">
      <h3>
        {run.mode === "agent" ? "Gợi ý" : "Thủ công"} · {time(run.openedAtMs)}
      </h3>
      <small>Mã lượt chạy</small>
      <code>{run.runId}</code>
      <p>
        {run.edits} chỉnh sửa · {run.repairs} vòng sửa tự động
      </p>
      {run.steps.length > 0 && (
        <details>
          <summary>Chi tiết từng bước ({run.steps.length})</summary>
          <ol>
            {run.steps.map((step) =>
              "tool" in step ? (
                <li key={step.seq}>
                  <code>{step.tool}</code> · {step.durationMs} ms
                  {step.errors?.length ? <p>{explain(step.errors)}</p> : null}
                </li>
              ) : (
                <li key={`repair-${step.round}`}>Vòng sửa {step.round}</li>
              ),
            )}
          </ol>
        </details>
      )}
      {Object.keys(run.blocked).length > 0 && (
        <div>
          <strong>Vi phạm đã chặn</strong>
          {Object.entries(run.blocked).map(([code, count]) => (
            <p key={code}>
              {explain([code])} ({count})
            </p>
          ))}
        </div>
      )}
      <small>Đã kiểm tra hợp lệ trước khi lưu · {time(run.validatedAtMs)}</small>
    </section>
  );
}

export function ReportDialog({
  initial,
  places,
  onClose,
}: {
  initial: Target;
  places: { id: string; name: string }[];
  onClose: (refresh: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState(initial);
  const [reason, setReason] = useState<StopReason>();
  const [reports, setReports] = useState<StopReport[]>([]);
  const [log, setLog] = useState<SavedRun>();
  const submitted = target.kind === "list" ? target.submitted : undefined;
  const [refreshOnClose, setRefreshOnClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sending = busy && target.kind === "new";
  function close() {
    if (!sending) onClose(refreshOnClose);
  }
  const name = (id: string) => places.find((p) => p.id === id)?.name ?? id;
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (target.kind === "new") return;
    let active = true;
    setBusy(true);
    setError("");
    setLog(undefined);
    setReports([]);
    ref.current?.scrollTo(0, 0);
    const request =
      target.kind === "log"
        ? api<Log>("run-log", { runId: target.runId })
        : api<StopReport[]>("stop-reports");
    request
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data)) setReports(data);
        else {
          setLog(data.run);
          setReports(data.reports);
        }
      })
      .catch((e) => {
        if (active) setError(failure(e));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [target]);
  async function send() {
    if (target.kind !== "new" || !reason || busy || refreshOnClose) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<StopReport>("report-stop", {
        draft: target.draft,
        version: target.version,
        place: target.place,
        reason,
      });
      setTarget({ kind: "list", submitted: result });
    } catch (e) {
      if (
        e instanceof PlannerError &&
        (e.codes.includes("REPORT_STALE") || e.codes.includes("PRIVATE"))
      ) {
        setRefreshOnClose(true);
      }
      setError(
        e instanceof PlannerError && e.codes.includes("PRIVATE")
          ? "Bạn không còn quyền báo lỗi cho lịch này. Hãy tải lại nhóm hiện tại."
          : failure(e),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="planner-dialog report-dialog"
      ref={ref}
      aria-labelledby="report-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && e.button === 0) close();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-top">
          <h2 id="report-title">
            {target.kind === "new"
              ? "Báo lỗi điểm dừng"
              : target.kind === "log"
                ? "Nhật ký lượt chạy"
                : "Báo cáo của nhóm"}
          </h2>
          <button
            type="button"
            className="dialog-close"
            aria-label="Đóng"
            disabled={sending}
            onClick={close}
          >
            <Icon name="close" />
          </button>
        </div>
        {target.kind === "new" ? (
          <>
            <strong>{name(target.place)}</strong>
            <fieldset className="stop-reasons" disabled={busy || refreshOnClose}>
              <legend>Điểm dừng có vấn đề gì?</legend>
              {stopReasons.map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                  />
                  {labels[value]}
                </label>
              ))}
            </fieldset>
            <small>Nhóm sẽ thấy báo cáo này. Lịch trình vẫn giữ nguyên.</small>
            <button
              type="button"
              className="button button-dark"
              disabled={busy || (!refreshOnClose && !reason)}
              onClick={refreshOnClose ? close : send}
            >
              {refreshOnClose ? "Tải lại lịch nhóm" : busy ? "Đang gửi…" : "Gửi báo cáo"}
            </button>
          </>
        ) : (
          <>
            {target.kind === "log" && (
              <button
                type="button"
                className="link-btn"
                onClick={() => setTarget({ kind: "list" })}
              >
                Tất cả báo cáo của nhóm
              </button>
            )}
            {submitted && <output>Đã ghi nhận báo cáo tại {name(submitted.place)}.</output>}
            {log && (
              <>
                <RunDetails run={log} />
                <h3>Báo cáo của lượt này</h3>
              </>
            )}
            {busy ? (
              <output>Đang tải…</output>
            ) : !error && reports.length === 0 ? (
              <p>Chưa có báo cáo.</p>
            ) : null}
            {reports.map((report) => (
              <article className="saved" key={report.id} data-recent={submitted?.id === report.id}>
                <strong>
                  {name(report.place)} · {labels[report.reason]}
                </strong>
                <small>
                  Lịch {report.date.split("-").reverse().join("/")}{" "}
                  {report.version > 0 && `· Phiên bản ${report.version}`}
                </small>
                <small>Ghi nhận lúc {time(report.reportedAt)}</small>
                <small>
                  Mã báo cáo · <code>{report.id}</code>
                </small>
                {target.kind === "list" &&
                  (report.runId ? (
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => {
                        if (report.runId) setTarget({ kind: "log", runId: report.runId });
                      }}
                    >
                      Xem nhật ký lượt chạy
                    </button>
                  ) : (
                    <small>Lịch cũ không có nhật ký gốc.</small>
                  ))}
              </article>
            ))}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {error && target.kind !== "new" && (
          <button type="button" className="link-btn" onClick={() => setTarget({ ...target })}>
            Thử lại
          </button>
        )}
      </div>
    </dialog>
  );
}
