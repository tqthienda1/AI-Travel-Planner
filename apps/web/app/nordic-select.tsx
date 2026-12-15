"use client";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useOptionScroll } from "./use-option-scroll";
import { Icon } from "./ui-icon";

export type SelectOption = {
  value: string;
  label: string;
  shortLabel?: string;
  hint?: string | undefined;
};

type Props = {
  options: SelectOption[];
  name?: string | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onChange?: ((value: string) => void) | undefined;
  placeholder?: string | undefined;
  ariaLabel?: string | undefined;
  disabled?: boolean | undefined;
  variant?: "default" | "cover" | "compact" | undefined;
  placement?: "down" | "up" | undefined;
};

export function NordicSelect({
  options,
  name,
  value,
  defaultValue = "",
  onChange,
  placeholder = "Chọn…",
  ariaLabel,
  disabled,
  variant = "default",
  placement = "down",
}: Props) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [internal, setInternal] = useState(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? value : internal;

  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === current),
  );
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const list = useOptionScroll(open, activeIndex);

  useEffect(() => {
    if (!controlled) setInternal(defaultValue);
  }, [controlled, defaultValue]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const selected = options.find((option) => option.value === current);

  function choose(option: SelectOption) {
    if (!controlled) setInternal(option.value);
    onChange?.(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
      } else {
        setActiveIndex((i) => Math.min(i + 1, Math.max(0, options.length - 1)));
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
      } else {
        setActiveIndex((i) => Math.max(i - 1, 0));
      }
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(Math.max(0, options.length - 1));
    } else if ((event.key === "Enter" || event.key === " ") && open) {
      event.preventDefault();
      const target = options[activeIndex];
      if (target) choose(target);
    } else if (event.key === "Escape" && open) {
      event.stopPropagation();
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="nselect" data-variant={variant} data-open={open} ref={rootRef}>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        ref={triggerRef}
        type="button"
        className="nselect-trigger"
        disabled={disabled}
        // biome-ignore lint/a11y/useSemanticElements: Select-only combobox with a custom panel for prices and labels.
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
        onBlur={() => setOpen(false)}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          if (disabled) return;
          if (!open) setActiveIndex(selectedIndex);
          setOpen((was) => !was);
        }}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="nselect-value">
          {selected?.shortLabel ?? selected?.label ?? placeholder}
        </span>
        <span className="nselect-chevron" aria-hidden="true">
          <Icon name="chevron" />
        </span>
      </button>
      {open && (
        <div
          tabIndex={-1}
          id={listId}
          // biome-ignore lint/a11y/useSemanticElements: Focus stays on the combobox while its custom list is open.
          role="listbox"
          ref={list}
          className="nselect-list"
          data-placement={placement}
          aria-label={ariaLabel ?? placeholder}
        >
          {options.map((option, index) => {
            const isSelected = option.value === current;
            return (
              <button
                type="button"
                tabIndex={-1}
                key={option.value || "__empty__"}
                // biome-ignore lint/a11y/useSemanticElements: Native option cannot display our two-column labels and icons.
                role="option"
                id={`${listId}-${index}`}
                className="nselect-option"
                aria-selected={isSelected}
                data-active={index === activeIndex}
                data-selected={isSelected}
                onMouseMove={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                <span className="nselect-option-main">
                  <span className="nselect-option-label">{option.label}</span>
                  {option.hint && <span className="nselect-option-hint">{option.hint}</span>}
                </span>
                {isSelected && (
                  <span className="nselect-check" aria-hidden="true">
                    <Icon name="check" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
