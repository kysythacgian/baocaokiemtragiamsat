// Dán vào ĐẦU hàm doPost(e) trong Google Apps Script.
// Đặt token: Project Settings → Script properties → thêm PROXY_TOKEN (cùng giá trị với GAS_TOKEN trên Cloudflare)
function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var expected = PropertiesService.getScriptProperties().getProperty("PROXY_TOKEN");
  if (!expected || data.token !== expected) {
    return ContentService.createTextOutput(
      JSON.stringify({ success: false, message: "Không được phép." })
    ).setMimeType(ContentService.MimeType.JSON);
  }
  delete data.token;
  // ... phần xử lý cũ của bạn (lưu file lên Drive...) dùng biến `data`
}
