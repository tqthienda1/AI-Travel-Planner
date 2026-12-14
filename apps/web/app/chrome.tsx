import Link from "next/link";
import { Icon } from "./ui-icon";
import { AccountButton } from "./account";

export function SiteHeader() {
  return (
    <header className="header">
      <div className="shell header-inner">
        <Link href="/" className="brand">
          <Icon name="compass" /> AI Travel Planner
        </Link>
        <nav aria-label="Điều hướng chính">
          <Link href="/#kham-pha" className="nav-link">
            Khám phá
          </Link>
          <AccountButton />
          <Link href="/trips/new" className="nav-plan">
            Tạo chuyến đi <Icon name="up-right" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="shell footer">
      <div className="footer-brand">
        <Link href="/" className="brand">
          <Icon name="compass" /> AI Travel Planner
        </Link>
        <p className="footer-note">Lập lịch trình TP.HCM từ 150 địa điểm đã kiểm chứng.</p>
      </div>
      <div className="credits">
        <span>Nguồn dữ liệu &amp; ảnh:</span>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>
        <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">
          Wikimedia
        </a>
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>
        <Link href="/photo-credits">Tác giả ảnh</Link>
      </div>
    </footer>
  );
}
