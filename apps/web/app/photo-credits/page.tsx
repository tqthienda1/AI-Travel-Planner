import type { Metadata } from "next";
import Link from "next/link";
import { categories, readFilters, searchPlaces } from "../../lib/places";
import { categoryPhotos } from "../../lib/venue-photo-data";
import { coverPhoto, venuePhoto } from "../../lib/venue-photos";
import { SiteHeader } from "../chrome";
import { Icon } from "../ui-icon";
import { PhotoCredit } from "../places/photo-credit";
import styles from "./credits.module.css";

export const metadata: Metadata = {
  title: "Nguồn ảnh",
  description: "Thông tin tác giả và giấy phép cho toàn bộ ảnh địa điểm trên AI Travel Planner.",
};

export default function Credits() {
  const photos = searchPlaces(readFilters({})).map((place) => ({
    place,
    photo: venuePhoto(place),
  }));
  return (
    <>
      <SiteHeader />
      <main id="main" className={`shell subpage narrow ${styles.credits}`}>
        <Link href="/" className="back-link">
          <Icon name="arrow-left" /> Trang chủ
        </Link>
        <h1>Nguồn ảnh</h1>
        <p className={styles.lead}>
          Ảnh được chuyển sang WebP và cắt theo khung hiển thị. Chọn tên ảnh để xem bản gốc và thông
          tin tác giả.
        </p>
        <section className={styles.card}>
          <h2>Ảnh bìa</h2>
          <p>
            <PhotoCredit photo={coverPhoto} label="Vibrant Ho Chi Minh City Skyline at Night" />
          </p>
        </section>
        <section className={styles.card}>
          <h2>Ảnh địa điểm</h2>
          <p>
            Nhãn “Ảnh minh họa” cho biết ảnh đại diện cho một loại địa điểm. Hình ảnh thực tế tại
            nơi bạn đến có thể khác.
          </p>
          <div className={styles.groups}>
            {categories.map(([category, label]) => {
              const matches = photos.filter(({ place }) => place.category === category);
              const direct = matches.filter(({ photo }) => !photo.illustration);
              const illustration = categoryPhotos[category] ?? coverPhoto;
              return (
                <details key={category}>
                  <summary>
                    <span>{label}</span>
                    <span className={styles.count}>{matches.length} địa điểm</span>
                  </summary>
                  <ul>
                    {direct.map(({ place, photo }) => (
                      <li key={place.id}>
                        <PhotoCredit photo={photo} label={place.name} />
                      </li>
                    ))}
                    {direct.length < matches.length && (
                      <li>
                        <PhotoCredit photo={illustration} label={`Ảnh minh họa · ${label}`} />
                      </li>
                    )}
                  </ul>
                </details>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
}
