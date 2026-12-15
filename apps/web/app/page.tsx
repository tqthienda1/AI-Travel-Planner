import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import PageLoading from "./page-loading";
import { PlacePending } from "./place-pending";
import {
  type Query,
  categories,
  districts,
  featured,
  formatDuration,
  isPlaceOpenAt,
  nowInHoChiMinh,
  priceLabels,
  readFilters,
  searchPlaces,
  totalPlaces,
} from "../lib/places";
import { CoverDock } from "./cover-dock";
import { AccountButton } from "./account";
import { NordicSelect } from "./nordic-select";
import { Icon } from "./ui-icon";
import "./home.css";

function getUpcomingWeekendDate(hcmcNow: string) {
  const baseDate = hcmcNow.slice(0, 10);
  const date = new Date(`${baseDate}T00:00:00Z`);
  const day = date.getUTCDay();
  const offset = day === 6 || day === 0 ? 0 : 6 - day;
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function interleaveByCategory<T extends { category: string }>(items: T[]): T[] {
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const list = buckets.get(item.category) ?? [];
    list.push(item);
    buckets.set(item.category, list);
  }
  const queues = [...buckets.values()].sort((a, b) => b.length - a.length);
  const mixed: T[] = [];
  let index = 0;
  while (mixed.length < items.length) {
    for (const queue of queues) {
      const candidate = queue[index];
      if (candidate) mixed.push(candidate);
    }
    index += 1;
  }
  return mixed;
}

export default function Home({ searchParams }: { searchParams: Promise<Query> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Discovery searchParams={searchParams} />
    </Suspense>
  );
}

async function Discovery({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const filters = readFilters(query);
  const hcmcNow = nowInHoChiMinh();
  const defaultDate = getUpcomingWeekendDate(hcmcNow);
  const active = Boolean(
    filters.q ||
      filters.category ||
      filters.district ||
      filters.price ||
      filters.indoor ||
      filters.openNow ||
      filters.at,
  );
  const results = searchPlaces(filters, hcmcNow);
  const featuredIds = new Set(featured.map(({ id }) => id));
  const featuredPlaces = featured
    .map((item) => {
      const place = results.find((candidate) => candidate.id === item.id);
      return place ? { ...item, place } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const showFeaturedStrip = !active && featuredPlaces.length > 0;
  const gridSource = showFeaturedStrip
    ? interleaveByCategory(results.filter((place) => !featuredIds.has(place.id)))
    : results;

  const pageSize = 12;
  const lastPage = Math.max(1, Math.ceil(gridSource.length / pageSize));
  const page =
    typeof query.page === "string" && /^\d+$/.test(query.page)
      ? Math.max(1, Math.min(Number(query.page), lastPage))
      : 1;

  const baseParams = new URLSearchParams();
  if (filters.q) baseParams.set("q", filters.q);
  if (filters.category) baseParams.set("category", filters.category);
  if (filters.district) baseParams.set("district", filters.district);
  if (filters.price) baseParams.set("price", filters.price);
  if (filters.indoor) baseParams.set("indoor", filters.indoor);
  if (filters.openNow) baseParams.set("openNow", "1");
  if (filters.at) baseParams.set("at", filters.at);

  const returnParams = new URLSearchParams(baseParams);
  if (page > 1) returnParams.set("page", String(page));
  const returnQuery = returnParams.toString();

  const pageLink = (n: number) => {
    const next = new URLSearchParams(baseParams);
    if (n > 1) next.set("page", String(n));
    const serialized = next.toString();
    return serialized ? `/?${serialized}#kham-pha` : "/#kham-pha";
  };

  const visiblePlaces = gridSource.slice((page - 1) * pageSize, page * pageSize);
  const filterCount = [...baseParams.keys()].filter((key) => key !== "q").length;
  const activeSummary = [
    filters.q ? `“${filters.q}”` : "",
    filters.category ? (categories.find(([id]) => id === filters.category)?.[1] ?? "") : "",
    filters.district,
    filters.price ? (priceLabels[Number(filters.price) - 1] ?? "") : "",
    filters.indoor === "indoor" ? "Trong nhà" : filters.indoor === "outdoor" ? "Ngoài trời" : "",
    filters.at
      ? `Mở lúc ${filters.at.slice(8, 10)}/${filters.at.slice(5, 7)} ${filters.at.slice(11, 16)}`
      : filters.openNow
        ? "Đang mở cửa"
        : "",
  ].filter(Boolean);
  const showEditorial = showFeaturedStrip && page === 1;
  const search = (
    <Form action="/#kham-pha" className="discovery-search">
      {Array.from(baseParams, ([key, value]) =>
        key === "q" ? null : <input key={key} type="hidden" name={key} value={value} />,
      )}
      <Icon name="search" />
      <input
        name="q"
        type="search"
        maxLength={120}
        defaultValue={filters.q}
        placeholder="Tìm địa điểm"
        aria-label="Tìm địa điểm theo tên"
      />
      <button type="submit" aria-label="Tìm kiếm địa điểm">
        <Icon name="arrow" />
      </button>
    </Form>
  );

  return (
    <>
      <section className="home-frame city-cover" aria-labelledby="hero-title">
        <picture className="cover-photo">
          <source media="(max-width: 680px)" srcSet="/photos/saigon-night-mobile.webp" />
          <img
            src="/photos/saigon-night-1600.webp"
            srcSet="/photos/saigon-night-1600.webp 1600w, /photos/saigon-night-3600.webp 3600w"
            sizes="100vw"
            alt="Ánh đèn từ các tòa nhà trung tâm thành phố phản chiếu trên sông Sài Gòn về đêm"
            fetchPriority="high"
          />
        </picture>
        <header className="cover-header">
          <Link href="/" className="cover-brand">
            <Icon name="compass" /> AI Travel Planner
          </Link>
          <nav className="cover-nav" aria-label="Điều hướng chính">
            <a className="cover-explore" href="#kham-pha">
              Khám phá
            </a>
            <AccountButton />
            <Link className="cover-plan" href="/chuyen-di">
              Chuyến đi <Icon name="up-right" />
            </Link>
          </nav>
        </header>

        <div className="cover-story">
          <h1 id="hero-title">
            Một cuối tuần
            <br />ở Sài Gòn.
          </h1>
          <p>AI gợi ý điểm đến theo giờ đi, thời tiết và ngân sách của nhóm.</p>
        </div>

        <CoverDock
          categories={categories}
          districts={districts}
          priceLabels={priceLabels}
          defaultMode={active || query.mode === "search" ? "search" : "ai"}
          defaultDate={defaultDate}
          filters={filters}
        />
      </section>

      <main id="main" className="home-frame discovery">
        <section id="kham-pha" aria-labelledby="places-heading">
          <header className="discovery-head">
            <h2 id="places-heading">Khám phá Sài Gòn</h2>
            {search}
          </header>

          {showEditorial && (
            <ul className="featured-strip" aria-label="Địa điểm nổi bật">
              {featuredPlaces.map(({ id, src, alt, place }) => (
                <li key={id} className="featured-item">
                  <Link href={`/dia-diem/${id}`} className="featured-card">
                    <PlacePending />
                    <div className="featured-photo-frame">
                      <img className="featured-photo" src={src} alt={alt} loading="lazy" />
                    </div>
                    <div className="featured-caption">
                      <h3>{place.name}</h3>
                      <p>
                        {place.district} · {priceLabels[place.price_level - 1]}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="discovery-tools">
            <p>
              <strong>{results.length}</strong> địa điểm
              {activeSummary.length > 0 && (
                <span className="filter-summary"> · {activeSummary.join(" · ")}</span>
              )}
            </p>
            {active && (
              <Link className="clear-all" href="/#kham-pha">
                Xóa bộ lọc
              </Link>
            )}
          </div>
          <details className="discovery-filters">
            <summary>
              <Icon name="sliders" /> Bộ lọc{filterCount > 0 && ` (${filterCount})`}{" "}
              <Icon name="chevron" />
            </summary>
            <Form action="/#kham-pha" className="discovery-filter-form">
              {filters.q && <input type="hidden" name="q" value={filters.q} />}
              <div className="filter-field">
                <span className="filter-field-label">Loại địa điểm</span>
                <NordicSelect
                  name="category"
                  ariaLabel="Loại địa điểm"
                  defaultValue={filters.category}
                  options={[
                    { value: "", label: "Tất cả" },
                    ...categories.map(([id, label]) => ({ value: id, label })),
                  ]}
                />
              </div>
              <div className="filter-field">
                <span className="filter-field-label">Khu vực</span>
                <NordicSelect
                  name="district"
                  ariaLabel="Khu vực"
                  defaultValue={filters.district}
                  options={[
                    { value: "", label: "Tất cả" },
                    ...districts.map((district) => ({ value: district, label: district })),
                  ]}
                />
              </div>
              <div className="filter-field">
                <span className="filter-field-label">Mức giá</span>
                <NordicSelect
                  name="price"
                  ariaLabel="Mức giá"
                  defaultValue={filters.price}
                  options={[
                    { value: "", label: "Tất cả" },
                    ...priceLabels.map((label, i) => ({ value: String(i + 1), label })),
                  ]}
                />
              </div>
              <div className="filter-field">
                <span className="filter-field-label">Không gian</span>
                <NordicSelect
                  name="indoor"
                  ariaLabel="Không gian"
                  defaultValue={filters.indoor}
                  options={[
                    { value: "", label: "Tất cả" },
                    { value: "indoor", label: "Trong nhà" },
                    { value: "outdoor", label: "Ngoài trời" },
                  ]}
                />
              </div>
              <label>
                Mở lúc (giờ TP.HCM)
                <input type="datetime-local" name="at" defaultValue={filters.at} />
              </label>
              <label className="discovery-open-now">
                <input type="checkbox" name="openNow" value="1" defaultChecked={filters.openNow} />
                Đang mở cửa
              </label>
              <button className="button button-dark" type="submit">
                <Icon name="check" /> Áp dụng
              </button>
            </Form>
          </details>

          {filters.dateInvalid && (
            <p className="filter-note">
              Ngày giờ mở cửa chưa đúng định dạng. Hãy chọn lại trong mục Tìm địa điểm.
            </p>
          )}

          {results.length === 0 ? (
            <div className="empty-card">
              <h3>Chưa tìm thấy địa điểm phù hợp</h3>
              <p>Thử từ khóa khác hoặc bỏ bớt bộ lọc đang chọn.</p>
              <Link className="button button-dark" href="/#kham-pha">
                Xem tất cả {totalPlaces} địa điểm
              </Link>
            </div>
          ) : (
            <ul className="place-grid">
              {visiblePlaces.map((place) => {
                const href = `/dia-diem/${place.id}${returnQuery ? `?from=${encodeURIComponent(returnQuery)}` : ""}`;
                const open = isPlaceOpenAt(place, hcmcNow);
                return (
                  <li key={place.id}>
                    <Link href={href} className="place-card">
                      <PlacePending />
                      <div>
                        <h3>{place.name}</h3>
                        <p>
                          {place.category_vi} · {place.district}
                        </p>
                      </div>
                      <div className="place-facts">
                        <p>
                          {priceLabels[place.price_level - 1]} ·{" "}
                          {formatDuration(place.typical_duration_min)}
                        </p>
                        <p className={open ? "status-open" : "status-closed"}>
                          {open ? "Đang mở" : "Đã đóng"}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {lastPage > 1 && (
            <nav className="pagination" aria-label="Trang kết quả">
              {page > 1 ? (
                <Link href={pageLink(page - 1)} className="page-nav">
                  <Icon name="arrow-left" /> Trang trước
                </Link>
              ) : (
                <span className="page-nav is-disabled">
                  <Icon name="arrow-left" /> Trang trước
                </span>
              )}

              <span aria-current="page">
                Trang {page} / {lastPage}
              </span>

              {page < lastPage ? (
                <Link href={pageLink(page + 1)} className="page-nav">
                  Trang sau <Icon name="arrow" />
                </Link>
              ) : (
                <span className="page-nav is-disabled">
                  Trang sau <Icon name="arrow" />
                </span>
              )}
            </nav>
          )}
        </section>
      </main>
    </>
  );
}
