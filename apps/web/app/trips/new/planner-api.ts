export const messages: Record<string, string> = {
  REPORT_STALE: "Lịch nhóm đã thay đổi. Hãy tải lại và kiểm tra điểm dừng trước khi gửi lại.",
  OFFLINE: "Không thể kết nối với máy chủ. Vui lòng thử lại.",
  CONFLICT:
    "Một thành viên khác đã lưu phiên bản mới. Thay đổi của bạn vẫn ở đây và chưa ghi đè lên lịch nhóm.",
  LEGACY: "Lịch cũ thiếu thông tin để kiểm tra khi sửa. Hãy lập lịch mới.",
  FULL: "Nhóm đã đủ 12 thành viên.",
  CAP: "Chi phí vượt hạn mức thấp nhất của nhóm.",
  CAP_INPUT: "Hạn mức phải là số nguyên từ 1 đến 1.000.000.000 đồng hoặc để trống.",
  TOTAL: "Chi phí vượt tổng ngân sách.",
  RAIN: "Điểm ngoài trời có xác suất mưa trên 60%.",
  FORECAST: "Chưa có dự báo. Hãy chọn điểm trong nhà.",
  HOURS: "Giờ ghé không phù hợp với giờ mở cửa hoặc khung giờ chuyến đi.",
  ORDER: "Đã giữ thứ tự cũ. Thử đổi vị trí khác hoặc rút ngắn thời gian ghé.",
  MANUAL_ORDER:
    "Không đủ thời gian ghé theo thứ tự này. Bỏ bớt điểm hoặc chọn lại theo thứ tự khác.",
  UNAVAILABLE: "Không có điểm mở cửa phù hợp với thời tiết và giờ đi. Thử khung giờ khác.",
  TRAVEL: "Không đủ thời gian di chuyển.",
  PIN: "Không xếp được tất cả điểm đã ghim. Hãy thử ít điểm hơn.",
  MODEL: "Groq chưa trả được kết quả.",
  TIME: "Đã hết 90 giây tạo lịch.",
  TOOLS: "Không đủ lượt kiểm tra trong giới hạn 12 lần gọi công cụ.",
  REPAIRS: "Kết quả vẫn chưa hợp lệ sau 2 lần sửa.",
  ITEM: "Vui lòng kiểm tra món hoặc vé của từng người.",
  PLACE: "Không tìm thấy địa điểm đã chọn.",
  REMOVED: "Lịch có điểm đã bỏ qua hoặc không có trong danh sách gợi ý.",
  CONFIRM: "Hãy tạo lại gợi ý và xác nhận địa điểm trước khi lưu.",
  CHANGED: "Nhóm đã thay đổi. Vui lòng tạo lại gợi ý.",
  FEW: "Không đủ 8 điểm phù hợp. Thử mở rộng khung giờ hoặc điều chỉnh ngân sách.",
  INPUT: "Kiểm tra ngày đi, khung giờ và ngân sách.",
  EMPTY: "Chọn ít nhất một điểm.",
  INVITE: "Mã nhóm hoặc liên kết mời không hợp lệ.",
  SESSION: "Phiên đã hết hạn. Hãy tải lại trang.",
  UNVERIFIED: "Hãy xác thực email trước khi lập lịch hoặc tham gia nhóm.",
  SCHEMA: "Kiểm tra lại thời gian và các món đã chọn.",
  PRIVATE: "Bản nháp không còn khả dụng. Hãy tìm lại gợi ý.",
  SELECTION: "Không thể xác nhận lựa chọn. Hãy thử lại.",
};
export const explain = (errors: string[]) => errors.map((code) => messages[code] ?? code).join(" ");
export const money = (v: number) => `${v.toLocaleString("vi-VN")} đ`;

type EditIdentity = { version: number; memberIds: string[] };

// Item arrays are positional. Equal member counts alone cannot guarantee a safe retry.
export function canRecheck(local: EditIdentity, latest: EditIdentity) {
  return (
    local.version === latest.version &&
    local.memberIds.length === latest.memberIds.length &&
    local.memberIds.every((id, i) => id === latest.memberIds[i])
  );
}

export class PlannerError extends Error {
  constructor(readonly codes: string[]) {
    super(explain(codes));
  }
}

export async function api<T>(action: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`/planner/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (response.status === 401 || result.errors?.includes("UNVERIFIED"))
    window.dispatchEvent(new Event("atp-expired"));
  if (!response.ok) throw new PlannerError(result.errors ?? ["Không thể xử lý yêu cầu."]);
  return result;
}
