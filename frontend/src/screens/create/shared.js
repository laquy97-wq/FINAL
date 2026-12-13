/* Dùng chung cho các màn đăng bài: bản nháp, nhãn quyền riêng tư vị trí, bài vừa đăng. */
(function () {
  var NOTES = [SB.t('Mọi người thấy tên hoặc địa chỉ của vị trí bạn ghim.'), SB.t('Mọi người chỉ thấy khu vực, không thấy tên hay địa chỉ.'), SB.t('Bài đăng không hiện địa điểm.')];
  var VIS = [SB.t('Tên / địa chỉ'), SB.t('Khu vực'), SB.t('Ẩn')];
  SB.locationOptions = { labels: VIS, notes: NOTES };
  var newDraft = function () { return { photos: [], cover: 0, score: 7, caption: '', place: '', address: '', area: '', lat: null, lng: null, locVis: null, sponsored: false }; };

  SB.create = {
    NOTES: NOTES, VIS: VIS,
    go: function (p) { SB.router.go(p); },
    /* bản nháp đang soạn (tạo mới nếu chưa có) */
    draft: function () { return SB.draft || (SB.draft = newDraft()); },
    /* bài vừa đăng xong, màn "Đã đăng" đọc từ đây */
    lastPost: null
  };
})();
