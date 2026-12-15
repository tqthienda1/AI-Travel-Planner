"use client";
import { useState, useCallback, useEffect, useRef, type ReactNode } from "react";
export type Location = { id: string; name: string; district: string };
type Form = {
  name: string;
  date: string;
  start: string;
  end: string;
  origin: string;
  budget: string;
};
type Candidate = Location & {
  reason: string;
  ratings: number[];
  period: string;
  menu: { id: string; name: string; price: number }[];
};
type Stop = { id: string; start: string; end: string; items: string[] };
type Report = { errors: string[]; total: number; perPerson: number[]; legs: number[] };
type Saved = { draft: string; date: string; stops: Stop[]; total: number; perPerson: number[] };
type Group = {
  member: string;
  invite: string;
  members: { member: string; cap: number | null; interests: string[] }[];
  saved: Saved[];
  budget?: number;
};
type Proposal = {
  draft: string;
  remainingMs: number;
  choices: Candidate[];
  live: boolean;
  warning: string;
  missingWeather: boolean;
  holiday: string | null;
  group: Group;
};
type Review = { stops: Stop[]; report: Report; confirmed: boolean; warning: string };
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
  INVITE: "Liên kết mời đã hết hiệu lực.",
  SESSION: "Phiên đã hết hạn. Hãy tải lại trang.",
  UNVERIFIED: "Hãy xác thực email trước khi lập lịch hoặc tham gia nhóm.",
  SCHEMA: "Kiểm tra lại thời gian và các món đã chọn.",
  PRIVATE: "Bản nháp không còn khả dụng. Hãy tìm lại gợi ý.",
  SELECTION: "Không thể xác nhận lựa chọn. Hãy thử lại.",
};
const explain = (errors: string[]) => errors.map((code) => messages[code] ?? code).join(" ");
const money = (v: number) => `${v.toLocaleString("vi-VN")} đ`;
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
  places,
  children,
}: { draft: Form; places: Location[]; children: ReactNode }) {
  const [group, setGroup] = useState<Group>();
  const [cap, setCap] = useState("");
  const invalidCap =
    cap !== "" && (!/^\d+$/.test(cap) || Number(cap) < 1 || Number(cap) > 1_000_000_000);
  const [interests, setInterests] = useState<string[]>([]);
  const [invite, setInvite] = useState("");
  const [proposal, setProposal] = useState<Proposal>();
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [pins, setPins] = useState<string[]>([]);
  const [remove, setRemove] = useState<string[]>([]);
  const [review, setReview] = useState<Review>();
  useEffect(() => {
    if (!proposal || proposal.warning || review) return;
    const deadline = Date.now() + proposal.remainingMs;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(seconds);
      if (!seconds) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [proposal, review]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shared, setShared] = useState<Saved>();
  const start = useRef<HTMLDivElement>(null);
  function focus() {
    requestAnimationFrame(() => start.current?.scrollIntoView({ block: "start" }));
  }
  async function perform(fn: () => Promise<void>) {
    setBusy(true);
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
      setBusy(false);
    }
  }
  const restore = useCallback((value: Group) => {
    setGroup(value);
    const me = value.members.find((m) => m.member === value.member);
    setInterests(me?.interests ?? []);
    setCap(me?.cap?.toString() ?? "");
    setInvite(`${window.location.origin}/trips/new#join=${value.invite}`);
  }, []);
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
  const owner = group && group.members[0]?.member === group.member;
  function reset() {
    setReview(undefined);
    setProposal(undefined);
    setShared(undefined);
    setPins([]);
    setRemove([]);
    setDirty(false);
    setNotice("");
    setError("");
    focus();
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
    const origin = places.find((p) => p.id === draft.origin || p.name === draft.origin);
    if (!origin || !draft.date || !draft.budget || draft.start >= draft.end)
      throw new Error("Chọn điểm xuất phát, ngày đi, khung giờ và ngân sách hợp lệ.");
    const result = await api<Proposal>("propose", {
      cap: cap ? Number(cap) : null,
      date: draft.date,
      start: draft.start,
      end: draft.end,
      budget: Number(draft.budget),
      origin: origin.id,
      interests,
    });
    restore(result.group);
    setSecondsLeft(Math.ceil(result.remainingMs / 1000));
    setProposal(result);
    focus();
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
  function summary(saved: Saved) {
    return (
      <section key={saved.draft} className="saved">
        <h3>
          {saved.date.split("-").reverse().join("/")} · {money(saved.total)}
        </h3>
        {saved.stops.map((s) => (
          <p key={s.id}>
            {s.start} – {s.end} · {places.find((p) => p.id === s.id)?.name}
          </p>
        ))}
        <small>{saved.perPerson.map((v, i) => `Người ${i + 1} · ${money(v)}`).join(" / ")}</small>
      </section>
    );
  }
  const details = { draft: proposal?.draft, stops: review?.stops };
  const expired = !!proposal && !review && secondsLeft === 0;
  const warning = proposal?.warning || review?.warning || (expired ? "TIME" : "");
  const reasons = review?.report.errors.filter((code) => code !== warning) ?? [];
  return (
    <div ref={start} className="flow">
      <ol className="steps">
        {["Thông tin", "Chọn địa điểm", "Xem và lưu"].map((label, i) => (
          <li
            key={label}
            aria-current={i === (shared || review ? 2 : proposal ? 1 : 0) ? "step" : undefined}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      {joining ? (
        <section className="trip-form">
          <h2>Lời mời tham gia nhóm</h2>
          <p>
            Bạn có thể đặt hạn mức của mình và xem lịch đã lưu. Trình duyệt này sẽ chuyển sang nhóm
            được mời.
          </p>
          <button
            type="button"
            className="button button-dark"
            disabled={busy}
            onClick={() =>
              perform(async () => {
                restore(await api<Group>("session", { invite: joining }));
                dismissInvite();
              })
            }
          >
            Tham gia nhóm
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => {
              dismissInvite();
              perform(loadGroup);
            }}
          >
            Hủy lời mời
          </button>
        </section>
      ) : !group ? (
        <section className="trip-form">
          <h2>Nhóm của bạn</h2>
          {error ? (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => perform(loadGroup)}
            >
              Thử lại
            </button>
          ) : (
            <p>Đang tải thông tin nhóm…</p>
          )}
        </section>
      ) : shared ? (
        <section className="trip-form">
          <h2>Đã lưu lịch trình</h2>
          <p>Các thành viên trong nhóm có thể xem lịch này.</p>
          {summary(shared)}
          <button type="button" className="button button-dark" onClick={reset}>
            Tạo chuyến khác
          </button>
        </section>
      ) : !proposal ? (
        <div className="plan-columns">
          {owner && children}
          <section className="trip-form">
            <h2>Nhóm của bạn</h2>
            <p>
              {group.members.length} thành viên{" "}
              {group.budget ? ` · Ngân sách ${money(group.budget)}` : ""}
            </p>
            {group.members.map((m, i) => (
              <div className="member" key={m.member}>
                <strong>
                  Người {i + 1}
                  {m.member === group.member ? " (bạn)" : ""}
                </strong>
                <span>{m.cap ? money(m.cap) : "Chưa đặt hạn mức"}</span>
              </div>
            ))}
            {owner && (
              <label>
                Liên kết mời
                <input value={invite} readOnly onFocus={(e) => e.target.select()} />
              </label>
            )}
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() =>
                perform(async () => {
                  restore(await api<Group>("state"));
                  setNotice("Đã cập nhật nhóm.");
                })
              }
            >
              Cập nhật danh sách
            </button>
            {!owner && (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => perform(async () => restore(await api<Group>("home")))}
              >
                Về nhóm của tôi
              </button>
            )}
            <label>
              Hạn mức của bạn (đồng, không bắt buộc)
              <input
                type="text"
                inputMode="numeric"
                aria-invalid={invalidCap}
                aria-describedby={invalidCap ? "cap-error" : undefined}
                value={cap}
                placeholder="Theo ngân sách chung"
                onChange={(e) => setCap(e.target.value)}
              />
            </label>
            {invalidCap && (
              <p role="alert" id="cap-error">
                {messages.CAP_INPUT}
              </p>
            )}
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
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy || invalidCap}
                onClick={() =>
                  perform(async () => {
                    await profile(group);
                    setNotice("Đã lưu sở thích và hạn mức.");
                  })
                }
              >
                Lưu lựa chọn
              </button>
              {owner && (
                <button
                  type="button"
                  className="button button-dark"
                  disabled={busy || invalidCap}
                  onClick={() => perform(suggest)}
                >
                  Tìm gợi ý →
                </button>
              )}
            </div>
            {group.saved.map(summary)}
          </section>
        </div>
      ) : (
        <section className="trip-form wide">
          <div className="member">
            <h2>{draft.name || "Một ngày ở Sài Gòn"}</h2>
            <button type="button" disabled={busy} className="button secondary" onClick={reset}>
              Làm lại
            </button>
          </div>
          <p>
            {draft.date.split("-").reverse().join("/")} · {draft.start} – {draft.end} ·{" "}
            {money(Number(draft.budget))} · {proposal.live ? "Groq AI" : "Gợi ý cục bộ"}
          </p>
          {proposal.holiday && (
            <p>
              {proposal.holiday} · Lịch dùng giờ mở cửa theo thứ khi chưa có thông tin riêng. Bạn
              nên kiểm tra lại giờ mở cửa trước khi đi.
            </p>
          )}
          {proposal.missingWeather && (
            <p>Không tải được dự báo. Chỉ hiển thị địa điểm trong nhà.</p>
          )}
          {warning && (
            <p role="alert">
              {proposal.warning && "Đây là danh sách dự phòng. "}
              {explain([warning])} Không thể lưu bản nháp này. Chọn “Làm lại” để thử lại.
            </p>
          )}
          {!review ? (
            <>
              <p>
                Ghim tối đa 3 điểm muốn đến. Bạn có thể bỏ qua những điểm không thích. Nhóm chưa
                thấy lựa chọn của bạn.
              </p>
              {!warning && <p role="timer">Còn {secondsLeft} giây để xác nhận và xếp lịch.</p>}
              {proposal.choices.map((c) => (
                <div key={c.id} className="candidate" data-skip={remove.includes(c.id)}>
                  <div>
                    <strong>{c.name}</strong>
                    <small>
                      {
                        (
                          {
                            morning: "Buổi sáng",
                            afternoon: "Buổi chiều",
                            evening: "Buổi tối",
                          } as Record<string, string>
                        )[c.period]
                      }{" "}
                      · {c.reason} · {c.ratings.join(" / ")} điểm
                    </small>
                  </div>
                  <div className="tags">
                    <button
                      type="button"
                      disabled={
                        busy ||
                        !!warning ||
                        remove.includes(c.id) ||
                        (!pins.includes(c.id) && pins.length >= 3)
                      }
                      aria-pressed={pins.includes(c.id)}
                      onClick={() =>
                        setPins(
                          pins.includes(c.id) ? pins.filter((k) => k !== c.id) : [...pins, c.id],
                        )
                      }
                    >
                      Ghim
                    </button>
                    <button
                      type="button"
                      disabled={busy || !!warning || pins.includes(c.id)}
                      aria-pressed={remove.includes(c.id)}
                      onClick={() =>
                        setRemove(
                          remove.includes(c.id)
                            ? remove.filter((k) => k !== c.id)
                            : [...remove, c.id],
                        )
                      }
                    >
                      {remove.includes(c.id) ? "Hoàn tác" : "Bỏ qua"}
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="button button-dark"
                disabled={busy || !!warning || remove.length === proposal.choices.length}
                onClick={() =>
                  perform(async () => {
                    setReview(
                      await api<Review>("confirm", { draft: proposal.draft, pins, remove }),
                    );
                    focus();
                  })
                }
              >
                {expired ? "Đã hết thời gian" : "Xác nhận địa điểm"}
              </button>
            </>
          ) : (
            <>
              {warning && review.stops.length === 0 && (
                <section>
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
              {review.stops.map((s, i) => {
                const c = proposal.choices.find((p) => p.id === s.id);
                return (
                  <section className="stop" key={s.id}>
                    <small>
                      {dirty ? "Chưa kiểm tra" : `${review.report.legs[i]} phút di chuyển`}
                    </small>
                    <h3>{c?.name}</h3>
                    <div className="form-pair">
                      <label>
                        Đến
                        <input
                          type="time"
                          disabled={busy || !review.confirmed}
                          value={s.start}
                          onChange={(e) => update(i, { start: e.target.value })}
                        />
                      </label>
                      <label>
                        Rời đi
                        <input
                          type="time"
                          disabled={busy || !review.confirmed}
                          value={s.end}
                          onChange={(e) => update(i, { end: e.target.value })}
                        />
                      </label>
                    </div>
                    {s.items.map((item, j) => (
                      <label key={group?.members[j]?.member}>
                        Người {j + 1}
                        <select
                          disabled={busy || !review.confirmed}
                          value={item}
                          onChange={(e) =>
                            update(i, {
                              items: s.items.map((old, k) => (j === k ? e.target.value : old)),
                            })
                          }
                        >
                          {c?.menu.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} · {money(m.price)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </section>
                );
              })}
              {dirty ? (
                <button
                  type="button"
                  disabled={busy}
                  className="button button-dark"
                  onClick={() =>
                    perform(async () => {
                      const report = await api<Report>("review", details);
                      setReview({ ...review, report });
                      setDirty(false);
                    })
                  }
                >
                  Kiểm tra lại chi phí và lịch
                </button>
              ) : (
                <>
                  {review.stops.length > 0 && (
                    <div className="total">
                      <h3>Tổng dự kiến · {money(review.report.total)}</h3>
                      {review.report.perPerson.map((v, i) => (
                        <p key={group?.members[i]?.member}>
                          Người {i + 1} · {money(v)}
                        </p>
                      ))}
                    </div>
                  )}
                  {reasons.length > 0 && <p role="alert">{explain(reasons)}</p>}
                  <p>Chỉ khi bạn lưu, nhóm mới xem được lịch trình này.</p>
                  <button
                    type="button"
                    className="button button-dark"
                    disabled={
                      busy || !review.confirmed || !!warning || !!review.report.errors.length
                    }
                    onClick={() =>
                      perform(async () => {
                        const saved = await api<Saved>("save", details);
                        setShared(saved);
                        if (group) setGroup({ ...group, saved: [...group.saved, saved] });
                        focus();
                      })
                    }
                  >
                    Lưu lịch trình
                  </button>
                </>
              )}
            </>
          )}
        </section>
      )}
      {busy && <output>Đang xử lý…</output>}
      {notice && <output>{notice}</output>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
