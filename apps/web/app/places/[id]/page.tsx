import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  currency,
  formatDuration,
  getMenu,
  getPlace,
  isPlaceOpenAt,
  nowInHoChiMinh,
  priceLabels,
} from "../../../lib/places";
import { venuePhoto } from "../../../lib/venue-photos";
import { SiteHeader } from "../../chrome";
import { Icon } from "../../ui-icon";
import { PhotoCredit } from "../photo-credit";
import styles from "./photo.module.css";
import { Visits } from "../../visits";

const days = [
  ["mon", "Thứ hai"],
  ["tue", "Thứ ba"],
  ["wed", "Thứ tư"],
  ["thu", "Thứ năm"],
  ["fri", "Thứ sáu"],
  ["sat", "Thứ bảy"],
  ["sun", "Chủ nhật"],
] as const;

const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function displayTime(time: string) {
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  return hour >= 24 ? `${String(hour - 24).padStart(2, "0")}:${minutes} hôm sau` : time;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const place = getPlace(id);
  if (!place) return { title: "Không tìm thấy địa điểm" };
  return {
    title: place.name,
    description: place.description,
  };
}

export default async function PlaceDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const place = getPlace(id);
  if (!place) notFound();
  const { from } = await searchParams;
  const query =
    typeof from === "string" && from.length <= 900 ? new URLSearchParams(from).toString() : "";
  const back = `/${query ? `?${query}` : ""}#kham-pha`;
  const photo = venuePhoto(place);
  const menu = getMenu(id);
  const hcmcNow = nowInHoChiMinh();
  const openNow = isPlaceOpenAt(place, hcmcNow);
  const todayKey = weekdays[new Date(`${hcmcNow}Z`).getUTCDay()];
  const showEnglishName =
    place.name_en && place.name_en.trim().toLowerCase() !== place.name.trim().toLowerCase();
  const map = `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=17/${place.lat}/${place.lon}`;
  return (
    <>
      <SiteHeader />
      <main id="main" className="shell subpage">
        <Link href={back} className="back-link">
          <Icon name="arrow-left" /> Quay lại khám phá
        </Link>
        <div className="detail-intro">
          <div className="detail-copy">
            <p className="detail-meta">
              {place.category_vi} · {place.district} ·{" "}
              {place.indoor_outdoor === "indoor" ? "Trong nhà" : "Ngoài trời"} ·{" "}
              {priceLabels[place.price_level - 1]}
            </p>
            <h1>{place.name}</h1>
            {showEnglishName && <p className="detail-subtitle">{place.name_en}</p>}
            <p className="detail-description">{place.description}</p>
            <dl className="detail-facts">
              <div>
                <dt>Trạng thái</dt>
                <dd className={openNow ? "status-open" : "status-closed"}>
                  {openNow ? "Đang mở cửa" : "Đã đóng cửa"}
                </dd>
              </div>
              <div>
                <dt>Thời lượng</dt>
                <dd>{formatDuration(place.typical_duration_min)}</dd>
              </div>
              <div>
                <dt>Vé vào cổng</dt>
                <dd>
                  {place.ticket_price_vnd === 0
                    ? "Miễn phí"
                    : currency.format(place.ticket_price_vnd)}
                </dd>
              </div>
            </dl>
            <div className="detail-actions">
              <Link className="button button-dark" href={`/chuyen-di?origin=${place.id}`}>
                Lập lịch từ điểm này <Icon name="up-right" />
              </Link>
              <a className="map-link" href={map} target="_blank" rel="noreferrer">
                <Icon name="pin" /> <span>{place.address}</span>
              </a>
            </div>
          </div>
          <figure className={styles.figure}>
            <div className={`detail-image ${styles.frame}`}>
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="(max-width: 760px) calc(100vw - 74px), (max-width: 1404px) 43vw, 584px"
              />
              {photo.illustration && (
                <span className={styles.label} aria-hidden="true">
                  {photo.alt}
                </span>
              )}
            </div>
            <figcaption className={styles.caption}>
              <PhotoCredit photo={photo} label="Ảnh gốc" />
              {" · "}Đã chuyển sang WebP
            </figcaption>
          </figure>
        </div>
        <div className="detail-columns">
          <section aria-labelledby="menu">
            <div className="section-head">
              <h2 id="menu">Menu và giá</h2>
              {menu.length > 0 && <span>{menu.length} mục</span>}
            </div>
            {menu.length ? (
              <ul className="data-list">
                {menu.map((item) => (
                  <li key={item.item_id}>
                    <span>{item.name}</span>
                    <strong>
                      {item.price_vnd === 0 ? "Miễn phí" : currency.format(item.price_vnd)}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-note">Chưa có dữ liệu menu cho địa điểm này.</p>
            )}
          </section>
          <section aria-labelledby="hours">
            <div className="section-head">
              <h2 id="hours">Giờ mở cửa</h2>
              <span>Giờ TP.HCM</span>
            </div>
            <dl className="data-list">
              {days.map(([key, label]) => {
                const periods = place.opening_hours[key];
                const isToday = key === todayKey;
                return (
                  <div key={key} className={isToday ? "is-today" : undefined}>
                    <dt>
                      {label}
                      {isToday && <span className="today-mark">Hôm nay</span>}
                    </dt>
                    <dd>
                      {periods.length
                        ? periods
                            .map(([open, close]) =>
                              [open, close]
                                .filter((time): time is string => time !== undefined)
                                .map(displayTime)
                                .join("–"),
                            )
                            .join(", ")
                        : "Đóng cửa"}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {place.opening_hours_note && <p>{place.opening_hours_note}</p>}
          </section>
        </div>
        <Visits detail places={[{ place: id, name: place.name, lat: place.lat, lon: place.lon }]} />
      </main>
    </>
  );
}
