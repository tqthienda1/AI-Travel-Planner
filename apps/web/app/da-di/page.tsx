import { SiteHeader } from "../chrome";
import { Visits } from "../visits";
import { searchPlaces, readFilters } from "../../lib/places";
export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="shell" id="main">
        <h1>Địa điểm của tôi</h1>
        <a href="/chuyen-di">Chỉnh sở thích trong chuyến đi</a>
        <Visits
          places={searchPlaces(readFilters({})).map(({ id, name, lat, lon }) => ({
            place: id,
            name,
            lat,
            lon,
          }))}
        />
      </main>
    </>
  );
}
