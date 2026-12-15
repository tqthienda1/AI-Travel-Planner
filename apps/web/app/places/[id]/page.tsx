import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { currency, getMenu, getPlace, priceLabels } from "../../../lib/places";
import { venuePhoto } from "../../../lib/venue-photos";
import { SiteHeader } from "../../chrome";
import { Icon } from "../../ui-icon";
import { PhotoCredit } from "../photo-credit";
import styles from "./photo.module.css";

const days = [
  ["mon", "Thứ hai"],
  ["tue", "Thứ ba"],
  ["wed", "Thứ tư"],
  ["thu", "Thứ năm"],
  ["fri", "Thứ sáu"],
  ["sat", "Thứ bảy"],
  ["sun", "Chủ nhật"],
] as const;

function displayTime(time: string) {
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  return hour >= 24 ? `${String(hour - 24).padStart(2, "0")}:${minutes} hôm sau` : time;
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
  const map = `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=17/${place.lat}/${place.lon}`;
  return (
    <>
      <SiteHeader />
      <main id="main" className="shell subpage">
        <Link href={back} className="back-link">
          ← Quay lại khám phá
        </Link>
        <div className="detail-intro">
          <div>
            <h1>{place.name}</h1>
            <p className="detail-meta">
              {place.category_vi} · {place.district} · {priceLabels[place.price_level - 1]}
            </p>
            <p>{place.description}</p>
            <a className="map-link" href={map}>
              <Icon name="pin" /> {place.address}
            </a>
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
            <h2 id="menu">Menu và giá</h2>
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
              <p>Chưa có dữ liệu menu cho địa điểm này.</p>
            )}
          </section>
          <section aria-labelledby="hours">
            <h2 id="hours">Giờ mở cửa</h2>
            <dl className="data-list">
              {days.map(([key, label]) => {
                const periods = place.opening_hours[key];
                return (
                  <div key={key}>
                    <dt>{label}</dt>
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
      </main>
    </>
  );
}
