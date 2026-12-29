let isVegOnly = false;

// Yêu cầu 3: Hàm filterMenu() sử dụng getElementsByClassName()
function filterMenu() {
  // Lấy toàn bộ các thẻ chứa món ăn thông qua ClassName chung
  const allItems = document.getElementsByClassName("menu-item");
  const filterBtn = document.getElementById("filterBtn");

  isVegOnly = !isVegOnly; // Đảo trạng thái bộ lọc

  // Lặp qua danh sách HTMLCollection
  for (let i = 0; i < allItems.length; i++) {
    const item = allItems[i];
    
    if (isVegOnly) {
      // Nếu đang bật chế độ chỉ hiện món Chay, kiểm tra xem item có class 'veg' không
      if (!item.classList.contains("veg")) {
        item.classList.add("hidden"); // Ẩn món mặn
      }
      filterBtn.innerText = "Filter: Show All Items";
      filterBtn.style.backgroundColor = "#f59e0b"; // Đổi màu nút sang vàng
    } else {
      // Bỏ ẩn toàn bộ thực đơn
      item.classList.remove("hidden");
      filterBtn.innerText = "Filter: Vegetarian Only";
      filterBtn.style.backgroundColor = "#10b981"; // Trả lại màu xanh
    }
  }
}
