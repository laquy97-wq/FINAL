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
                           places  comments  moderation  messages  notifications  push
      services/            logic không dính HTTP
                           foodCheck.js    chặn ảnh không có đồ ăn (CLIP)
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

## Triển khai
- Hosting cần chạy được Node 22.9+, PostgreSQL và `ffmpeg` (Dockerfile đã gồm). Nền tảng chạy Docker (Render, Fly.io, Railway, VPS...) dùng `Dockerfile` ở thư mục gốc.
- Kiểm tra sức khỏe: `GET /v1/health` (trả `{"ok":true}` khi nối được database).
- Thư mục `backend/uploads/` chứa ảnh và video người dùng: phải gắn ổ đĩa bền (volume), nếu không sẽ mất khi khởi động lại.
- Model nhận diện ảnh tải về ở lần chạy đầu (khoảng vài chục MB); nên gắn volume cho `node_modules/@huggingface/transformers/.cache` như trong `docker-compose.yml`.
- Máy chủ chỉ có một tiến trình; chạy nhiều bản cùng lúc thì giới hạn tần suất không còn đúng.

## Trước khi mở cho người khác dùng
1. **Gửi mã xác thực:** đặt `OTP_WEBHOOK_URL` tới dịch vụ SMS/email, bỏ `DEV_SHOW_OTP`.
2. **HTTPS:** bắt buộc để camera chạy trên điện thoại. Đặt `NODE_ENV=production`, `TRUST_PROXY=1` nếu sau proxy.
3. Đổi mật khẩu PostgreSQL, sao lưu database và thư mục `uploads/`.
4. Thử khoảng 100 ảnh thật rồi chỉnh `THRESHOLDS` trong `foodCheck.js`.
5. Báo cáo vi phạm được lưu ở bảng `reports`; chưa có trang quản trị.
6. Giới hạn tần suất lưu trong bộ nhớ: chỉ đúng khi chạy một máy chủ.

## Đã kiểm tra và chưa kiểm tra
Đã chạy: API với PostgreSQL 16 thật, giao diện trên Chromium (camera giả: chụp, quay Live, đăng, phát lại, tìm kiếm), chữ ký VAPID, chuyển video bằng ffmpeg.
Khi chạy thử, thư viện `pg` được thay bằng client tạm và model CLIP bằng điểm giả.
**Chưa chạy:** `npm install` với thư viện `pg` thật (bộ test đã chạy qua một lớp thay thế tạm cho `pg`), thông báo đẩy thật qua Google/Apple (chỉ thử đến bước gửi), quay Live trên iPhone Safari, thư viện `pg`, model CLIP thật, Docker, điện thoại thật.
