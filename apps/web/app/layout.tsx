import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./styles.css";
import "./account.css";
import { AccountProvider } from "./account";
import { SiteFooter } from "./chrome";

export const metadata: Metadata = {
  title: { default: "AI Travel Planner · Cuối tuần ở Sài Gòn", template: "%s · AI Travel Planner" },
  description: "Khám phá địa điểm ở TP.HCM và lên lịch đi chơi theo ngân sách của bạn.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body>
        <a className="skip" href="#main">
          Đến nội dung chính
        </a>
        <AccountProvider>{children}</AccountProvider>
        <SiteFooter />
      </body>
    </html>
  );
}
