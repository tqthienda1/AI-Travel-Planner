"use client";

import type { FormEvent } from "react";
import { useEffect, useState } from "react";

const draftKey = "atp.trip-draft.v1";
type Draft = {
  name: string;
  date: string;
  start: string;
  end: string;
  origin: string;
  budget: string;
};
const empty: Draft = { name: "", date: "", start: "09:00", end: "17:00", origin: "", budget: "" };

export function TripForm() {
  const [draft, setDraft] = useState(empty);
  const [status, setStatus] = useState("");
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
            if (typeof value === "string") restored[key] = value;
          }
          return restored;
        });
      }
    } catch {
      /* The form remains available when storage is unavailable. */
    }
  }, []);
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
    <form className="trip-form" onSubmit={save}>
      {field("Tên chuyến đi", "name")}
      {field("Ngày đi", "date", "date")}
      <div className="form-pair">
        {field("Giờ bắt đầu", "start", "time")}
        {field("Giờ kết thúc", "end", "time")}
      </div>
      {field("Điểm xuất phát", "origin")}
      {field("Ngân sách (đồng)", "budget", "number")}
      <button className="button button-dark" type="submit">
        Lưu thông tin bản nháp
      </button>
      <output>{status}</output>
    </form>
  );
}
