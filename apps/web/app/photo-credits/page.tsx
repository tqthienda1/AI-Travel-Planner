import Link from "next/link";
import { SiteHeader } from "../chrome";

const photos = [
  ["War Remnants Museum", "Christophe95", "War_Remnants_Museum.jpg", "4.0", "by-sa"],
  ["Bến Thành Market", "Lerdsuwa", "HCMC_Ben_Thanh.jpg", "3.0", "by-sa"],
  [
    "Central Post Office, Ho Chi Minh City",
    "alex.ch",
    "Central_Post_Office,_Ho_Chi_Minh_City.jpg",
    "2.0",
    "by",
  ],
] as const;
export default function Credits() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="shell subpage narrow">
        <Link href="/" className="back-link">
          ← Trang chủ
        </Link>
        <h1>Nguồn ảnh</h1>
        <p>Ảnh được cắt theo khung hiển thị và chuyển sang WebP.</p>
        <ul className="credit-list">
          <li>
            <a href="https://www.pexels.com/photo/stunning-sunset-over-saigon-river-skyline-32499986/">
              Stunning Sunset over Saigon River Skyline
            </a>{" "}
            · Đan Thy Nguyễn Mai · <a href="https://www.pexels.com/license/">Pexels License</a>
          </li>
          {photos.map(([title, author, file, version, kind]) => (
            <li key={file}>
              <a href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`}>
                {title}
              </a>{" "}
              · {author} ·{" "}
              <a href={`https://creativecommons.org/licenses/${kind}/${version}/`}>
                CC {kind.toUpperCase()} {version}
              </a>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
