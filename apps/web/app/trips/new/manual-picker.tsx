"use client";

import { useState } from "react";
import { MAX_STOPS } from "../../../../../packages/shared/src/stop-count";
import { Icon } from "../../ui-icon";
import { placeFilter } from "./place-filter";
import type { Location } from "./plan-flow";

export type ManualPlace = Location & {
  hours: string;
  menu: { id: string; name: string; price: number }[];
};

export function ManualPicker({
  choices,
  selected,
  onChange,
  busy,
  confirming,
  onConfirm,
  error,
}: {
  choices: ManualPlace[];
  selected: string[];
  onChange: (ids: string[]) => void;
  busy: boolean;
  confirming: boolean;
  onConfirm: () => void;
  error: string;
}) {
  const [query, setQuery] = useState("");
  const results = choices.filter(placeFilter(query));
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((k) => k !== id) : [...selected, id]);
  return (
    <div className="selection-panel">
      <label>
        Tìm địa điểm
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tên địa điểm, quận hoặc mã"
        />
      </label>
      <p className="selection-hint">
        Chọn theo thứ tự muốn ghé. Bạn có thể kéo thả, chỉnh giờ và chọn món ở bước sau.
      </p>
      {selected.length > 0 && (
        <ol className="manual-route" aria-label="Lộ trình đã chọn">
          {selected.map((id, i) => {
            const name = choices.find((p) => p.id === id)?.name ?? id;
            return (
              <li key={id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Bỏ ${name} khỏi lộ trình`}
                  onClick={() => toggle(id)}
                >
                  {i + 1}. {name} ×
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <div className="candidate-list manual-results">
        {!results.length && <output>Không có điểm phù hợp. Thử tên hoặc quận khác.</output>}
        {results.map((place) => {
          const picked = selected.includes(place.id);
          const first = place.menu[0];
          return (
            <div className="candidate" key={place.id}>
              <div className="candidate-info">
                <a
                  href={`/dia-diem/${place.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="candidate-name"
                >
                  <strong>{place.name}</strong>
                </a>
                <small>
                  {place.district} · {place.hours}
                </small>
                {first && (
                  <small>
                    {first.name} · {first.price.toLocaleString("vi-VN")} đ
                  </small>
                )}
              </div>
              <div className="candidate-actions">
                <button
                  type="button"
                  className="pin-btn"
                  disabled={busy || (!picked && selected.length >= MAX_STOPS)}
                  aria-label={`Chọn ${place.name}`}
                  aria-pressed={picked}
                  onClick={() => toggle(place.id)}
                >
                  <Icon name={picked ? "check" : "plus"} />
                  {picked ? "Đã chọn" : "Thêm"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="selection-bar">
        {error && <p role="alert">{error}</p>}
        <div className="selection-controls">
          <span aria-live="polite">
            {selected.length}/{MAX_STOPS} điểm
          </span>
          <button
            type="button"
            className="button button-dark"
            disabled={busy || !selected.length}
            onClick={onConfirm}
          >
            {confirming ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" />}
            {confirming ? "Đang xếp lịch…" : "Xác nhận địa điểm"}
          </button>
        </div>
      </div>
    </div>
  );
}
