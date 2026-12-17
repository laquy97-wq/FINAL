# SnapBite: mã nguồn đầy đủ (frontend + backend)

## Chạy nhanh bằng Docker
    docker compose up --build
Mở http://localhost:3000. Lần đầu cần mạng để tải thư viện và model nhận diện đồ ăn.
Chờ dòng "Đã sẵn sàng nhận diện đồ ăn." rồi hãy đăng bài.

## Chạy không dùng Docker (Node 22.9+, PostgreSQL 14+)
    createdb snapbite
    cd backend
    npm install
    cp .env.example .env      # sửa DATABASE_URL
    npm start                 # tự tạo bảng, mở http://localhost:3000

Không cần chạy riêng frontend: backend phục vụ luôn giao diện và tự bật chế độ máy chủ.
Sửa giao diện xong thì chạy `node frontend/build.js`.

## Chạy test (nên chạy trước khi triển khai)
    docker compose -f docker-compose.test.yml up -d      # database riêng cho test, cổng 5433
    cd backend && npm install
    TEST_DATABASE_URL=postgres://snapbite:snapbite@localhost:5433/snapbite_test npm test
Test **xóa sạch** database mà nó nối tới, nên tên database bắt buộc có chữ `test`, nếu không test tự dừng.
Không đặt `TEST_DATABASE_URL` thì chỉ chạy phần unit test (tìm món, lọc ảnh). Phần Live Photo cần `ffmpeg`.
Test dùng điểm giả thay cho model nhận diện ảnh, nên **không** kiểm tra độ chính xác của model.

## Cấu trúc (mỗi file một việc)
Muốn sửa gì thì mở đúng file đó.

    backend/src/
      server.js            khởi động: nối database, mở cổng
      config.js            mọi biến môi trường (.env)
      app.js               ghép route + middleware thành máy chủ
      schema.sql           bảng database (tự chạy khi khởi động)
      http/                body.js  context.js (người dùng, cookie, thông báo)  guard.js (CORS/CSRF)
                           router.js  files.js (giao diện, ảnh, video)
      routes/              mỗi file một nhóm API; danh sách ở routes/index.js
                           auth  profile  follows  settings  posts  reactions
                           places  comments  moderation  messages  notifications  push  admin
    backend/src/admin.html trang quản trị duyệt báo cáo (mở /admin)
      services/            logic không dính HTTP
                           foodCheck.js    chặn ảnh không có đồ ăn và ảnh phản cảm (CLIP)
                           pages/legal.js  chính sách bảo mật, điều khoản, trang xóa tài khoản
                           textFilter.js   lọc từ thô tục (7 ngôn ngữ), gắn cờ link / số điện thoại
                           moderation.js   báo cáo, tự ẩn khi đủ 3 người báo, gắn cờ tự động
                           dishSearch.js   nhận diện tên món; thêm món ở dishes.js
                           search.js       câu lệnh tìm bài đăng
                           postMedia.js    kiểm tra ảnh + Live của bài đăng
                           postFields.js   kiểm tra điểm, mô tả, vị trí
                           images.js  video.js  push.js  otp.js
      views.js             biến dữ liệu DB thành JSON cho giao diện (ẩn vị trí theo quyền riêng tư)
      queries.js           truy vấn dùng chung
      lib.js               mật khẩu, mã, giới hạn tần suất, lỗi
    backend/test/          unit test (npm test)

    frontend/src/
      config.js            apiBaseUrl, mã quốc gia, số ảnh tối đa, key Google Maps
      api/                 local.js (dữ liệu trên máy) và http.js (gọi backend; danh sách endpoint)
      core/                app.js (router, phân quyền)  engine.js  device.js (camera, vị trí)
                           live.js (Live Photo)  push.js (thông báo đẩy)  gmaps.js  osm.js
                           phone.js  crop.js  theme.js  i18n.js  prefs.js  util.js
      screens/             account  feed  discover  social
                           create/  shared.js capture.js post.js location.js
      templates/           giao diện từng màn hình (HTML)
      lang/strings.txt     bản dịch 7 ngôn ngữ
      styles.css
    frontend/public/       sw.js (thông báo đẩy), manifest, biểu tượng
    frontend/build.js      gộp src/ thành dist/index.html (danh sách file ở đầu build.js)

### Việc hay làm
- **Thêm món cho tìm kiếm:** `backend/src/services/dishes.js`.
- **Chỉnh độ nghiêm của lọc ảnh:** `THRESHOLDS` trong `services/foodCheck.js`.
- **Thêm API:** tạo `routes/ten.js`, thêm vào `routes/index.js`, rồi thêm dòng tương ứng vào `frontend/src/api/http.js`.
- **Thêm màn hình:** tạo `templates/Ten.html` và class trong `screens/`; nếu là file JS mới, thêm vào danh sách ở `build.js`.
- **Sửa chữ:** `lang/strings.txt` (mỗi dòng `vi|en|fr|es|zh|th|id`), rồi `node frontend/build.js`.

## Thông báo đẩy và Live Photo
- **Thông báo đẩy:** hiện cả khi đã đóng app (thích, lưu, bình luận, theo dõi, tin nhắn), theo cài đặt thông báo của người dùng và đúng ngôn ngữ họ chọn. Cần **https** (hoặc localhost). Trên iPhone, người dùng phải thêm app vào Màn hình chính rồi mở từ đó. Nên đặt `VAPID_SUBJECT=mailto:email-của-bạn` trong `.env`.
- **Live Photo:** bấm nút Live ở màn chụp, app quay khoảng 2,5 giây không tiếng. Máy chủ đổi về MP4 vuông 720px (cần `ffmpeg`, Docker đã cài sẵn), xóa metadata, và kiểm tra đoạn quay cũng có món ăn. Người xem bấm nhãn LIVE để phát. Camera dự phòng (mở app camera của máy) chưa hỗ trợ Live.
- Khác Live Photo của iPhone: không có tiếng, không tự phát khi giữ ảnh.

## Thay đổi trong frontend
- `api/http.js`: dịch thông báo lỗi của máy chủ theo ngôn ngữ đang chọn.
- `core/device.js`: hiện mã xác thực khi máy chủ ở chế độ thử.
- `screens/social.js`: dịch dòng "Đã gửi một món".
- Đã đồng bộ với frontend bản 12/12 (bản đồ gom bài theo quán, chia trang 20 quán, bố cục màn chụp).
- `lang/strings.txt`: thêm câu mới cho 7 ngôn ngữ (nên nhờ người bản ngữ xem lại).

## Chia sẻ ra ngoài app
- Nút "Chia sẻ ra ngoài app" gửi **ảnh thẻ** (ảnh món, điểm, tên quán, mô tả) + lời nhắn + liên kết qua menu chia sẻ của điện thoại (Zalo, Messenger, Facebook...). Máy không gửi được ảnh thì gửi lời nhắn + liên kết. Máy tính không có menu chia sẻ thì sao chép lời nhắn.
- "Lưu ảnh chia sẻ" tải ảnh thẻ về máy (trong APK thì mở menu chia sẻ để chọn Lưu).
- Liên kết có dạng `https://địa-chỉ-của-bạn/p/<id>`: trang này có thẻ xem trước (og:image, tên quán, điểm) nên Zalo/Facebook hiện ảnh thay vì link trơ, và có nút "Mở trong SnapBite". Trang tôn trọng quyền của khách: bài bị ẩn, bị khóa hoặc đã xóa trả 404, vị trí ẩn theo cài đặt riêng tư. Nhớ đặt `PUBLIC_URL` đúng địa chỉ HTTPS thật.
- Vẽ ảnh thẻ: `frontend/src/core/share.js`. Trang xem trước: `backend/src/http/sharePage.js`.

## Trang pháp lý (cửa hàng ứng dụng yêu cầu)
- Máy chủ có sẵn 3 trang công khai, tiếng Việt và tiếng Anh (thêm `?lang=en`): `/privacy` (chính sách bảo mật), `/terms` (điều khoản sử dụng), `/delete-account` (đăng nhập rồi xóa vĩnh viễn tài khoản và dữ liệu, dùng làm "đường dẫn xóa tài khoản" cho Google Play).
- Đặt `OPERATOR_NAME` (tên cá nhân/công ty vận hành) và `CONTACT_EMAIL` (email hỗ trợ). Không đặt thì trang hiện chỗ trống và server cảnh báo khi khởi động.
- Nội dung ở `backend/src/pages/legal.js` là **bản mẫu viết theo đúng cách app đang hoạt động** (dữ liệu thu thập, vị trí, tin nhắn riêng không bị quét, xóa dữ liệu, nhà cung cấp bên thứ ba). Nhờ luật sư xem lại trước khi nộp. Các lựa chọn bạn cần xác nhận: độ tuổi tối thiểu `MIN_AGE` (đang 16), cam kết xử lý báo cáo trong 24 giờ, luật áp dụng là pháp luật Việt Nam. Nếu bạn thêm dịch vụ bên thứ ba (quảng cáo, thống kê...) phải cập nhật chính sách.
- Link dán vào Play Console / App Store Connect: `https://địa-chỉ-của-bạn/privacy` và `https://địa-chỉ-của-bạn/delete-account`.

## Kiểm duyệt nội dung
- **Chữ:** `services/textFilter.js` chặn từ thô tục (vi, en, fr, es, zh, th, id; bắt cả viết không dấu, "đ.m", "f u c k", "sh1t") trong chú thích, tên quán, địa chỉ, bình luận, tên, ID và tiểu sử. **Tin nhắn riêng không bị đọc hay lọc.** Thêm từ của bạn: biến `EXTRA_BANNED_WORDS` (cách nhau dấu phẩy). Link và số điện thoại không bị chặn, chỉ tạo báo cáo tự động ("cờ tự động") cho quản trị viên.
- **Ảnh:** CLIP chạy thêm nhóm nhãn phản cảm (`UNSAFE_LABELS`, ngưỡng `THRESHOLDS.unsafe` trong `foodCheck.js`) cho ảnh đăng, khung hình Live, ảnh đại diện và ảnh bìa. Chỉ cần một khung hình Live phản cảm là từ chối cả đoạn.
- **Tự ẩn:** bài hoặc bình luận có từ 3 người KHÁC NHAU báo cáo thì tự ẩn (đổi ở `AUTO_HIDE_REPORTS` trong `services/moderation.js`). Tác giả vẫn thấy và được báo bài đang chờ xét duyệt.
- **Trang quản trị:** đặt `ADMIN_TOKEN` (ít nhất 20 ký tự, ngẫu nhiên) rồi mở `https://địa-chỉ-của-bạn/admin`, nhập mã đó. Xem báo cáo chưa xử lý, ẩn / khôi phục / xóa bài và bình luận, khóa / mở khóa tài khoản (khóa là đăng xuất mọi thiết bị), hoặc bấm "Bỏ qua". Không đặt `ADMIN_TOKEN` thì trang và API quản trị tắt hẳn. Không chia sẻ mã này.
- Quản trị viên nên xử lý báo cáo thường xuyên (cửa hàng ứng dụng thường yêu cầu xử lý trong vòng 24 giờ).

## Triển khai
- Hosting cần chạy được Node 22.9+, PostgreSQL và `ffmpeg` (Dockerfile đã gồm). Nền tảng chạy Docker (Render, Fly.io, Railway, VPS...) dùng `Dockerfile` ở thư mục gốc.
- Kiểm tra sức khỏe: `GET /v1/health` (trả `{"ok":true}` khi nối được database).
- Thư mục `backend/uploads/` chứa ảnh và video người dùng: phải gắn ổ đĩa bền (volume), nếu không sẽ mất khi khởi động lại.
- Model nhận diện ảnh tải về ở lần chạy đầu (khoảng vài chục MB); nên gắn volume cho `node_modules/@huggingface/transformers/.cache` như trong `docker-compose.yml`.
- Máy chủ chỉ có một tiến trình; chạy nhiều bản cùng lúc thì giới hạn tần suất không còn đúng.

## Trước khi mở cho người khác dùng
1. **Gửi mã xác thực:** email đặt `EMAIL_PROVIDER` (resend hoặc brevo) + `EMAIL_API_KEY` + `EMAIL_FROM`; số điện thoại (SMS) đặt `OTP_WEBHOOK_URL`. Rồi bỏ `DEV_SHOW_OTP`.
2. **HTTPS:** bắt buộc để camera chạy trên điện thoại. Đặt `NODE_ENV=production`, `TRUST_PROXY=1` nếu sau proxy.
3. Đổi mật khẩu PostgreSQL, sao lưu database và thư mục `uploads/`.
4. Thử khoảng 100 ảnh thật rồi chỉnh `THRESHOLDS` trong `foodCheck.js`.
5. Đặt `ADMIN_TOKEN` và xem `/admin` mỗi ngày để xử lý báo cáo. Chỉnh ngưỡng `unsafe` và danh sách từ cấm bằng dữ liệu thật; không bộ lọc nào bắt hết được.
6. Giới hạn tần suất lưu trong bộ nhớ: chỉ đúng khi chạy một máy chủ.

## Đã kiểm tra và chưa kiểm tra
Đã chạy: API với PostgreSQL 16 thật, giao diện trên Chromium (camera giả: chụp, quay Live, đăng, phát lại, tìm kiếm), chữ ký VAPID, chuyển video bằng ffmpeg.
Khi chạy thử, thư viện `pg` được thay bằng client tạm và model CLIP bằng điểm giả.
Phần kiểm duyệt có test riêng (`test/moderation.test.js`, `textFilter.test.js`) với điểm CLIP giả: độ chính xác lọc ảnh phản cảm bằng model thật **chưa được đo**, và giao diện báo lỗi mới chưa thử trên trình duyệt.
**Chưa chạy:** `npm install` với thư viện `pg` thật (bộ test đã chạy qua một lớp thay thế tạm cho `pg`), thông báo đẩy thật qua Google/Apple (chỉ thử đến bước gửi), quay Live trên iPhone Safari, thư viện `pg`, model CLIP thật, Docker, điện thoại thật.

## Sửa bài đã đăng
Sau khi đăng chỉ sửa được **tên quán**, **mô tả** và **xóa bớt ảnh** (phải còn ít nhất 1 ảnh). Không thêm ảnh, không đổi địa điểm, điểm số, mức hiển thị vị trí. Mỗi lần sửa được ghi vào bảng `edits` (nội dung cũ/mới, số ảnh đã xóa, thời gian), cả bài và bình luận. Chủ nội dung xem qua `GET /v1/posts/:id/edits`, `GET /v1/comments/:id/edits` (màn "Lịch sử chỉnh sửa"); người khác chỉ thấy `editedAt`; quản trị viên thấy trong `/admin` khi có báo cáo. Gửi lại đúng nội dung cũ thì không ghi. Luật này được máy chủ ép ở `PATCH /v1/posts/:id` (client gửi gì khác cũng bị bỏ qua / bị từ chối 400).

## Đăng nhập Facebook / Google và xác minh số điện thoại
Giao diện mới đăng ký bằng email + mật khẩu, Facebook hoặc Google; số điện thoại được xác minh ở bước sau (`/v1/account/phone/request|verify`).
Cần đặt biến môi trường: `FACEBOOK_APP_ID` + `FACEBOOK_APP_SECRET` (cả hai), `GOOGLE_CLIENT_ID`. Không đặt thì nút tương ứng báo "chưa được cấu hình". Gửi SMS cần `OTP_WEBHOOK_URL` (hoặc `DEV_SHOW_OTP=1` khi thử).
