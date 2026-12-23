"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AmountInput } from "../../amount-input";
import { budgetPreview } from "./budget-preview";
import { NordicSelect } from "../../nordic-select";
import { Icon } from "../../ui-icon";
import { OriginPicker } from "./origin-picker";
import { ManualPicker, type ManualPlace } from "./manual-picker";
import { SavedCalendar, type SavedPlan, SavedStops, LegTime } from "./saved-calendar";
import { StopList } from "./stop-list";
import { MAX_STOPS } from "../../../../../packages/shared/src/stop-count";

export type Location = { id: string; name: string; district: string };
export type DraftForm = {
  name: string;
  date: string;
  start: string;
  end: string;
  origin: string;
  budget: string;
  stopCount: string;
};
type Candidate = Location & {
  reason: string;
  ratings: number[];
  period: string;
  menu: { id: string; name: string; price: number }[];
};
type Stop = { id: string; start: string; end: string; items: string[] };
type Report = { errors: string[]; total: number; perPerson: number[]; legs: number[] };
type Group = {
  member: string;
  invite: string;
  members: { member: string; cap: number | null; interests: string[] }[];
  saved: SavedPlan[];
  budget?: number;
};
type Proposal = {
  draft: string;
  remainingMs: number;
  live: boolean;
  warning: string;
  missingWeather: boolean;
  holiday: string | null;
  group: Group;
} & ({ mode: "manual"; choices: ManualPlace[] } | { mode: "agent"; choices: Candidate[] });
type Review = {
  stops: Stop[];
  report: Report;
  confirmed: boolean;
  warning: string;
  shortened?: boolean;
};
type ViewMode = "plan" | "calendar";
type ModalKind = "" | "group" | "join";
type BusyAction =
  | ""
  | "load"
  | "join"
  | "refresh"
  | "home"
  | "profile"
  | "manual-options"
  | "suggest"
  | "confirm"
  | "reorder"
  | "review"
  | "save";
type FieldErrors = Partial<Record<"date" | "time" | "origin" | "budget", string>>;

const tags = {
  food: "Ẩm thực",
  cafe: "Cà phê",
  culture: "Văn hoá",
  history: "Lịch sử",
  nature: "Thiên nhiên",
  art: "Nghệ thuật",
  photography: "Chụp ảnh",
  shopping: "Mua sắm",
  nightlife: "Về đêm",
};
const messages: Record<string, string> = {
  FULL: "Nhóm đã đủ 12 thành viên.",
  CAP: "Chi phí vượt hạn mức thấp nhất của nhóm.",
  CAP_INPUT: "Hạn mức phải là số nguyên từ 1 đến 1.000.000.000 đồng hoặc để trống.",
  TOTAL: "Chi phí vượt tổng ngân sách.",
  RAIN: "Điểm ngoài trời có xác suất mưa trên 60%.",
  FORECAST: "Chưa có dự báo. Hãy chọn điểm trong nhà.",
  HOURS: "Giờ ghé không phù hợp với giờ mở cửa hoặc khung giờ chuyến đi.",
  ORDER: "Đã giữ thứ tự cũ. Thử đổi vị trí khác hoặc rút ngắn thời gian ghé.",
  MANUAL_ORDER:
    "Không đủ thời gian ghé theo thứ tự này. Bỏ bớt điểm hoặc chọn lại theo thứ tự khác.",
  UNAVAILABLE: "Không có điểm mở cửa phù hợp với thời tiết và giờ đi. Thử khung giờ khác.",
  TRAVEL: "Không đủ thời gian di chuyển.",
  PIN: "Không xếp được tất cả điểm đã ghim. Hãy thử ít điểm hơn.",
  MODEL: "Groq chưa trả được kết quả.",
  TIME: "Đã hết 90 giây tạo lịch.",
  TOOLS: "Không đủ lượt kiểm tra trong giới hạn 12 lần gọi công cụ.",
  REPAIRS: "Kết quả vẫn chưa hợp lệ sau 2 lần sửa.",
  ITEM: "Vui lòng kiểm tra món hoặc vé của từng người.",
  PLACE: "Không tìm thấy địa điểm đã chọn.",
  REMOVED: "Lịch có điểm đã bỏ qua hoặc không có trong danh sách gợi ý.",
  CONFIRM: "Hãy tạo lại gợi ý và xác nhận địa điểm trước khi lưu.",
  CHANGED: "Nhóm đã thay đổi. Vui lòng tạo lại gợi ý.",
  FEW: "Không đủ 8 điểm phù hợp. Thử mở rộng khung giờ hoặc điều chỉnh ngân sách.",
  INPUT: "Kiểm tra ngày đi, khung giờ và ngân sách.",
  EMPTY: "Chọn ít nhất một điểm.",
  INVITE: "Mã nhóm hoặc liên kết mời không hợp lệ.",
  SESSION: "Phiên đã hết hạn. Hãy tải lại trang.",
  UNVERIFIED: "Hãy xác thực email trước khi lập lịch hoặc tham gia nhóm.",
  SCHEMA: "Kiểm tra lại thời gian và các món đã chọn.",
  PRIVATE: "Bản nháp không còn khả dụng. Hãy tìm lại gợi ý.",
  SELECTION: "Không thể xác nhận lựa chọn. Hãy thử lại.",
};
const explain = (errors: string[]) => errors.map((code) => messages[code] ?? code).join(" ");
const money = (v: number) => `${v.toLocaleString("vi-VN")} đ`;

function parseRoomCode(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const hashMatch = /#join=([^&\s]+)/i.exec(trimmed);
  if (hashMatch?.[1]) return hashMatch[1];
  const queryMatch = /[?&]invite=([^&\s]+)/i.exec(trimmed);
  if (queryMatch?.[1]) return queryMatch[1];
  return trimmed;
}

async function api<T>(action: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`/planner/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (response.status === 401 || result.errors?.includes("UNVERIFIED"))
    window.dispatchEvent(new Event("atp-expired"));
  if (!response.ok) throw new Error(explain(result.errors ?? ["Không thể xử lý yêu cầu."]));
  return result;
}

export function PlanFlow({
  draft,
  onDraftChange,
  places,
  namePrefix,
  draftSaved,
}: {
  draftSaved: boolean;
  namePrefix: string;
  draft: DraftForm;
  onDraftChange: (next: DraftForm) => void;
  places: Location[];
}) {
  const [view, setView] = useState<ViewMode>("plan");
  const [modal, setModal] = useState<ModalKind>("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [group, setGroup] = useState<Group>();
  const [cap, setCap] = useState("");
  const invalidCap =
    cap !== "" && (!/^\d+$/.test(cap) || Number(cap) < 1 || Number(cap) > 1_000_000_000);
  const [interests, setInterests] = useState<string[]>([]);
  const [invite, setInvite] = useState("");
  const [copied, setCopied] = useState<"" | "code" | "link">("");
  const [roomInput, setRoomInput] = useState("");
  const [manual, setManual] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [proposal, setProposal] = useState<Proposal>();
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [pins, setPins] = useState<string[]>([]);
  const [remove, setRemove] = useState<string[]>([]);
  const [review, setReview] = useState<Review>();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const dateRef = useRef<HTMLInputElement>(null);
  const startTimeRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const originRef = useRef<HTMLInputElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (modal && !el.open) el.showModal();
    else if (!modal && el.open) el.close();
  }, [modal]);

  useEffect(() => {
    if (!proposal || proposal.mode === "manual" || proposal.warning || review) return;
    const deadline = Date.now() + proposal.remainingMs;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(seconds);
      if (!seconds) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [proposal, review]);

  const [dirty, setDirty] = useState(false);
  const [busyAction, setBusyAction] = useState<BusyAction>("");
  const busy = busyAction !== "";
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [calendarDate, setCalendarDate] = useState<string>();
  const [shared, setShared] = useState<SavedPlan>();
  const start = useRef<HTMLDivElement>(null);

  function focusTop() {
    requestAnimationFrame(() => start.current?.scrollIntoView({ block: "start" }));
  }

  async function perform(action: Exclude<BusyAction, "">, fn: () => Promise<void>) {
    setBusyAction(action);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof SyntaxError || e instanceof TypeError)
          ? e.message
          : "Chưa kết nối được máy chủ. Kiểm tra API rồi thử lại.",
      );
    } finally {
      setBusyAction("");
    }
  }

  const restore = useCallback(
    (value: Group) => {
      const saved = value.saved.map((plan) => {
        try {
          const name = window.localStorage.getItem(namePrefix + plan.draft);
          if (name) return { ...plan, name: name.slice(0, 120) };
        } catch {
          // A saved schedule is still available if local titles are blocked.
        }
        return plan;
      });
      setGroup({ ...value, saved });
      const me = value.members.find((m) => m.member === value.member);
      setInterests(me?.interests ?? []);
      setCap(me?.cap?.toString() ?? "");
      setInvite(`${window.location.origin}/chuyen-di#join=${value.invite}`);
    },
    [namePrefix],
  );

  const [joining, setJoining] = useState("");
  function dismissInvite() {
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    setJoining("");
  }

  async function loadGroup() {
    restore(await api<Group>("state"));
  }

  useEffect(() => {
    const code = new URLSearchParams(window.location.hash.slice(1)).get("join");
    if (code) {
      setJoining(code);
      return;
    }
    let active = true;
    const initial = window.setTimeout(() => {
      api<Group>("state")
        .then((value) => {
          if (active) restore(value);
        })
        .catch(() => {
          if (active) setError("Chưa tải được thông tin nhóm. Vui lòng thử lại.");
        });
    }, 0);
    return () => {
      window.clearTimeout(initial);
      active = false;
    };
  }, [restore]);

  const owner = Boolean(group && group.members[0]?.member === group.member);

  const numericBudget = /^\d+$/.test(draft.budget) ? Number(draft.budget) : 0;
  const requested = draft.stopCount && draft.stopCount !== "auto" ? Number(draft.stopCount) : null;
  const pinLimit = Math.min(requested ?? MAX_STOPS, proposal?.choices.length ?? MAX_STOPS);
  const members = group?.members;
  const [estimate, setEstimate] = useState<Awaited<ReturnType<typeof budgetPreview>>>(null);
  useEffect(() => {
    setEstimate(null);
    if (!members || !owner || proposal || view !== "plan") return;
    let active = true;
    const timer = window.setTimeout(() => {
      budgetPreview(
        numericBudget,
        members.map((m) => m.cap),
      )
        .then((result) => {
          if (active) setEstimate(result);
        })
        .catch(() => {
          if (active) setEstimate(null);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [members, numericBudget, owner, proposal, view]);

  function setDraftField<K extends keyof DraftForm>(key: K, value: DraftForm[K]) {
    onDraftChange({ ...draft, [key]: value });
    setError("");
    setFieldErrors((current) => {
      if (key === "start" || key === "end") {
        if (!current.time) return current;
        const { time: _, ...rest } = current;
        return rest;
      }
      if (!current[key as keyof FieldErrors]) return current;
      const copy = { ...current };
      delete copy[key as keyof FieldErrors];
      return copy;
    });
  }

  function reset() {
    setCalendarDate(undefined);
    setSecondsLeft(0);
    setReview(undefined);
    setProposal(undefined);
    setSelected([]);
    setShared(undefined);
    setPins([]);
    setRemove([]);
    setDirty(false);
    setFieldErrors({});
    setNotice("");
    setError("");
    focusTop();
  }

  function openModal(next: ModalKind) {
    setError("");
    setNotice("");
    setModal(next);
  }

  function closeModal() {
    if (busy) return;
    setRoomInput("");
    if (group) {
      const me = group.members.find((m) => m.member === group.member);
      setInterests(me?.interests ?? []);
      setCap(me?.cap?.toString() ?? "");
    }
    setError("");
    setNotice("");
    setModal("");
  }

  function copyValue(kind: "code" | "link", text: string) {
    if (!text) return;
    if (!navigator.clipboard) {
      setNotice("Không thể sao chép. Hãy chọn mã nhóm.");
      return;
    }
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(kind);
        window.setTimeout(() => setCopied(""), 1800);
      })
      .catch(() => {
        setNotice("Hãy chọn mã và sao chép thủ công.");
      });
  }

  async function profile(session: Group) {
    const updated = await api<Group>("cap", {
      member: session.member,
      cap: cap ? Number(cap) : null,
      interests,
    });
    restore(updated);
  }

  async function suggest() {
    const nextErrors: FieldErrors = {};
    const origin = places.find((p) => p.id === draft.origin || p.name === draft.origin);
    if (!draft.date) nextErrors.date = "Chọn ngày dự kiến đi.";
    if (!draft.start || !draft.end || draft.start >= draft.end)
      nextErrors.time = "Giờ kết thúc phải sau giờ bắt đầu.";
    if (!origin) nextErrors.origin = "Chọn một địa điểm xuất phát từ danh sách.";
    if (!numericBudget || numericBudget < 1 || numericBudget > 1_000_000_000)
      nextErrors.budget = "Nhập từ 1 đến 1.000.000.000 đ.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const firstRef = nextErrors.date
        ? dateRef
        : nextErrors.time
          ? draft.start
            ? timeRef
            : startTimeRef
          : nextErrors.origin
            ? originRef
            : budgetRef;
      firstRef.current?.focus();
      firstRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    setFieldErrors({});
    const result = await api<Proposal>(manual ? "manual" : "propose", {
      cap: cap ? Number(cap) : null,
      date: draft.date,
      start: draft.start,
      end: draft.end,
      budget: numericBudget,
      stopCount: manual ? "auto" : (requested ?? "auto"),
      origin: origin?.id,
      interests,
    });
    restore(result.group);
    setSecondsLeft(Math.ceil(result.remainingMs / 1000));
    setProposal(result);
    focusTop();
  }

  function update(index: number, patch: Partial<Stop>) {
    if (!review) return;
    setReview({
      ...review,
      stops: review.stops.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    });
    setDirty(true);
    setError("");
  }

  async function moveStop(from: number, to: number) {
    if (!proposal || !review?.confirmed || busy) return;
    const stops = [...review.stops];
    const [moved] = stops.splice(from, 1);
    if (!moved) return;
    stops.splice(to, 0, moved);
    setError("");
    setBusyAction("reorder");
    try {
      const result = await api<Pick<Review, "stops" | "report">>("review", {
        draft: proposal.draft,
        stops,
        reorder: true,
      });
      setReview({ ...review, stops: result.stops, report: result.report });
      setDirty(false);
    } finally {
      setBusyAction("");
    }
  }

  function handlePlanDate(isoDate: string) {
    onDraftChange({ ...draft, date: isoDate });
    reset();
    setView("plan");
  }

  const details = { draft: proposal?.draft, stops: review?.stops };
  const expired = proposal?.mode === "agent" && !review && secondsLeft === 0;
  const warning = proposal?.warning || review?.warning || (expired ? "TIME" : "");
  const reasons = review?.report.errors.filter((code) => code !== warning) ?? [];
  const currentStep = shared || review ? 2 : proposal ? 1 : 0;

  if (joining) {
    return (
      <div ref={start} className="flow">
        <section className="trip-form single-column">
          <h2>Lời mời tham gia nhóm</h2>
          <p>
            Phiên hiện tại sẽ chuyển sang nhóm được mời để bạn đặt hạn mức cá nhân và xem lịch trình
            đã lưu.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button
              type="button"
              className="button button-dark"
              disabled={busy}
              onClick={() =>
                perform("join", async () => {
                  restore(await api<Group>("session", { invite: joining }));
                  dismissInvite();
                  openModal("group");
                })
              }
            >
              {busyAction === "join" && <span className="spinner" aria-hidden="true" />}
              <Icon name="enter" />
              {busyAction === "join" ? "Đang vào…" : "Tham gia nhóm"}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                dismissInvite();
                perform("load", loadGroup);
              }}
            >
              Hủy
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (!group) {
    return (
      <div ref={start} className="flow">
        <section className="trip-form single-column">
          <h2>Nhóm của bạn</h2>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <div className="actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => perform("load", loadGroup)}
                >
                  {busyAction === "load" && <span className="spinner" aria-hidden="true" />}
                  {busyAction === "load" ? "Đang tải lại…" : "Thử lại"}
                </button>
              </div>
            </>
          ) : (
            <output className="loading-line">
              <span className="spinner spinner-md" aria-hidden="true" />
              Đang tải nhóm…
            </output>
          )}
        </section>
      </div>
    );
  }

  const stepper = (
    <ol className="card-stepper" aria-label="Tiến trình lập lịch">
      {["Thông tin", "Chọn điểm", "Xem & lưu"].map((label, i) => (
        <li
          key={label}
          aria-current={i === currentStep ? "step" : undefined}
          data-done={i < currentStep || undefined}
        >
          <span className="step-num">{i + 1}</span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <div ref={start} className="flow">
      <div className="workspace-bar">
        <fieldset className="mode-switch" aria-label="Chế độ xem">
          <button
            type="button"
            aria-pressed={view === "plan"}
            className="mode-pill"
            disabled={busy}
            onClick={() => {
              setView("plan");
              setError("");
            }}
          >
            <Icon name="sparkles" />
            <span>Lập lịch</span>
            {proposal && !shared && <span className="tab-dot" aria-hidden="true" />}
          </button>
          <button
            type="button"
            aria-pressed={view === "calendar"}
            className="mode-pill"
            disabled={busy}
            onClick={() => {
              setView("calendar");
              setError("");
            }}
          >
            <Icon name="calendar" />
            <span>Lịch đã lưu</span>
            <span className="pill-count">{group.saved.length}</span>
          </button>
        </fieldset>

        <div className="room-toolbar">
          <button
            type="button"
            className="tool-chip"
            title={owner ? "Nhóm của bạn" : "Nhóm hiện tại"}
            aria-label={`${owner ? "Nhóm của bạn" : "Nhóm hiện tại"}, ${group.members.length} người`}
            aria-haspopup="dialog"
            disabled={busy}
            onClick={() => openModal("group")}
          >
            <Icon name="users" />
            <span>{owner ? "Nhóm của bạn" : "Nhóm hiện tại"}</span>
            <strong className="pill-count">{group.members.length}</strong>
          </button>
          <button
            type="button"
            className="tool-chip tool-chip-accent"
            title="Vào nhóm"
            aria-label="Vào nhóm"
            aria-haspopup="dialog"
            disabled={busy}
            onClick={() => openModal("join")}
          >
            <Icon name="enter" />
            <span>Vào nhóm</span>
          </button>
          {!owner && (
            <button
              type="button"
              className="tool-icon-btn"
              title="Về nhóm của tôi"
              aria-label="Về nhóm của tôi"
              disabled={busy}
              onClick={() =>
                perform("home", async () => {
                  restore(await api<Group>("home"));
                  reset();
                })
              }
            >
              {busyAction === "home" ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <Icon name="home" />
              )}
            </button>
          )}
        </div>
      </div>

      {view === "calendar" ? (
        <SavedCalendar
          key={group.member}
          initialSelection={calendarDate}
          saved={group.saved}
          places={places}
          owner={owner}
          onPlanDate={handlePlanDate}
        />
      ) : shared ? (
        <section className="trip-form single-column">
          {stepper}
          <h2>Đã lưu lịch trình</h2>
          <p>Đã chia sẻ với nhóm.</p>
          <article className="saved">
            <div className="saved-head">
              <div>
                <h3>{shared.name || shared.date.split("-").reverse().join("/")}</h3>
                {shared.name && <small>{shared.date.split("-").reverse().join("/")}</small>}
              </div>
              <strong>{money(shared.total)}</strong>
            </div>
            <SavedStops plan={shared} places={places} />
            <small>
              {shared.perPerson.map((v, i) => `Người ${i + 1}: ${money(v)}`).join(" · ")}
            </small>
          </article>
          <div className="actions">
            <button
              type="button"
              className="button button-dark"
              onClick={() => {
                reset();
                setCalendarDate(shared.date);
                setView("calendar");
              }}
            >
              <Icon name="calendar" /> Xem trên lịch
            </button>
            <button type="button" className="button secondary" onClick={reset}>
              <Icon name="plus" /> Lập chuyến khác
            </button>
          </div>
        </section>
      ) : !proposal ? (
        !owner ? (
          <section className="trip-form single-column">
            <h2>Bạn là thành viên</h2>
            <p>Đặt hạn mức và sở thích để chủ nhóm lên lịch cho bạn.</p>
            <div className="actions">
              <button
                type="button"
                className="button button-dark"
                onClick={() => openModal("group")}
              >
                <Icon name="users" /> Hạn mức &amp; sở thích
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setView("calendar")}
              >
                <Icon name="calendar" /> Lịch đã lưu ({group.saved.length})
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() =>
                  perform("home", async () => {
                    restore(await api<Group>("home"));
                    reset();
                  })
                }
              >
                {busyAction === "home" ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <Icon name="home" />
                )}
                Về nhóm của tôi
              </button>
            </div>
          </section>
        ) : (
          <section className="trip-form single-column" aria-busy={busyAction === "suggest"}>
            {stepper}

            <div className="group-strip">
              <span className="group-strip-meta">
                <Icon name="users" />
                <span>
                  <strong>{group.members.length}</strong> người
                  {estimate?.ceiling != null ? ` · Trần ${money(estimate.ceiling)}/người` : ""}
                </span>
              </span>
              <div className="strip-actions">
                <button
                  type="button"
                  className="icon-inline-btn"
                  disabled={busy}
                  aria-label={copied === "link" ? "Đã chép" : "Sao chép liên kết mời"}
                  title="Sao chép liên kết mời"
                  onClick={() => copyValue("link", invite)}
                >
                  <Icon name={copied === "link" ? "check" : "link"} />
                  <span>{copied === "link" ? "Đã chép" : "Mời"}</span>
                </button>
                <button
                  type="button"
                  className="icon-inline-btn"
                  disabled={busy}
                  aria-label="Hạn mức và sở thích"
                  title="Hạn mức và sở thích"
                  onClick={() => openModal("group")}
                >
                  <Icon name="sliders" />
                  <span>Hạn mức &amp; sở thích</span>
                </button>
              </div>
            </div>

            <fieldset className="plan-fields" disabled={busy}>
              <label>
                Tên chuyến đi (tùy chọn)
                <input
                  type="text"
                  maxLength={120}
                  value={draft.name}
                  placeholder="VD: Cuối tuần Quận 1"
                  onChange={(e) => setDraftField("name", e.target.value)}
                />
              </label>

              <div className="field-group">
                <label>
                  Ngày đi
                  <input
                    ref={dateRef}
                    type="date"
                    value={draft.date}
                    aria-invalid={Boolean(fieldErrors.date)}
                    aria-describedby={fieldErrors.date ? "err-date" : undefined}
                    onChange={(e) => setDraftField("date", e.target.value)}
                  />
                </label>
                {fieldErrors.date && (
                  <span id="err-date" className="field-error">
                    {fieldErrors.date}
                  </span>
                )}
              </div>

              <div className="field-group">
                <div className="form-pair">
                  <label>
                    Giờ bắt đầu
                    <input
                      type="time"
                      ref={startTimeRef}
                      aria-describedby={fieldErrors.time ? "err-time" : undefined}
                      value={draft.start}
                      aria-invalid={Boolean(fieldErrors.time)}
                      onChange={(e) => setDraftField("start", e.target.value)}
                    />
                  </label>
                  <label>
                    Giờ kết thúc
                    <input
                      ref={timeRef}
                      type="time"
                      value={draft.end}
                      aria-invalid={Boolean(fieldErrors.time)}
                      aria-describedby={fieldErrors.time ? "err-time" : undefined}
                      onChange={(e) => setDraftField("end", e.target.value)}
                    />
                  </label>
                </div>
                {fieldErrors.time && (
                  <span id="err-time" className="field-error">
                    {fieldErrors.time}
                  </span>
                )}
              </div>

              <fieldset className="stop-count" aria-label="Cách lập lịch">
                <span className="field-label">Cách lập lịch</span>
                <div className="count-controls">
                  <button
                    type="button"
                    className="count-auto"
                    aria-pressed={!manual}
                    onClick={() => setManual(false)}
                  >
                    <Icon name="sparkles" />
                    Gợi ý
                  </button>
                  <button
                    type="button"
                    className="count-auto"
                    aria-pressed={manual}
                    onClick={() => setManual(true)}
                  >
                    <Icon name="plus" />
                    Thủ công
                  </button>
                </div>
              </fieldset>
              {manual ? (
                <p className="selection-hint">
                  Tự chọn điểm đến và món cho từng người, không dùng AI.
                </p>
              ) : (
                <fieldset className="stop-count" aria-label="Số địa điểm">
                  <span className="field-label">Số địa điểm</span>
                  <div className="count-controls">
                    <button
                      type="button"
                      className="count-auto"
                      aria-pressed={requested === null}
                      onClick={() => setDraftField("stopCount", "auto")}
                    >
                      <Icon name="sparkles" /> Tự động
                    </button>
                    <div className="count-stepper" data-manual={requested !== null}>
                      <button
                        type="button"
                        aria-label="Giảm số địa điểm"
                        disabled={requested === null || requested === 1}
                        onClick={() => setDraftField("stopCount", String((requested ?? 1) - 1))}
                      >
                        <Icon name="minus" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={String(MAX_STOPS).length}
                        aria-label={`Số địa điểm từ 1 đến ${MAX_STOPS}`}
                        title={`Chọn từ 1 đến ${MAX_STOPS} địa điểm`}
                        placeholder={`1–${MAX_STOPS}`}
                        value={requested ?? ""}
                        onFocus={(event) => event.currentTarget.select()}
                        onKeyDown={(event) => {
                          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                            event.preventDefault();
                            const next = (requested ?? 0) + (event.key === "ArrowUp" ? 1 : -1);
                            if (next >= 1 && next <= MAX_STOPS)
                              setDraftField("stopCount", String(next));
                          }
                        }}
                        onChange={(event) => {
                          const value = event.currentTarget.value;
                          if (!value) setDraftField("stopCount", "auto");
                          else if (/^[1-9]\d*$/.test(value) && Number(value) <= MAX_STOPS)
                            setDraftField("stopCount", value);
                        }}
                      />
                      <button
                        type="button"
                        aria-label="Tăng số địa điểm"
                        disabled={requested === MAX_STOPS}
                        onClick={() => setDraftField("stopCount", String((requested ?? 0) + 1))}
                      >
                        <Icon name="plus" />
                      </button>
                    </div>
                  </div>
                </fieldset>
              )}

              <div className="field-group">
                <label htmlFor="trip-origin">Điểm xuất phát</label>
                <OriginPicker
                  places={places}
                  value={draft.origin}
                  inputRef={originRef}
                  invalid={Boolean(fieldErrors.origin)}
                  describedBy={fieldErrors.origin ? "err-origin" : undefined}
                  onChange={(id) => setDraftField("origin", id)}
                />
                {fieldErrors.origin && (
                  <span id="err-origin" className="field-error">
                    {fieldErrors.origin}
                  </span>
                )}
              </div>

              <div className="field-group">
                <label htmlFor="plan-budget">
                  Ngân sách nhóm (đ)
                  <AmountInput
                    id="plan-budget"
                    ref={budgetRef}
                    value={draft.budget}
                    placeholder="1.600.000"
                    aria-invalid={Boolean(fieldErrors.budget)}
                    aria-describedby={fieldErrors.budget ? "err-budget" : "budget-hint"}
                    onChange={(digits) => setDraftField("budget", digits)}
                  />
                </label>
                {fieldErrors.budget ? (
                  <span id="err-budget" className="field-error">
                    {fieldErrors.budget}
                  </span>
                ) : (
                  <small id="budget-hint" className="tabular">
                    {estimate?.share != null
                      ? `Chia đều ≈ ${money(estimate.share)}/người.${estimate.lowest !== null ? ` Hạn mức thấp nhất: ${money(estimate.lowest)}.` : ""}`
                      : "Chia đều theo nhóm, tối đa bằng hạn mức thấp nhất."}
                  </small>
                )}
              </div>
            </fieldset>
            {busyAction === "suggest" && (
              <output className="loading-banner">
                <span className="spinner" aria-hidden="true" />
                <span>Đang kiểm tra giờ mở cửa và thời tiết…</span>
              </output>
            )}

            {error && !modal && <p role="alert">{error}</p>}

            <div className="form-foot">
              <button
                type="button"
                className="button button-dark"
                disabled={busy || invalidCap}
                onClick={() => perform("suggest", suggest)}
              >
                <Icon name={manual ? "plus" : "sparkles"} />
                {manual
                  ? busyAction === "suggest"
                    ? "Đang tải địa điểm…"
                    : "Tự chọn địa điểm"
                  : busyAction === "suggest"
                    ? "Đang tìm gợi ý…"
                    : "Tìm gợi ý"}
              </button>
              {notice && !modal && <output>{notice}</output>}
              <small>{draftSaved ? "Đã lưu nháp" : "Chưa lưu nháp"}</small>
            </div>
          </section>
        )
      ) : (
        <section className="trip-form wide">
          {stepper}
          <div className="member proposal-heading">
            <h2>{draft.name || "Một ngày ở Sài Gòn"}</h2>
            <button
              type="button"
              disabled={busy}
              className="tool-icon-btn"
              aria-label="Làm lại"
              title="Làm lại"
              onClick={reset}
            >
              <Icon name="refresh" />
            </button>
          </div>
          <p className="proposal-meta">
            {draft.date.split("-").reverse().join("/")} · {draft.start} –{" "}
            {review?.stops.at(-1)?.end || draft.end} · {money(Number(draft.budget))} ·{" "}
            {review
              ? `${review.stops.length} điểm`
              : proposal.mode === "manual"
                ? `${selected.length} điểm`
                : requested
                  ? `${requested} điểm`
                  : "Tự động"}{" "}
            · {proposal.mode === "manual" ? "Thủ công" : proposal.live ? "Groq AI" : "Gợi ý có sẵn"}
          </p>
          {proposal.holiday && (
            <p className="inline-note">
              {proposal.holiday} · Lịch dùng giờ mở cửa theo thứ khi chưa có thông tin riêng. Bạn
              nên kiểm tra lại giờ mở cửa trước khi đi.
            </p>
          )}
          {proposal.missingWeather && (
            <p className="inline-note">Không tải được dự báo. Chỉ hiển thị địa điểm trong nhà.</p>
          )}
          {warning && (
            <p role="alert">
              {proposal.warning && "Đây là danh sách dự phòng. "}
              {explain([warning])} Không thể lưu bản nháp này. Chọn “Làm lại” để thử lại.
            </p>
          )}
          {!review ? (
            proposal.mode === "manual" ? (
              <>
                {notice && !modal && <output className="inline-note">{notice}</output>}
                <ManualPicker
                  choices={proposal.choices}
                  selected={selected}
                  busy={busy}
                  confirming={busyAction === "confirm"}
                  error={modal ? "" : error}
                  onChange={(ids) => {
                    setSelected(ids);
                    setError("");
                  }}
                  onConfirm={() =>
                    perform("confirm", async () => {
                      setReview(
                        await api<Review>("confirm", { draft: proposal.draft, places: selected }),
                      );
                      setDirty(false);
                      focusTop();
                    })
                  }
                />
              </>
            ) : (
              <>
                <p className="selection-hint">
                  Ghim tối đa {pinLimit} điểm hoặc bỏ qua điểm không thích.
                </p>
                <div className="selection-panel">
                  <div className="candidate-list">
                    {proposal.choices.map((c) => {
                      const pinned = pins.includes(c.id);
                      const skipped = remove.includes(c.id);
                      return (
                        <div key={c.id} className="candidate" data-skip={skipped} data-pin={pinned}>
                          <div className="candidate-info">
                            <a
                              href={`/dia-diem/${c.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="candidate-name"
                            >
                              <strong>{c.name}</strong>
                            </a>
                            <small>
                              {
                                (
                                  {
                                    morning: "Buổi sáng",
                                    afternoon: "Buổi chiều",
                                    evening: "Buổi tối",
                                  } as Record<string, string>
                                )[c.period]
                              }
                              {c.district ? ` · ${c.district}` : ""} · {c.reason} ·{" "}
                              {c.ratings.join(" / ")} điểm
                            </small>
                          </div>
                          <div className="candidate-actions">
                            <button
                              type="button"
                              className="pin-btn"
                              aria-label={`${pinned ? "Bỏ ghim" : "Ghim"} ${c.name}`}
                              disabled={
                                busy || !!warning || skipped || (!pinned && pins.length >= pinLimit)
                              }
                              aria-pressed={pinned}
                              onClick={() =>
                                setPins(pinned ? pins.filter((k) => k !== c.id) : [...pins, c.id])
                              }
                            >
                              <Icon name={pinned ? "check" : "bookmark"} />
                              {pinned ? "Đã ghim" : "Ghim"}
                            </button>
                            <button
                              type="button"
                              className="skip-btn"
                              aria-label={`${skipped ? "Hoàn tác" : "Bỏ qua"} ${c.name}`}
                              disabled={busy || !!warning || pinned}
                              aria-pressed={skipped}
                              onClick={() =>
                                setRemove(
                                  skipped ? remove.filter((k) => k !== c.id) : [...remove, c.id],
                                )
                              }
                            >
                              <Icon name={skipped ? "undo" : "minus"} />
                              {skipped ? "Hoàn tác" : "Bỏ qua"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="selection-bar">
                    {error && !modal && <p role="alert">{error}</p>}
                    <div className="selection-controls">
                      {warning ? (
                        <span>{expired ? "Hết giờ" : "Gợi ý dự phòng"}</span>
                      ) : busyAction === "confirm" ? (
                        <output className="loading-line">Đang xếp lịch…</output>
                      ) : (
                        <div className="timer-line" data-low={secondsLeft <= 25}>
                          <span role="timer" aria-label={`Còn ${secondsLeft} giây`}>
                            <Icon name="clock" />
                            {secondsLeft}s
                          </span>
                          <span aria-label={`Đã ghim ${pins.length} trên ${pinLimit}`}>
                            <Icon name="bookmark" />
                            {pins.length}/{pinLimit}
                          </span>
                          {remove.length > 0 && (
                            <span aria-label={`Đã bỏ qua ${remove.length}`}>
                              <Icon name="minus" />
                              {remove.length}
                            </span>
                          )}
                        </div>
                      )}
                      {warning ? (
                        <button
                          type="button"
                          className="button secondary"
                          disabled={busy}
                          onClick={reset}
                        >
                          <Icon name="refresh" /> Làm lại
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="button button-dark"
                          aria-label="Xác nhận địa điểm"
                          disabled={busy || remove.length === proposal.choices.length}
                          onClick={() =>
                            perform("confirm", async () => {
                              setReview(
                                await api<Review>("confirm", {
                                  draft: proposal.draft,
                                  pins,
                                  remove,
                                }),
                              );
                              focusTop();
                            })
                          }
                        >
                          {busyAction === "confirm" ? (
                            <span className="spinner" aria-hidden="true" />
                          ) : (
                            <Icon name="check" />
                          )}
                          Xác nhận
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )
          ) : (
            <>
              {warning && review.stops.length === 0 && (
                <section className="fallback-picks">
                  <h3>Địa điểm bạn đã chọn</h3>
                  <p>Chưa có lịch trình được kiểm tra. Danh sách này chỉ bạn xem được.</p>
                  <ul>
                    {proposal.choices
                      .filter((choice) => !remove.includes(choice.id))
                      .map((choice) => (
                        <li key={choice.id}>
                          {choice.name}
                          {pins.includes(choice.id) ? " · Đã ghim" : ""}
                        </li>
                      ))}
                  </ul>
                </section>
              )}
              {review.shortened && (
                <p className="inline-note">
                  Thời gian ghé đã được rút ngắn để vừa khung giờ. Hãy kiểm tra từng điểm trước khi
                  lưu.
                </p>
              )}
              {proposal.mode === "manual" && (
                <div className="actions">
                  <button
                    type="button"
                    className="link-btn"
                    disabled={busy}
                    onClick={() =>
                      perform("manual-options", async () => {
                        const options = await api<{
                          choices: ManualPlace[];
                          missingWeather: boolean;
                        }>("manual-options", { draft: proposal.draft });
                        const available = new Set(options.choices.map((p) => p.id));
                        const kept = review.stops
                          .map((stop) => stop.id)
                          .filter((id) => available.has(id));
                        if (!options.choices.length) throw new Error(messages.UNAVAILABLE);
                        if (kept.length !== review.stops.length)
                          setNotice(
                            "Đã bỏ điểm không còn khung giờ phù hợp với dự báo mới. Vui lòng kiểm tra lại lộ trình.",
                          );
                        setProposal({ ...proposal, ...options });
                        setSelected(kept);
                        setReview(undefined);
                        focusTop();
                      })
                    }
                  >
                    {busyAction === "manual-options"
                      ? "Đang cập nhật địa điểm…"
                      : "Chọn lại địa điểm (đặt lại giờ và món)"}
                  </button>
                </div>
              )}
              {proposal.mode === "agent" &&
                review.confirmed &&
                requested !== null &&
                review.stops.length < requested && (
                  <p className="inline-note">
                    Xếp được {review.stops.length}/{requested} điểm.{" "}
                    {proposal.choices.length - remove.length < requested
                      ? "Không đủ điểm phù hợp sau khi lọc."
                      : "Thử đổi điểm, mở rộng giờ đi hoặc tăng ngân sách."}
                  </p>
                )}
              <StopList
                rows={review.stops.map((s) => ({
                  id: s.id,
                  start: s.start,
                  end: s.end,
                  name: proposal.choices.find((p) => p.id === s.id)?.name ?? s.id,
                }))}
                editable={review.confirmed && !warning}
                busy={busy}
                onMove={moveStop}
                onTimeChange={update}
                leg={(i) =>
                  !dirty && (
                    <LegTime
                      previous={review.stops[i - 1]?.end ?? draft.start}
                      start={review.stops[i]?.start ?? draft.start}
                      travel={review.report.legs[i]}
                    />
                  )
                }
              >
                {(i) => {
                  const s = review.stops[i];
                  if (!s) return null;
                  const c = proposal.choices.find((p) => p.id === s.id);
                  return (
                    <div className="stop-items" data-single={s.items.length === 1}>
                      {s.items.map((item, j) => (
                        <div className="field-group" key={group?.members[j]?.member}>
                          {s.items.length > 1 && <span className="field-label">Người {j + 1}</span>}
                          <NordicSelect
                            variant="compact"
                            ariaLabel={`Món của Người ${j + 1} tại ${c?.name ?? s.id}`}
                            disabled={busy || !review.confirmed}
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
              {dirty ? (
                <>
                  {error && !modal && <p role="alert">{error}</p>}
                  <div className="actions">
                    <button
                      type="button"
                      disabled={busy}
                      className="button button-dark"
                      onClick={() =>
                        perform("review", async () => {
                          const report = await api<Report>("review", details);
                          setReview({ ...review, report });
                          setDirty(false);
                        })
                      }
                    >
                      {busyAction === "review" ? (
                        <span className="spinner" aria-hidden="true" />
                      ) : (
                        <Icon name="refresh" />
                      )}
                      {busyAction === "review" ? "Đang kiểm tra…" : "Kiểm tra lại"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {review.stops.length > 0 && (
                    <div className="total">
                      <div className="total-head">
                        <h3>Tổng dự kiến</h3>
                        <strong>
                          {money(review.report.total)}
                          {draft.budget ? ` / ${money(Number(draft.budget))}` : ""}
                        </strong>
                      </div>
                      <dl className="total-split">
                        {review.report.perPerson.map((v, i) => (
                          <div key={group?.members[i]?.member}>
                            <dt>Người {i + 1}</dt>
                            <dd>{money(v)}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                  {reasons.length > 0 && <p role="alert">{explain(reasons)}</p>}
                  {error && !modal && <p role="alert">{error}</p>}
                  <p>Nhóm sẽ thấy lịch sau khi bạn lưu.</p>
                  <div className="actions">
                    <button
                      type="button"
                      className="button button-dark"
                      disabled={
                        busy || !review.confirmed || !!warning || !!review.report.errors.length
                      }
                      onClick={() =>
                        perform("save", async () => {
                          const result = await api<SavedPlan>("save", details);
                          const name = draft.name.trim();
                          const saved = name ? { ...result, name } : result;
                          if (name) {
                            try {
                              window.localStorage.setItem(namePrefix + result.draft, name);
                            } catch {
                              // The server already saved the trip. Keep the title in memory.
                            }
                          }
                          setShared(saved);
                          if (group)
                            setGroup({
                              ...group,
                              saved: [
                                ...group.saved.filter((plan) => plan.draft !== saved.draft),
                                saved,
                              ],
                            });
                          focusTop();
                        })
                      }
                    >
                      {busyAction === "save" ? (
                        <span className="spinner" aria-hidden="true" />
                      ) : (
                        <Icon name="bookmark" />
                      )}
                      {busyAction === "save" ? "Đang lưu…" : "Lưu lịch trình"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      )}

      <dialog
        ref={dialogRef}
        className="planner-dialog"
        aria-labelledby="planner-dialog-title"
        onMouseDown={(e) => {
          if (e.target === dialogRef.current && !busy) closeModal();
        }}
        onClose={() => {
          if (modal) closeModal();
        }}
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else closeModal();
        }}
      >
        {modal === "join" && (
          <form
            className="dialog-body"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy || !roomInput.trim()) return;
              perform("join", async () => {
                const code = parseRoomCode(roomInput);
                if (!code) throw new Error(messages.INVITE);
                restore(await api<Group>("session", { invite: code }));
                setRoomInput("");
                reset();
                setModal("group");
                setNotice("Đã tham gia nhóm mới.");
              });
            }}
          >
            <div className="dialog-top">
              <h2 id="planner-dialog-title">Vào nhóm khác</h2>
              <button
                type="button"
                className="dialog-close"
                aria-label="Đóng"
                disabled={busy}
                onClick={closeModal}
              >
                <Icon name="close" />
              </button>
            </div>
            <label>
              Mã nhóm hoặc liên kết mời
              <input
                type="text"
                value={roomInput}
                placeholder="Dán mã hoặc liên kết"
                onChange={(e) => {
                  setRoomInput(e.target.value);
                  setError("");
                }}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="actions">
              <button
                type="submit"
                className="button button-dark"
                disabled={busy || !roomInput.trim()}
              >
                {busyAction === "join" ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <Icon name="enter" />
                )}
                {busyAction === "join" ? "Đang vào…" : "Vào nhóm"}
              </button>
              {!owner && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() =>
                    perform("home", async () => {
                      restore(await api<Group>("home"));
                      reset();
                      setModal("");
                    })
                  }
                >
                  <Icon name="home" /> Nhóm của tôi
                </button>
              )}
            </div>
          </form>
        )}

        {modal === "group" && (
          <div className="dialog-body">
            <div className="dialog-top">
              <h2 id="planner-dialog-title">
                {owner ? "Nhóm của bạn" : "Nhóm đang tham gia"} · {group.members.length} người
              </h2>
              <div className="dialog-top-actions">
                <button
                  type="button"
                  className="dialog-close"
                  title="Cập nhật danh sách"
                  aria-label="Cập nhật danh sách"
                  disabled={busy}
                  onClick={() =>
                    perform("refresh", async () => {
                      restore(await api<Group>("state"));
                      setNotice("Đã cập nhật.");
                    })
                  }
                >
                  {busyAction === "refresh" ? (
                    <span className="spinner" aria-hidden="true" />
                  ) : (
                    <Icon name="refresh" />
                  )}
                </button>
                <button
                  type="button"
                  className="dialog-close"
                  aria-label="Đóng"
                  disabled={busy}
                  onClick={closeModal}
                >
                  <Icon name="close" />
                </button>
              </div>
            </div>

            <div className="member-list">
              {group.members.map((m, i) => (
                <div className="member" key={m.member}>
                  <div className="member-meta">
                    <strong>
                      Người {i + 1}
                      {m.member === group.member ? " (bạn)" : ""}
                    </strong>
                    <small>{i === 0 ? "Chủ nhóm" : "Thành viên"}</small>
                  </div>
                  <span className="tabular">{m.cap ? money(m.cap) : "Theo ngân sách chung"}</span>
                </div>
              ))}
            </div>

            {owner && (
              <div className="room-code-bar">
                <code className="room-code" title="Mã nhóm">
                  {group.invite}
                </code>
                <div className="room-code-btns">
                  <button
                    type="button"
                    className="icon-chip"
                    title="Sao chép mã nhóm"
                    onClick={() => copyValue("code", group.invite)}
                  >
                    <Icon name={copied === "code" ? "check" : "copy"} />
                    <span>{copied === "code" ? "Đã chép" : "Mã"}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-chip"
                    title="Sao chép liên kết mời"
                    onClick={() => copyValue("link", invite)}
                  >
                    <Icon name={copied === "link" ? "check" : "link"} />
                    <span>{copied === "link" ? "Đã chép" : "Liên kết"}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="group-block">
              <label htmlFor="member-cap">
                Hạn mức của bạn (đ)
                <AmountInput
                  id="member-cap"
                  aria-invalid={invalidCap}
                  aria-describedby={invalidCap ? "cap-error" : undefined}
                  value={cap}
                  placeholder="Để trống nếu theo ngân sách chung"
                  onChange={setCap}
                />
              </label>
              {invalidCap && (
                <p role="alert" id="cap-error">
                  {messages.CAP_INPUT}
                </p>
              )}
              <div className="tags-block">
                <span className="field-label">Sở thích</span>
                <div className="tags">
                  {Object.entries(tags).map(([key, label]) => (
                    <button
                      type="button"
                      key={key}
                      aria-pressed={interests.includes(key)}
                      onClick={() =>
                        setInterests(
                          interests.includes(key)
                            ? interests.filter((t) => t !== key)
                            : [...interests, key],
                        )
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {error && <p role="alert">{error}</p>}
            {notice && <output className="inline-notice">{notice}</output>}

            <div className="actions">
              <button
                type="button"
                className="button button-dark"
                disabled={busy || invalidCap}
                onClick={() =>
                  perform("profile", async () => {
                    await profile(group);
                    setNotice("Đã lưu hạn mức và sở thích.");
                  })
                }
              >
                {busyAction === "profile" ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <Icon name="check" />
                )}
                {busyAction === "profile" ? "Đang lưu…" : "Lưu"}
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => openModal("join")}
              >
                <Icon name="enter" /> Vào nhóm khác
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
