window.SB = window.SB || {};
/* Cấu hình. Để trống apiBaseUrl = chạy "chế độ cục bộ" (dữ liệu lưu trên máy này, không có dữ liệu mẫu). */
SB.config = Object.assign({
  apiBaseUrl: '',          // ví dụ: 'https://api.ten-mien-cua-ban.vn/v1'
  countryCode: '+84',
  fallbackLang: 'vi',      // dùng khi không nhận ra quốc gia lẫn ngôn ngữ của máy
  maxPhotos: 5,
  keylessMap: 'osm',       // khi chưa có key: 'osm' (kéo một ngón, có ghim) hoặc 'google' (khung nhúng, phải dùng hai ngón)
  facebookAppId: '',       // App ID của ứng dụng Facebook (developers.facebook.com). Để trống: nút Facebook báo chưa cấu hình
  googleClientId: '',      // OAuth Client ID (loại Web) từ console.cloud.google.com. Để trống: nút Google báo chưa cấu hình
  googleMapsApiKey: ''     // có key: bản đồ Google đầy đủ, mọi bài là một điểm ghim. Để trống: bản đồ nhúng cơ bản
}, window.SNAPBITE_CONFIG || {});
