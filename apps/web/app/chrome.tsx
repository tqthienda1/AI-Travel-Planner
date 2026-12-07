import Link from "next/link";
import { Icon } from "./ui-icon";

export function SiteHeader() {
  return (
    <header className="header">
      <div className="shell header-inner">
        <Link href="/" className="brand">
          <Icon name="compass" /> AI Travel Planner
        </Link>
        <nav aria-label="Điều hướng chính">
          <Link href="/#kham-pha">Khám phá</Link>
          <Link href="/trips/new" className="nav-plan">
            Tạo chuyến <Icon name="up-right" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="shell footer">
      <Link href="/" className="brand">
        <Icon name="compass" /> AI Travel Planner
      </Link>
      <div className="credits">
        <span>Nguồn dữ liệu và ảnh</span>
        <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>
        <Link href="/photo-credits">Tác giả ảnh</Link>
        <a href="https://open-meteo.com/">Open-Meteo</a>
      </div>
    </footer>
  );
}
