// Yêu cầu 5: Hàm changeColor() sử dụng getElementById()
function changeColor() {
  const table = document.getElementById("partsTable");
  // Chuyển đổi qua lại (toggle) class màu đỏ
  table.classList.toggle("text-red");
}