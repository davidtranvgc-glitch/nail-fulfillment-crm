# Simple CRM — Vận Hành & CSKH Tiệm Nail Mỹ (Post-Sales & Fulfillment)

Ứng dụng Web CRM độc lập chuyên quản lý quy trình triển khai dịch vụ sau chốt đơn (**Onboarding Hồ sơ, Cài đặt Kỹ thuật / Máy POS, Marketing định kỳ & Account Manager chăm sóc gia hạn**) dành cho khách hàng là các chủ tiệm Nail tại Mỹ, tối ưu cho quy mô team nhỏ dưới 5 người.

---

## 1. Cách mở và sử dụng ngay
* **Cách 1 (Khuyên dùng — Hỗ trợ nhận HTTP Webhook trực tiếp):** Nhấp đúp vào file `Khoi-Dong-CRM-Van-Hanh.bat`. Ứng dụng tự mở tại `http://127.0.0.1:8896/` (chạy song song không đụng cổng `8895` của App Cold Call CRM).
* **Cách 2 (Chạy độc lập 100% không cần Server):** Nhấp đúp mở trực tiếp file `index.html` trên trình duyệt Chrome / Edge. Dữ liệu vẫn được lưu bền vững trong **IndexedDB + LocalStorage**.

---

## 2. Cấu trúc kiến trúc tách biệt (Bridge-Ready Architecture)
* `index.html` & `css/styles.css`: Giao diện Pastel Ocean-Aqua đồng bộ bộ font `Nunito` & `Be Vietnam Pro` với App Cold Call CRM.
* `js/catalog-and-seed.js`: Danh mục gói dịch vụ, bộ phân luồng tự động **⚡ Fast-Track** vs **🛠️ Full-Track**, Auto-Task Templates gắn vai trò `[Setup]`, `[Marketing]`, `[AM]` và dữ liệu mẫu 9 tiệm Nail thực tế tại Mỹ.
* `js/data-service.js`: **Tầng dữ liệu độc lập (`window.FulfillmentDataService`)**:
  * Lưu trữ IndexedDB + LocalStorage Mirror + đồng bộ đa tab `BroadcastChannel`.
  * Hàm tiếp nhận chuẩn `FulfillmentDataService.receiveClosedDeal(payload)` dùng khóa kép `external_lead_id` và **SĐT chuẩn hóa 10 số Mỹ (`normalizedPhone`)** để chống trùng lặp.
  * Hỗ trợ Import / Export `.JSON` và `.CSV` (nhận diện trực tiếp cả file CSV xuất ra từ **Simple CRM Cold Call**).
* `js/modals.js`, `js/client-drawer.js`, `js/app.js`: Các phân hệ giao diện React 18 + Tailwind CSS + Lucide Icons.

---

## 3. Cách kết nối tự động với App Simple CRM Cold Call trong tương lai
Khi khách chuyển sang **Chốt Thành Công (Closed Won)** bên App Cold Call, bạn có 3 cách bắn thẳng đơn sang Cột 1 của App Vận Hành này:

1. **Cùng máy / Localhost HTTP Webhook:**
   Gửi `POST http://127.0.0.1:8896/api/webhook/closed-deal` với body JSON của khách vừa chốt.
2. **Cùng trình duyệt (BroadcastChannel — 0ms):**
   ```js
   new BroadcastChannel("simple_crm_bridge_v1").postMessage({
     type: "CLOSED_WON_DEAL",
     payload: closedLeadObject
   });
   ```
3. **Qua Cloud Realtime (Supabase / Firebase):**
   Điền URL & Key trong nút **Import / Export → Tab Kiến Trúc Cầu Nối Cold Call** và gọi `FulfillmentDataService.receiveClosedDeal(payload)` từ listener `onSnapshot` / Supabase Realtime.
