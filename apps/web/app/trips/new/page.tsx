import Link from "next/link";
import { SiteHeader } from "../../chrome";
import { TripForm } from "./trip-form";

export const metadata = { title: "Tạo chuyến đi" };
export default function NewTrip() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="shell subpage narrow">
        <Link href="/" className="back-link">
          ← Trang chủ
        </Link>
        <h1>Tạo chuyến đi</h1>
        <p>Chọn thời gian, điểm xuất phát và ngân sách để bắt đầu.</p>
        <TripForm />
      </main>
    </>
  );
}
