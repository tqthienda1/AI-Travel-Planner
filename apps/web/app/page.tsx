import Image from "next/image";
import Link from "next/link";
import {
  type Query,
  categories,
  districts,
  featured,
  priceLabels,
  readFilters,
  searchPlaces,
} from "../lib/places";
import { SiteHeader } from "./chrome";
import { Icon } from "./ui-icon";

export default async function Home({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const filters = readFilters(query);
  const active = Object.values(filters).some(Boolean);
  const results = searchPlaces(filters);
  const ordered = active
    ? results
    : [
        ...featured.flatMap(({ id }) => results.filter((place) => place.id === id)),
        ...results.filter((place) => !featured.some(({ id }) => place.id === id)),
      ];
  const pageSize = 12;
  const lastPage = Math.max(1, Math.ceil(ordered.length / pageSize));
  const page =
    typeof query.page === "string" && /^\d+$/.test(query.page)
      ? Math.max(1, Math.min(Number(query.page), lastPage))
      : 1;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === "string" && value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  const returnQuery = params.toString();
  const pageLink = (n: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(n));
    return `/?${next.toString()}#kham-pha`;
  };

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <Image src="/photos/saigon.webp" alt="" fill preload sizes="100vw" className="hero-image" />
        <div className="hero-shade" />
        <SiteHeader onPhoto />
        <div className="shell hero-content">
          <h1 id="hero-title">
            Cuối tuần
            <br />ở Sài Gòn.
          </h1>
          <p>Tìm chỗ muốn ghé. Lên lịch đi chơi vừa với ngân sách của bạn và cả nhóm.</p>
          <Link className="button button-lime" href="/trips/new">
            Tạo chuyến đi <Icon name="up-right" />
          </Link>
        </div>
        <div className="shell hero-bottom">
          <Link href="#kham-pha">
            Khám phá địa điểm <Icon name="down" />
          </Link>
          <Link href="/photo-credits" className="hero-caption">
            <Icon name="pin" /> Sông Sài Gòn, TP.HCM
          </Link>
        </div>
      </section>
      <main id="main" className="shell discovery">
        <section id="kham-pha" aria-labelledby="places-heading">
          <div className="discovery-heading">
            <h2 id="places-heading">
              Khám phá
              <br /> địa điểm
            </h2>
            <p>Từ quán quen đến góc phố mới. Chọn nơi phù hợp với ngày giờ và túi tiền của bạn.</p>
          </div>
          <form action="/#kham-pha" method="get" className="filters">
            <label className="search-field">
              Tìm địa điểm
              <input
                type="search"
                name="q"
                maxLength={120}
                defaultValue={filters.q}
                placeholder="Tên quán, bảo tàng…"
              />
            </label>
            <label>
              Loại địa điểm
              <select name="category" defaultValue={filters.category}>
                <option value="">Tất cả</option>
                {categories.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Khu vực
              <select name="district" defaultValue={filters.district}>
                <option value="">Tất cả</option>
                {districts.map((district) => (
                  <option key={district}>{district}</option>
                ))}
              </select>
            </label>
            <label>
              Mức giá
              <select name="price" defaultValue={filters.price}>
                <option value="">Tất cả</option>
                {priceLabels.map((label, i) => (
                  <option key={label} value={i + 1}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mở cửa lúc (giờ TP.HCM)
              <input type="datetime-local" name="at" defaultValue={filters.at} />
            </label>
            <button className="button button-dark" type="submit">
              <Icon name="search" /> Tìm kiếm
            </button>
          </form>
          {filters.dateInvalid && (
            <p className="filter-note">
              Ngày giờ mở cửa chưa đúng định dạng. Hãy chọn lại để lọc theo giờ.
            </p>
          )}
          <div className="result-bar">
            <p>{results.length} địa điểm</p>
            {active && <Link href="/#kham-pha">Xóa bộ lọc</Link>}
          </div>
          {results.length === 0 ? (
            <div className="empty">
              <h3>Chưa tìm thấy địa điểm phù hợp</h3>
              <p>Thử tên khác hoặc bỏ bớt bộ lọc.</p>
              <Link className="button button-dark" href="/#kham-pha">
                Xem tất cả địa điểm
              </Link>
            </div>
          ) : (
            <ul className={active || page > 1 ? "places" : "places places-editorial"}>
              {ordered.slice((page - 1) * pageSize, page * pageSize).map((place) => {
                const photo = featured.find(({ id }) => id === place.id);
                const href = `/places/${place.id}${returnQuery ? `?from=${encodeURIComponent(returnQuery)}` : ""}`;
                return (
                  <li key={place.id} className={photo ? "place has-photo" : "place"}>
                    <Link href={href} className="place-link">
                      {photo && (
                        <div className="place-image">
                          <img src={photo.src} alt={photo.alt} loading="lazy" />
                        </div>
                      )}
                      <span className="place-meta">
                        {place.category_vi} <span>·</span> {place.district}
                      </span>
                      <h3>{place.name}</h3>
                      <span className="place-price">{priceLabels[place.price_level - 1]}</span>
                      <span className="place-arrow">
                        <Icon name="up-right" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {lastPage > 1 && (
            <nav className="pagination" aria-label="Trang kết quả">
              {page > 1 && <Link href={pageLink(page - 1)}>Trang trước</Link>}
              <span>
                Trang {page} / {lastPage}
              </span>
              {page < lastPage && (
                <Link href={pageLink(page + 1)}>
                  Trang sau <Icon name="arrow" />
                </Link>
              )}
            </nav>
          )}
        </section>
      </main>
    </>
  );
}
