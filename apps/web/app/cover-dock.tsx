"use client";

import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Form from "next/form";
import { AmountInput } from "./amount-input";
import { NordicSelect } from "./nordic-select";
import { Icon } from "./ui-icon";

const timeSlots = [
  { id: "09:00-21:00", start: "09:00", end: "21:00", label: "Cả ngày (09:00–21:00)" },
  { id: "08:00-12:00", start: "08:00", end: "12:00", label: "Buổi sáng (08:00–12:00)" },
  { id: "13:00-21:00", start: "13:00", end: "21:00", label: "Chiều & tối (13:00–21:00)" },
  { id: "08:00-18:00", start: "08:00", end: "18:00", label: "Trong ngày (08:00–18:00)" },
] as const;

type CoverDockProps = {
  categories: [string, string][];
  districts: string[];
  priceLabels: string[];
  defaultMode: "ai" | "search";
  defaultDate: string;
  filters: {
    q: string;
    category: string;
    district: string;
    price: string;
    indoor: string;
    openNow: boolean;
    at: string;
  };
};

export function CoverDock({
  categories,
  districts,
  priceLabels,
  defaultMode,
  defaultDate,
  filters,
}: CoverDockProps) {
  const [mode, setMode] = useState<"ai" | "search">(defaultMode);
  const [hasSwitched, setHasSwitched] = useState(false);
  const aiTab = useRef<HTMLButtonElement>(null);
  const searchTab = useRef<HTMLButtonElement>(null);
  const [budget, setBudget] = useState("");
  const [slotId, setSlotId] = useState<string>(timeSlots[0].id);
  const [originDistrict, setOriginDistrict] = useState("");
  const [category, setCategory] = useState(filters.category);
  const [district, setDistrict] = useState(filters.district);
  const [extraOpen, setExtraOpen] = useState(false);
  const [price, setPrice] = useState(filters.price);
  const [indoor, setIndoor] = useState(filters.indoor);
  const [openNow, setOpenNow] = useState(filters.openNow);
  const [at, setAt] = useState(filters.at);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMode(defaultMode);
    setCategory(filters.category);
    setDistrict(filters.district);
    setPrice(filters.price);
    setIndoor(filters.indoor);
    setOpenNow(filters.openNow);
    setAt(filters.at);
  }, [
    defaultMode,
    filters.category,
    filters.district,
    filters.price,
    filters.indoor,
    filters.openNow,
    filters.at,
  ]);

  useEffect(() => {
    if (!extraOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setExtraOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setExtraOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [extraOpen]);

  function selectMode(next: "ai" | "search") {
    if (next === mode) return;
    setMode(next);
    setHasSwitched(true);
    setExtraOpen(false);
  }

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    let next: "ai" | "search";
    if (event.key === "Home") next = "ai";
    else if (event.key === "End") next = "search";
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      next = mode === "ai" ? "search" : "ai";
    } else return;
    event.preventDefault();
    selectMode(next);
    (next === "ai" ? aiTab : searchTab).current?.focus();
  }

  const slotOptions = useMemo(
    () =>
      timeSlots.map((slot) => ({
        value: slot.id,
        label: slot.label,
        shortLabel: `${slot.start}–${slot.end}`,
      })),
    [],
  );
  const originOptions = useMemo(
    () => [
      { value: "", label: "Chọn khu vực…" },
      ...districts.map((item) => ({ value: item, label: item })),
    ],
    [districts],
  );
  const categoryOptions = useMemo(
    () => [
      { value: "", label: "Tất cả" },
      ...categories.map(([id, label]) => ({ value: id, label })),
    ],
    [categories],
  );
  const districtOptions = useMemo(
    () => [
      { value: "", label: "Tất cả" },
      ...districts.map((item) => ({ value: item, label: item })),
    ],
    [districts],
  );
  const priceOptions = useMemo(
    () => [
      { value: "", label: "Tất cả" },
      ...priceLabels.map((label, i) => ({ value: String(i + 1), label })),
    ],
    [priceLabels],
  );
  const indoorOptions = useMemo(
    () => [
      { value: "", label: "Tất cả" },
      { value: "indoor", label: "Trong nhà (tránh mưa)" },
      { value: "outdoor", label: "Ngoài trời" },
    ],
    [],
  );

  const activeSlot = timeSlots.find((item) => item.id === slotId) ?? timeSlots[0];
  const extraCount = [price, indoor, openNow || at ? "time" : ""].filter(Boolean).length;

  return (
    <div className="cover-dock" id="tim-dia-diem" data-switched={hasSwitched}>
      <div className="dock-top">
        <div className="dock-tabs" data-mode={mode} role="tablist" aria-label="Chế độ bắt đầu">
          <button
            type="button"
            role="tab"
            id="tab-ai"
            aria-selected={mode === "ai"}
            aria-controls="panel-ai"
            ref={aiTab}
            className="dock-tab"
            tabIndex={mode === "ai" ? 0 : -1}
            onClick={() => selectMode("ai")}
            onKeyDown={onTabKeyDown}
          >
            <Icon name="sparkles" /> Lập lịch với AI
          </button>
          <button
            type="button"
            role="tab"
            id="tab-search"
            aria-selected={mode === "search"}
            aria-controls="panel-search"
            ref={searchTab}
            className="dock-tab"
            tabIndex={mode === "search" ? 0 : -1}
            onClick={() => selectMode("search")}
            onKeyDown={onTabKeyDown}
          >
            <Icon name="search" /> Tìm địa điểm
          </button>
        </div>
        <p className="dock-trust">
          <Icon name="shield" /> 150 địa điểm đã kiểm chứng · Không vượt ngân sách
        </p>
      </div>

      <Form
        id="panel-ai"
        role="tabpanel"
        aria-labelledby="tab-ai"
        action="/chuyen-di"
        className="cover-bar cover-bar-ai"
        hidden={mode !== "ai"}
      >
        <label className="bar-cell">
          <span className="bar-label">Ngày đi</span>
          <input type="date" name="date" defaultValue={defaultDate} />
        </label>
        <div className="bar-cell">
          <span className="bar-label">Khung giờ</span>
          <NordicSelect
            variant="cover"
            placement="up"
            ariaLabel="Khung giờ"
            value={slotId}
            options={slotOptions}
            onChange={setSlotId}
          />
          <input type="hidden" name="start" value={activeSlot.start} />
          <input type="hidden" name="end" value={activeSlot.end} />
        </div>
        <div className="bar-cell">
          <span className="bar-label">Xuất phát</span>
          <NordicSelect
            variant="cover"
            placement="up"
            name="origin"
            ariaLabel="Khu vực xuất phát"
            value={originDistrict}
            options={originOptions}
            onChange={setOriginDistrict}
          />
        </div>
        <label className="bar-cell" htmlFor="cover-budget">
          <span className="bar-label">Ngân sách (đ)</span>
          <AmountInput
            id="cover-budget"
            stepAmount={50_000}
            name="budget"
            value={budget}
            onChange={setBudget}
            placeholder="1.000.000"
          />
        </label>
        <button type="submit" className="bar-submit">
          Tạo lịch AI <Icon name="up-right" />
        </button>
      </Form>
      <Form
        id="panel-search"
        role="tabpanel"
        aria-labelledby="tab-search"
        action="/#kham-pha"
        className="cover-bar cover-bar-search"
        hidden={mode !== "search"}
      >
        <label className="bar-cell search-field">
          <span className="bar-label">Tìm địa điểm</span>
          <input
            type="search"
            name="q"
            maxLength={120}
            defaultValue={filters.q}
            placeholder="Tên quán, bảo tàng…"
          />
        </label>
        <div className="bar-cell">
          <span className="bar-label">Loại địa điểm</span>
          <NordicSelect
            variant="cover"
            placement="up"
            name="category"
            ariaLabel="Loại địa điểm"
            value={category}
            options={categoryOptions}
            onChange={setCategory}
          />
        </div>
        <div className="bar-cell">
          <span className="bar-label">Khu vực</span>
          <NordicSelect
            variant="cover"
            placement="up"
            name="district"
            ariaLabel="Khu vực"
            value={district}
            options={districtOptions}
            onChange={setDistrict}
          />
        </div>
        <div className="bar-cell extra-filters" ref={popoverRef}>
          <button
            type="button"
            className="extra-trigger"
            aria-expanded={extraOpen}
            onClick={() => setExtraOpen((open) => !open)}
          >
            <span className="bar-label">Giá &amp; giờ mở</span>
            <span className="extra-value">
              {extraCount > 0 ? `Đang lọc (${extraCount})` : "Tùy chọn"} <Icon name="chevron" />
            </span>
          </button>
          <div className="filter-panel" hidden={!extraOpen}>
            <div className="filter-field">
              <span className="filter-field-label">Mức giá</span>
              <NordicSelect
                variant="compact"
                name="price"
                ariaLabel="Mức giá"
                value={price}
                options={priceOptions}
                onChange={setPrice}
              />
            </div>
            <div className="filter-field">
              <span className="filter-field-label">Không gian</span>
              <NordicSelect
                variant="compact"
                name="indoor"
                ariaLabel="Không gian"
                value={indoor}
                options={indoorOptions}
                onChange={setIndoor}
              />
            </div>
            <label className="check-row">
              <input
                type="checkbox"
                name="openNow"
                value="1"
                checked={openNow}
                onChange={(event) => {
                  setOpenNow(event.target.checked);
                  if (event.target.checked) setAt("");
                }}
              />
              <span>Đang mở cửa lúc này</span>
            </label>
            <label>
              Hoặc mở cửa lúc (giờ TP.HCM)
              <input
                type="datetime-local"
                name="at"
                value={at}
                onChange={(event) => {
                  setAt(event.target.value);
                  if (event.target.value) setOpenNow(false);
                }}
              />
            </label>
          </div>
        </div>
        <button type="submit" className="bar-submit">
          <Icon name="search" /> Tìm kiếm
        </button>
      </Form>
    </div>
  );
}
