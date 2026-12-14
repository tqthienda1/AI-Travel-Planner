import weather from "../../../data/atp-data-export/weather.json" with { type: "json" };

// Class dates (including an explicit null) take precedence. Open-Meteo only supplies rain.
const classDays = new Map(Object.entries(weather.days));
const tetDayOne = "Mùng 1 Tết";
const lunarDates = new Map([
  ["2026-02-17", tetDayOne],
  ["2026-04-26", "Giỗ Tổ Hùng Vương"],
  ["2027-02-06", tetDayOne],
  ["2027-04-16", "Giỗ Tổ Hùng Vương"],
]);
const fixedDates = new Map([
  ["01-01", "Tết Dương lịch"],
  ["04-30", "Ngày Giải phóng miền Nam"],
  ["05-01", "Ngày Quốc tế Lao động"],
  ["09-02", "Quốc khánh"],
]);

export function webHoliday(date: string): string | null {
  const day = classDays.get(date);
  if (day) return day.holiday;
  const monthDay = date.slice(5);
  if (date >= "2026-11-24" && monthDay === "11-24") return "Ngày Văn hóa Việt Nam";
  if (date >= "2027-07-27" && monthDay === "07-27") return "Ngày Thương binh, Liệt sĩ";
  return lunarDates.get(date) ?? fixedDates.get(monthDay) ?? null;
}

// Reviewed opening_hours_note entries in 50d277c. Keep the scorer's weekday bounds
// even when a note offers longer hours. A religious service is not a public holiday.
const holidayOpening = new Set([
  "p004",
  "p006",
  "p007",
  "p011",
  "p013",
  "p023",
  "p042",
  "p048",
  "p049",
  "p050",
  "p051",
  "p067",
  "p072",
  "p073",
  "p078",
  "p108",
  "p121",
]);

export function holidayHours(id: string, date: string, holiday: string | null | undefined) {
  if (!holiday) return;
  if (
    id === "p141" &&
    (lunarDates.get(date) === tetDayOne ||
      /^m[ùồ]ng (1|một) tết\b/iu.test(holiday.trim().normalize("NFC")))
  )
    return "closed";
  return holidayOpening.has(id) ? "listed" : "weekday_fallback";
}
