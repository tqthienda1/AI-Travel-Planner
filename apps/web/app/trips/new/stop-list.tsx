"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Icon } from "../../ui-icon";

type Row = { id: string; name: string; start: string; end: string };
type Props = {
  rows: Row[];
  editable: boolean;
  busy: boolean;
  onMove: (from: number, to: number) => Promise<boolean>;
  onTimeChange: (index: number, change: { start: string } | { end: string }) => void;
  leg: (index: number) => ReactNode;
  children: (index: number) => ReactNode;
};

type Drag = { from: number; to: number };
type Gesture = {
  pointer: number;
  from: number;
  startY: number;
  x: number;
  y: number;
  frame: number;
};

export function StopList({ rows, editable, busy, onMove, onTimeChange, leg, children }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const previewLabel = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const focusAfterMove = useRef<{ position: number; up: boolean } | null>(null);
  const [drag, setDrag] = useState<Drag>();
  const [pending, setPending] = useState<string>();
  const [failure, setFailure] = useState<{ id: string; message: string }>();
  const [announcement, setAnnouncement] = useState("");
  const sortable = editable && rows.length > 1;

  useLayoutEffect(() => {
    const request = focusAfterMove.current;
    if (!request || pending || busy) return;
    focusAfterMove.current = null;
    const target = list.current?.children[request.position];
    const buttons = target?.querySelectorAll<HTMLButtonElement>(".move-stop");
    const preferred = buttons?.[request.up ? 0 : 1];
    const focus = preferred?.disabled
      ? target?.querySelector<HTMLButtonElement>(".move-stop:enabled")
      : preferred;
    focus?.focus({ preventScroll: true });
    target?.querySelector(".stop-head")?.scrollIntoView({ block: "nearest" });
  });

  const cancel = useCallback(() => {
    if (gesture.current) cancelAnimationFrame(gesture.current.frame);
    gesture.current = null;
    setDrag(undefined);
  }, []);

  useEffect(() => {
    if (!sortable || busy) {
      cancel();
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") cancel();
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", cancel);
      if (gesture.current) cancelAnimationFrame(gesture.current.frame);
      gesture.current = null;
    };
  }, [busy, sortable, cancel]);

  async function move(from: number, to: number) {
    const row = rows[from];
    if (!row || !rows[to] || from === to || busy || pending || !sortable) return;
    setFailure(undefined);
    setPending(row.id);
    setAnnouncement("");
    let position = from;
    try {
      // A parent-handled conflict is neither a successful move nor a row error.
      if (!(await onMove(from, to))) return;
      position = to;
      setAnnouncement(`${row.name} ở vị trí ${to + 1} trên ${rows.length}.`);
    } catch (error) {
      setFailure({
        id: row.id,
        message:
          error instanceof Error && !(error instanceof TypeError || error instanceof SyntaxError)
            ? error.message
            : "Chưa đổi được thứ tự. Vui lòng thử lại.",
      });
    } finally {
      focusAfterMove.current = { position, up: to < from };
      setPending(undefined);
    }
  }

  function destination({ x, y, from }: Gesture) {
    const container = list.current;
    if (!container) return -1;
    const bounds = container.getBoundingClientRect();
    if (
      x < bounds.left - 16 ||
      x > bounds.right + 16 ||
      y < bounds.top - 16 ||
      y > bounds.bottom + 16
    )
      return -1;
    // Cards can have different heights depending on group size and place names.
    for (let i = container.children.length - 1; i >= 0; i--) {
      const row = container.children[i];
      if (!row) continue;
      const top = row.getBoundingClientRect().top;
      if (y < top) continue;
      // Dropping on a travel segment inserts the stop in that gap.
      const legHeight = row.querySelector<HTMLElement>(".stop-leg")?.offsetHeight ?? 0;
      return i > from && y < top + legHeight ? i - 1 : i;
    }
    return 0;
  }

  function preview() {
    const current = gesture.current;
    if (!current) return;
    const top = document.querySelector(".header")?.getBoundingClientRect().bottom ?? 0;
    const { from, x, y } = current;
    const speed = Math.min(
      18,
      Math.max(-18, (Math.min(0, y - top - 60) + Math.max(0, y - window.innerHeight + 60)) / 3),
    );
    if (speed) window.scrollBy({ top: speed, behavior: "instant" });
    const to = destination(current);
    // Move only the label between drop targets. Avoid rerendering the entire menu grid.
    const left = Math.max(12, Math.min(x - 32, window.innerWidth - 272));
    const yOffset = Math.max(4, Math.min(y - 22, window.innerHeight - 50));
    if (previewLabel.current)
      previewLabel.current.style.transform = `translate3d(${left}px, ${yOffset}px, 0)`;
    setDrag((last) => (last?.to === to ? last : { from, to }));
    current.frame = speed ? requestAnimationFrame(preview) : 0;
  }

  function start(event: PointerEvent<HTMLSpanElement>, from: number) {
    if (busy || pending || gesture.current || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      pointer: event.pointerId,
      from,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      frame: 0,
    };
  }

  function slide(event: PointerEvent<HTMLSpanElement>) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    current.x = event.clientX;
    current.y = event.clientY;
    if (!current.frame && (drag || Math.abs(current.y - current.startY) >= 4))
      current.frame = requestAnimationFrame(preview);
  }

  function drop(event: PointerEvent<HTMLSpanElement>) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    current.x = event.clientX;
    current.y = event.clientY;
    const to = destination(current);
    cancel();
    if (to !== -1) void move(current.from, to);
  }

  return (
    <>
      {sortable && <p className="selection-hint">Kéo để đổi thứ tự. Giờ tự cập nhật.</p>}
      <div ref={list} className="stop-list" onChangeCapture={() => setFailure(undefined)}>
        {rows.map((row, index) => (
          <section
            className="stop"
            aria-label={`${index + 1}. ${row.name}`}
            key={row.id}
            data-dragging={drag?.from === index || undefined}
            data-drop={
              drag && drag.to === index && drag.from !== index
                ? drag.from < index
                  ? "after"
                  : "before"
                : undefined
            }
          >
            <div className="stop-leg">{leg(index)}</div>
            <div className="stop-card">
              <div className="stop-head">
                {sortable && (
                  <span
                    className="stop-grip"
                    title="Kéo để đổi thứ tự"
                    aria-hidden="true"
                    onPointerDown={(event) => start(event, index)}
                    onPointerMove={slide}
                    onPointerUp={drop}
                    onPointerCancel={cancel}
                    onLostPointerCapture={cancel}
                  >
                    <Icon name="grip" />
                  </span>
                )}
                <span className="stop-index">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="stop-title">{row.name}</h3>
                <div className="stop-times">
                  <input
                    type="time"
                    aria-label={`Giờ đến tại ${row.name}`}
                    title="Đến"
                    disabled={busy || !editable}
                    value={row.start}
                    onChange={(event) => onTimeChange(index, { start: event.target.value })}
                  />
                  <Icon name="arrow" />
                  <input
                    type="time"
                    aria-label={`Giờ rời ${row.name}`}
                    title="Rời đi"
                    disabled={busy || !editable}
                    value={row.end}
                    onChange={(event) => onTimeChange(index, { end: event.target.value })}
                  />
                </div>
                {sortable && (
                  <div className="stop-order">
                    {pending === row.id ? (
                      <output aria-label="Đang xếp lại giờ" className="spinner" />
                    ) : (
                      ([-1, 1] as const).map((delta) => {
                        const label = delta < 0 ? "Đưa lên" : "Đưa xuống";
                        return (
                          <button
                            className="move-stop"
                            type="button"
                            key={delta}
                            title={label}
                            aria-label={`${label}: ${row.name}`}
                            disabled={busy || !!pending || !rows[index + delta]}
                            onClick={() => move(index, index + delta)}
                          >
                            <Icon name="chevron" />
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
              {failure?.id === row.id && <p role="alert">{failure.message}</p>}
              {children(index)}
            </div>
          </section>
        ))}
      </div>
      <span className="stop-announcement" aria-live="polite">
        {announcement}
      </span>
      <div
        ref={previewLabel}
        className={drag ? "stop-preview" : undefined}
        hidden={!drag}
        aria-hidden="true"
      >
        {drag && (
          <>
            <Icon name="grip" />
            <span>{rows[drag.from]?.name}</span>
          </>
        )}
      </div>
    </>
  );
}
