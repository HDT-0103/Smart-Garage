# Hầm xe thông minh - Dashboard

Dashboard theo dõi và điều khiển hầm gửi xe 20 chỗ: chỗ đỗ, hệ thống đèn, môi trường, báo cháy, quạt hút.

## Chạy

```bash
npm install
npm run dev      # mở http://localhost:5173
npm run build    # xuất bản tĩnh ra thư mục dist/
```

## Cấu trúc

```
src/
  main.js               Điểm khởi động: nạp font, icon, CSS, khởi tạo app và bộ mô phỏng
  App.js                Ghép các component, danh sách tab (VIEWS) và điều hướng
  config.js             Bố cục bãi (hàng A-D, cột 1-5, lối đi), danh sách ESP32 và ngưỡng mặc định
  settings.js           Ngưỡng, mã PIN, tuỳ chọn thông báo người dùng chỉnh trên web (lưu localStorage)
  store.js              Trạng thái toàn hệ thống, subscribe/notify, các hàm đọc nhanh (selectors)

  logic/                Quy tắc nghiệp vụ, không đụng tới giao diện
    parking.js          Cập nhật ô có xe / trống
    lights.js           Đèn tự động theo cảm biến siêu âm, bật/tắt tay
    environment.js      Nhận số liệu nhiệt độ, độ ẩm, gas; tự bật/tắt quạt
    fire.js             Báo cháy, tắt báo cháy từ web, loa
    fan.js              Quạt hút
    devices.js          Nhịp tín hiệu ESP32, phát hiện mất kết nối
    log.js              Ghi nhật ký sự kiện

  services/
    device.js           Gửi lệnh xuống ESP32 (chỗ nối MQTT / Firebase)
    simulator.js        Dữ liệu giả lập (kể cả mất kết nối), bỏ đi khi có phần cứng thật
    alerts.js           Thông báo trình duyệt và còi báo cháy (Web Audio)

  components/           Phần giao diện dùng chung
    Header.js           Logo, đồng hồ, nút sáng/tối
    Tabs.js             Thanh tab có nhãn đếm
    AlertBanner.js      Dải cảnh báo cháy / gas cao
    SimBar.js           Nút mô phỏng
    alarmActions.js     Tắt báo cháy / tắt loa, luôn hỏi mã PIN
    ui/LotMap.js        Sơ đồ lưới bãi đỗ (lớp chỗ đỗ hoặc đèn)
    ui/Sparkline.js     Biểu đồ đường có tooltip
    ui/LogList.js       Danh sách sự kiện
    ui/controls.js      tag(), bindSegment(), envTags()
    ui/PinDialog.js     Hộp thoại nhập mã PIN (sai 3 lần khoá 30 giây)

  views/                Mỗi tab một file
    OverviewView.js     Tổng quan
    ParkingView.js      Bãi đỗ
    LightsView.js       Chiếu sáng
    SafetyView.js       An toàn = ghép 3 phần trong views/safety/
      safety/FirePanel.js   Báo cháy
      safety/FanPanel.js    Quạt hút
      safety/EnvPanels.js   Nhiệt độ, độ ẩm, khí gas
    LogView.js          Nhật ký
    DevicesView.js      Thiết bị (mở từ chip trên header, không nằm trên thanh tab)
    SettingsView.js     Cài đặt (mở từ nút bánh răng trên header)

  styles/
    tokens.css          Màu, bóng đổ cho chế độ sáng và tối
    base.css            Reset, lưới, panel và các khối bố cục chung
```

Mỗi component nằm cạnh file `.css` riêng của nó và tự import CSS đó.

## Ghi chú cho buổi demo

- Mã PIN mặc định là **1234**, đổi trong tab Cài đặt. PIN và ngưỡng chỉ lưu trong trình duyệt (localStorage), phù hợp để demo, chưa phải bảo mật thật.
- Âm thanh báo cháy chỉ phát được sau khi đã bấm vào trang ít nhất một lần (quy định của trình duyệt).
- Thông báo hệ thống cần cho phép quyền trong trình duyệt; bật ở tab Cài đặt.
- Nút "Mất kết nối ESP32" ngắt ESP32 trung tâm 30 giây. Sau khoảng 6 giây không có tín hiệu, dashboard báo mất kết nối. Tab Thiết bị ngắt / nối lại từng ESP32.

## Luồng dữ liệu

```
Cảm biến / mô phỏng  ->  logic/*  ->  store (state + notify)  ->  App  ->  view đang mở
Người dùng bấm nút   ->  logic/*  ->  services/device.sendCommand  ->  ESP32
```

- Component chỉ **đọc** state và gọi hàm trong `logic/`. Không component nào tự sửa state.
- Mỗi component là một hàm `createX()` trả về `{ el, update(state) }`.
- `App.js` chỉ gọi `update` cho tab đang mở, cộng với thanh tab và dải cảnh báo.

## Nối phần cứng thật

Xem hướng dẫn đầy đủ (linh kiện, topic MQTT, code ESP32) tại [docs/ket-noi-thiet-bi.md](docs/ket-noi-thiet-bi.md). Tóm tắt:

1. Trong `main.js`, bỏ `startSimulator()` và xoá `SimBar` khỏi `App.js`.
2. Kết nối MQTT / Firebase, rồi từ dữ liệu thiết bị gọi:
   - `ingestEnv({ t, temp, hum, gas })`
   - `onMotion('B3', distanceCm)` cho từng cảm biến siêu âm, rồi `tickAutoLights()` theo chu kỳ
   - `setOccupied('B3', true, fieldUT)` khi cảm biến từ trường đổi trạng thái
   - `pressFireButton()` khi nút báo cháy tại chỗ được nhấn
3. Viết phần gửi lệnh trong `sendCommand()` ở `services/device.js`.

## Thêm tab mới

1. Tạo `src/views/TenView.js` trả về `{ el, update(state) }`.
2. Thêm một dòng vào mảng `VIEWS` trong `App.js` (id, nhãn, icon Phosphor, badge nếu cần). Đặt `inTabs: false` nếu không muốn hiện trên thanh tab.

Thanh tab nên giữ tối đa 5 mục để vừa màn hình điện thoại. Nội dung mới nên gộp vào tab có sẵn hoặc đưa lên header.
