"use client";

import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { PlanFlow, type Location } from "./plan-flow";

import { useAccount, LoginPrompt } from "../../account";

type Draft = {
  name: string;
  date: string;
  start: string;
  end: string;
  origin: string;
  budget: string;
};

export type TripPrefill = Partial<Omit<Draft, "name">>;

const empty: Draft = { name: "", date: "", start: "09:00", end: "17:00", origin: "", budget: "" };

function applyPrefill(base: Draft, prefill?: TripPrefill): Draft {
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
  const hasPrefill = Boolean(
    prefill && (prefill.date || prefill.start || prefill.end || prefill.origin || prefill.budget),
  );
  const [draft, setDraft] = useState<Draft>(() => applyPrefill(empty, prefill));
  const [status, setStatus] = useState(
    hasPrefill && prefill?.origin ? "Kiểm tra điểm xuất phát trước khi tìm gợi ý." : "",
  );
  const [invalidTime, setInvalidTime] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const values: unknown = JSON.parse(raw);
      if (typeof values === "object" && values !== null) {
        setDraft((current) => {
          const restored = { ...current };
          for (const key of Object.keys(empty) as (keyof Draft)[]) {
            const value = (values as Partial<Draft>)[key];
            if (typeof value === "string" && value) restored[key] = value;
          }
          return applyPrefill(restored, prefill);
        });
      }
    } catch {
      /* The form remains available when storage is unavailable. */
    }
  }, [prefill, draftKey]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.start >= draft.end) {
      setInvalidTime(true);
      setStatus("Giờ kết thúc phải sau giờ bắt đầu.");
      return;
    }
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(draft));
      setStatus("Đã lưu thông tin chuyến đi trên thiết bị này.");
    } catch {
      setStatus("Thiết bị chưa lưu được bản nháp. Kiểm tra quyền lưu trữ của trình duyệt.");
    }
  }

  function field(label: string, key: keyof Draft, type = "text") {
    return (
      <label>
        {label}
        <input
          type={type}
          value={draft[key]}
          required
          min={type === "number" ? 1 : undefined}
          step={type === "number" ? 1 : undefined}
          maxLength={type === "text" ? 120 : undefined}
          aria-invalid={key === "end" && invalidTime}
          onChange={(event) => {
            setDraft({ ...draft, [key]: event.target.value });
            setInvalidTime(false);
            setStatus("");
          }}
        />
      </label>
    );
  }

  return (
    <PlanFlow draft={draft} places={places}>
      <form className="trip-form" onSubmit={save}>
        <h2>Thông tin chuyến đi</h2>
        {field("Tên chuyến đi", "name")}
        {field("Ngày đi", "date", "date")}
        <div className="form-pair">
          {field("Giờ bắt đầu", "start", "time")}
          {field("Giờ kết thúc", "end", "time")}
        </div>
        <label>
          Điểm xuất phát
          <select
            value={places.find((p) => p.id === draft.origin || p.name === draft.origin)?.id ?? ""}
            onChange={(e) => setDraft({ ...draft, origin: e.target.value })}
            required
          >
            <option value="">
              {draft.origin ? `Chọn địa điểm gần ${draft.origin}` : "Chọn địa điểm tại TP.HCM"}
            </option>
            {[...places]
              .sort(
                (a, b) =>
                  Number(b.district === draft.origin) - Number(a.district === draft.origin) ||
                  a.name.localeCompare(b.name, "vi"),
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.district}
                </option>
              ))}
          </select>
        </label>
        {field("Tổng ngân sách (đồng)", "budget", "number")}
        <button className="button secondary" type="submit">
          Lưu nháp trên máy
        </button>
        <output>{status}</output>
      </form>
    </PlanFlow>
  );
}
