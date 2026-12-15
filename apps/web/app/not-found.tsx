import Link from "next/link";
import { SiteHeader } from "./chrome";
import { Icon } from "./ui-icon";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="shell subpage">
        <section className="not-found-card" aria-labelledby="not-found-title">
          <span className="not-found-code">404</span>
          <h1 id="not-found-title">Không tìm thấy trang này</h1>
          <p>
            Liên kết có thể đã thay đổi hoặc địa điểm không còn trong danh sách. Bạn có thể quay về
            trang khám phá hoặc bắt đầu lập lịch mới.
          </p>
          <div className="detail-actions">
            <Link href="/" className="button button-dark">
              <Icon name="arrow-left" /> Về trang chủ
            </Link>
            <Link href="/chuyen-di" className="map-link">
              Chuyến đi <Icon name="up-right" />
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
