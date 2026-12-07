import Link from "next/link";
import {
  type Query,
  categories,
  coverCategories,
  districts,
  featured,
  priceLabels,
  readFilters,
  searchPlaces,
} from "../lib/places";
import { Icon } from "./ui-icon";
import "./home.css";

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
      <section className="city-cover" aria-labelledby="hero-title">
        <picture className="cover-photo">
          <source media="(max-width: 680px)" srcSet="/photos/saigon-river-mobile.webp" />
          <img
            src="/photos/saigon-river-1600.webp"
            srcSet="/photos/saigon-river-1600.webp 1600w, /photos/saigon-river-3600.webp 3600w"
            sizes="(min-width: 2048px) 1792px, 92vw"
            alt="Nắng chiều trên sông Sài Gòn, nhìn về những tòa nhà ở trung tâm thành phố"
            fetchPriority="high"
          />
        </picture>
        <header className="cover-header">
          <Link href="/" className="cover-brand">
            <Icon name="compass" /> AI Travel Planner
          </Link>
          <div className="cover-nav">
            <Link href="/trips/new">
              Tạo chuyến đi <Icon name="up-right" />
            </Link>
            <details className="cover-menu">
              <summary aria-label="Menu điều hướng">
                <Icon name="menu" />
              </summary>
              <nav aria-label="Điều hướng chính">
                <a href="#kham-pha">Khám phá địa điểm</a>
                <Link href="/photo-credits">Nguồn ảnh</Link>
              </nav>
            </details>
          </div>
        </header>
        <div className="cover-story">
          <h1 id="hero-title">
            Một cuối tuần
            <br />ở Sài Gòn.
          </h1>
          <p>Ghé chợ Bến Thành, dạo qua Bưu điện rồi tìm một quán cà phê gần đó.</p>
        </div>
        <div className="cover-index">
          <nav aria-label="Khám phá theo loại địa điểm">
            {coverCategories.map(({ category, label, count }) => (
              <a key={category} href={`/?category=${category}#kham-pha`}>
                {label} <span>{count}</span>
              </a>
            ))}
          </nav>
          <Link href="/places/p014" className="cover-postcard">
            <img src="/photos/post-office.webp" alt="" width="640" height="428" />
            <span>
              Bưu điện Trung tâm <Icon name="up-right" />
            </span>
          </Link>
        </div>
        <form action="/#kham-pha" method="get" className="cover-search" id="tim-dia-diem">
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
          <details className="extra-filters">
            <summary>
              <strong>Giá &amp; giờ mở cửa</strong>
              <span>
                {filters.price || filters.at ? "Đang lọc" : "Tùy chọn"} <Icon name="chevron" />
              </span>
            </summary>
            <div className="filter-panel">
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
            </div>
          </details>
          <button type="submit">
            <Icon name="search" /> Tìm kiếm
          </button>
        </form>
      </section>
      <main id="main" className="shell discovery">
        <section id="kham-pha" aria-labelledby="places-heading">
          <div className="discovery-heading">
            <h2 id="places-heading">Khám phá địa điểm</h2>
            <a href="#tim-dia-diem">Chỉnh bộ lọc ↑</a>
          </div>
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
