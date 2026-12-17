# SnapBite – frontend

Web app di động (HTML/CSS/JavaScript thuần, không cần cài thư viện), dựng từ bản thiết kế 49 màn hình.

## Chạy
    node serve.js          # mở http://localhost:5173
    node build.js          # chạy lại sau khi sửa file trong src/

Có thể mở thẳng `dist/index.html` bằng Chrome trên máy tính.

Ảnh đại diện và ảnh bìa chọn từ thư viện (trong Chỉnh sửa hồ sơ), có màn cắt ảnh; ảnh trong bài đăng chỉ chụp trực tiếp.

## Camera không mở?
Trên iPhone, xem trực tiếp chỉ chạy qua địa chỉ https. Mở file hoặc địa chỉ IP trong mạng (http) sẽ chuyển sang camera của máy.

- Khung xem trước trong ứng dụng chat chặn camera: tải file về rồi mở bằng trình duyệt.
- Trên điện thoại: đưa thư mục `dist/` lên một hosting `https` (ví dụ kéo thả vào app.netlify.com/drop) rồi mở link.
- Đã từng bấm "Chặn": bấm biểu tượng ổ khóa cạnh địa chỉ trang và cho phép Camera.
- Điện thoại không mở được camera trong trang thì nút chụp sẽ mở app camera của máy (chỉ nhận ảnh vừa chụp,
  kiểm soát lỏng hơn camera trong app).

## Bản đồ
- Có `googleMapsApiKey` (Maps JavaScript API, bật thanh toán): dùng Google Maps. Giới hạn key theo tên miền và theo API.
- Chưa có key (mặc định), chạy qua http/https: bản đồ OpenStreetMap, kéo bằng một ngón, có ghim vị trí thật.
  Máy chủ miễn phí này chỉ hợp để thử và dùng ít
  (https://operations.osmfoundation.org/policies/tiles/); khi ra mắt nên dùng Google key hoặc nhà cung cấp tile trả phí.
- Mở từ file:// (hoặc đặt `keylessMap: 'google'`): khung Google Maps nhúng, phải dùng hai ngón, không có ghim.
- "Chỉ đường" mở Google Maps.

## Mã vùng và vị trí
- Đăng ký, đăng nhập, quên mật khẩu chọn được mã vùng (danh sách trong `src/core/phone.js`). Số lưu và gửi lên
  máy chủ dạng `+<mã vùng><số>`; tài khoản cũ không có mã vùng được hiểu là +84.
- Chỉ khi đăng bài mới có ghim vị trí. Khám phá quanh đây luôn tính theo vị trí thiết bị, không đổi được.

## Lần mở đầu tiên
Người chưa đăng nhập thấy trang chào mừng một lần; các lần sau mở app là vào thẳng Khám phá.

## Cấu trúc
    src/config.js       cấu hình (apiBaseUrl, mã quốc gia, số ảnh tối đa, key Google Maps)
    src/templates/      giao diện từng màn hình
    src/screens/        logic màn hình (tài khoản, bảng tin, đăng bài, khám phá, xã hội)
    src/api/local.js    dữ liệu lưu trên máy (IndexedDB), bắt đầu trống
    src/api/http.js     gọi máy chủ thật; danh sách endpoint là hợp đồng cho backend
    src/core/           router, phân quyền, camera, vị trí, Google Maps

## Hai chế độ dữ liệu
- `apiBaseUrl` để trống: chế độ cục bộ để phát triển và chạy thử. Dữ liệu chỉ nằm trên một trình duyệt,
  nhiều người dùng không thấy nhau. Mã xác thực là số ngẫu nhiên hiện ngay trên màn hình (chưa có máy chủ gửi SMS/email).
- Điền `apiBaseUrl`: mọi thao tác gọi máy chủ. Máy chủ phải trả JSON cùng hình dạng với `pubUser`/`pubPost`
  trong `local.js`, đăng nhập bằng cookie HttpOnly, nhận ảnh dạng data URL, và tự kiểm tra quyền,
  quyền riêng tư vị trí, OTP, giới hạn tần suất.

## Chưa làm
- Live Photo (đã ẩn nút và nhãn).
- Đổi toạ độ thành địa chỉ.
- Thông báo đẩy thật (cần máy chủ).
- Điều khoản và chính sách quyền riêng tư trong app là bản nháp ngắn, cần soạn lại trước khi phát hành.

## Ngôn ngữ và giao diện
- 7 ngôn ngữ: Tiếng Việt (gốc), English, Français, Español, 中文, ไทย, Bahasa Indonesia. Lần đầu mở, app tự chọn theo quốc gia của thiết bị (suy từ múi giờ và ngôn ngữ máy, không xin quyền); không nhận ra thì dùng `fallbackLang` trong `src/config.js`.
- Lần đầu mở có màn chọn ngôn ngữ và giao diện (đã chọn sẵn theo quốc gia), sau đó mới tới trang chào mừng.
- Đổi tay: nút quả địa cầu (Chào mừng, Đăng nhập, Khám phá) hoặc Cài đặt → "Ngôn ngữ và giao diện". Có mục "Tự động theo quốc gia".
- Giao diện: Sáng, Tối, Theo hệ thống (tự đổi khi máy đổi). Lựa chọn được nhớ trên máy.
- Bản dịch nằm ở `src/lang/strings.txt` (mỗi dòng `vi|en|fr|es|zh|th|id`, câu tiếng Việt là khóa). Sửa xong chạy `node build.js`. Thêm chữ mới: dùng `SB.t('câu tiếng Việt')` trong JS hoặc ghi thẳng tiếng Việt trong template rồi thêm dòng dịch.
- Dữ liệu người dùng (tên, mô tả, bình luận) không dịch.


## Đóng gói APK và nút back / vuốt back

Khi chạy trong vỏ APK, cử chỉ vuốt cạnh màn hình và nút back của Android do vỏ xử lý, không phải trang web. Nếu vỏ chỉ gọi `finish()` thì mọi lần back đều thoát app.

- Capacitor và Cordova: SnapBite đã tự nghe `backButton` / `backbutton`, lùi từng trang rồi chỉ thoát khi ở trang gốc.
- Vỏ WebView tự viết: gọi `SB.nativeBack()` trong `onBackPressed`. Hàm trả `true` nếu app đã lùi một trang, `false` nếu đang ở trang gốc.

```kotlin
override fun onBackPressed() {
    webView.evaluateJavascript("window.SB && SB.nativeBack()") { r ->
        if (r != "true") super.onBackPressed()
    }
}
```

## Đăng nhập và xác minh tài khoản

- Đăng nhập và đăng ký bằng **email + mật khẩu**, **Facebook** hoặc **Google**. Không còn đăng nhập bằng số điện thoại.
- **Số điện thoại** được thêm ở bước *Xác minh tài khoản* (hiện sau khi đăng ký, bấm "Để sau" nếu chưa muốn; về sau vào Cài đặt → Xác minh tài khoản).
- Facebook: điền `facebookAppId` trong `config.js` (hoặc `window.SNAPBITE_CONFIG`). Trong cài đặt ứng dụng Facebook, thêm tên miền của app vào danh sách được phép. Chưa điền thì nút Facebook báo "chưa được cấu hình".
  - Trong APK Capacitor, cửa sổ đăng nhập của Facebook SDK web có thể không mở ổn định; nên dùng plugin Facebook Login cho Capacitor rồi gọi `SB.api.loginFacebook({ id, name, email, token })` với kết quả nhận được.
- Google: tạo OAuth Client ID loại Web tại console.cloud.google.com, thêm tên miền của app vào "Authorized JavaScript origins", rồi điền `googleClientId` trong `config.js`. Chưa điền thì nút Google báo "chưa được cấu hình".
  - Google chặn đăng nhập OAuth trong WebView nhúng (APK). Với APK hãy dùng plugin Google Sign-In cho Capacitor rồi gọi `SB.api.loginGoogle({ id, name, email, token })`.
  - Máy chủ thật: `POST /auth/google` nhận `accessToken`, máy chủ tự kiểm tra với Google.
  - Chế độ cục bộ tin thông tin Facebook trả về. Với máy chủ thật, `POST /auth/facebook` nhận `accessToken` và máy chủ phải tự kiểm tra với Facebook.
- Máy chủ thật cần thêm: `POST /auth/facebook`, `POST /account/phone/request` `{ phone }`, `POST /account/phone/verify` `{ code }`; `GET /me` trả thêm `phone` và `verified`.
