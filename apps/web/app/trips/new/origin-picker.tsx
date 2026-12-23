"use client";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useOptionScroll } from "../../use-option-scroll";
import { Icon } from "../../ui-icon";

export type OriginPlace = { id: string; name: string; district: string };

export function fold(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

type Props = {
  places: OriginPlace[];
  value: string;
  onChange: (placeId: string) => void;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
  inputRef?: React.RefObject<HTMLInputElement | null> | undefined;
};

export function OriginPicker({ places, value, onChange, invalid, describedBy, inputRef }: Props) {
  const listId = useId();
  const localInputRef = useRef<HTMLInputElement>(null);
  const activeInputRef = inputRef ?? localInputRef;

  const selected = useMemo(
    () => places.find((p) => p.id === value || p.name === value),
    [places, value],
  );
  const prefillHint = !selected && value ? value : "";

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const ordered = useMemo(
    () =>
      [...places].sort(
        (a, b) =>
          Number(b.district === prefillHint) - Number(a.district === prefillHint) ||
          a.name.localeCompare(b.name, "vi"),
      ),
    [places, prefillHint],
  );

  const filtered = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || selected) return ordered;
    const terms = fold(trimmed).split(/\s+/u).filter(Boolean);
    return ordered.filter((place) => {
      const hay = fold(`${place.name} ${place.district}`);
      return terms.every((term) => hay.includes(term));
    });
  }, [ordered, query, selected]);

  const clampedIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));
  const list = useOptionScroll(open && filtered.length > 0, clampedIndex);
  function close() {
    setOpen(false);
    setQuery("");
  }

  function show() {
    setActiveIndex(selected ? ordered.indexOf(selected) : 0);
    setOpen(true);
  }

  function choose(place: OriginPlace) {
    onChange(place.id);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        show();
      } else {
        setActiveIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (open) setActiveIndex((i) => Math.max(i - 1, 0));
      else show();
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      const target = filtered[clampedIndex];
      if (target) choose(target);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className="combobox">
      <div className="combobox-control" data-open={open} data-invalid={invalid || undefined}>
        <span className="combobox-icon">
          <Icon name="pin" />
        </span>
        <input
          ref={activeInputRef}
          type="text"
          role="combobox"
          id="trip-origin"
          autoComplete="off"
          aria-activedescendant={open && filtered.length ? `${listId}-${clampedIndex}` : undefined}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={invalid}
          aria-describedby={describedBy}
          value={selected?.name ?? query}
          placeholder={
            prefillHint ? `Tìm địa điểm gần ${prefillHint}…` : "Tìm theo tên địa điểm hoặc quận…"
          }
          onFocus={show}
          onClick={() => {
            if (!open) show();
          }}
          onBlur={close}
          onChange={(e) => {
            setQuery(e.target.value);
            if (selected && e.target.value !== selected.name) onChange("");
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
        {(query || selected) && (
          <button
            type="button"
            className="combobox-clear"
            aria-label="Xóa điểm xuất phát"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onChange("");
              setQuery("");
              setOpen(true);
              setActiveIndex(0);
              activeInputRef.current?.focus();
            }}
          >
            <Icon name="close" />
          </button>
        )}
        <button
          type="button"
          className="combobox-toggle"
          aria-label={open ? "Đóng danh sách địa điểm" : "Mở danh sách địa điểm"}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (open) close();
            else {
              activeInputRef.current?.focus();
              show();
            }
          }}
        >
          <Icon name="chevron" />
        </button>
      </div>
      {open && (
        <div
          key={query}
          tabIndex={-1}
          id={listId}
          // biome-ignore lint/a11y/useSemanticElements: Focus stays on the combobox while its custom list is open.
          role="listbox"
          ref={list}
          className="combobox-list"
          aria-label="Danh sách điểm xuất phát"
        >
          {filtered.length === 0 ? (
            <div className="combobox-empty">Không tìm thấy địa điểm phù hợp.</div>
          ) : (
            filtered.map((place, index) => {
              const isSelected = selected?.id === place.id;
              return (
                <button
                  type="button"
                  tabIndex={-1}
                  key={place.id}
                  // biome-ignore lint/a11y/useSemanticElements: Native option cannot display our two-column labels and icons.
                  role="option"
                  id={`${listId}-${index}`}
                  className="combobox-option"
                  aria-selected={isSelected}
                  data-active={index === clampedIndex}
                  data-selected={isSelected}
                  onMouseMove={() => setActiveIndex(index)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(place)}
                >
                  <span className="combobox-name">{place.name}</span>
                  <span className="combobox-district">{place.district}</span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
