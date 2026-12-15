import Link from "next/link";
import { SiteHeader } from "../../chrome";
import { Icon } from "../../ui-icon";
import { TripForm, type TripPrefill } from "./trip-form";
import { searchPlaces, readFilters } from "../../../lib/places";
import "./planner.css";

export const metadata = { title: "Chuyến đi" };

type SearchParams = Record<string, string | string[] | undefined>;

function readString(query: SearchParams, key: string, maxLen = 120) {
  const raw = query[key];
  return typeof raw === "string" ? raw.trim().slice(0, maxLen) : "";
}

export default async function NewTrip({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  const dateRaw = readString(query, "date", 10);
  const startRaw = readString(query, "start", 5);
  const endRaw = readString(query, "end", 5);
  const budgetRaw = readString(query, "budget", 12);

  const prefill: TripPrefill = {
    date: /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : "",
    start: /^\d{2}:\d{2}$/.test(startRaw) ? startRaw : "",
    end: /^\d{2}:\d{2}$/.test(endRaw) ? endRaw : "",
    origin: readString(query, "origin", 120),
    budget: /^\d+$/.test(budgetRaw) && Number(budgetRaw) > 0 ? budgetRaw : "",
  };

  return (
    <>
      <SiteHeader />
      <main id="main" className="shell subpage planner">
        <Link href="/" className="back-link">
          <Icon name="arrow-left" /> Trang chủ
        </Link>
        <h1>Chuyến đi</h1>
        <TripForm
          prefill={prefill}
          places={searchPlaces(readFilters({})).map(({ id, name, district }) => ({
            id,
            name,
            district,
          }))}
        />
      </main>
    </>
  );
}
