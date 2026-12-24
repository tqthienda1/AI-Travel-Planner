import Link from "next/link";
import { resolveWebVersion } from "../lib/version";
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
          <Link href="/chuyen-di" className="nav-plan">
            Chuyến đi <Icon name="up-right" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const version = resolveWebVersion();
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
        <Link href="/nguon-anh">Tác giả ảnh</Link>
        <Link href="/cong-dong">Cộng đồng</Link>
        <span className="footer-version" data-commit={version.commit}>
          Build {version.shortCommit}
        </span>
      </div>
    </footer>
  );
}
