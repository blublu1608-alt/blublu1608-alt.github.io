// Yêu cầu 5: Hàm calculateAverage() sử dụng querySelectorAll()
function calculateAverage() {
  // Lấy danh sách tất cả các phần tử có class 'grade-cell'
  const gradeCells = document.querySelectorAll(".grade-cell");
  let total = 0;

  // Lặp qua từng ô, chuyển nội dung text sang số thực (float) và cộng dồn
  gradeCells.forEach(cell => {
    total += parseFloat(cell.innerText);
  });

  // Tính trung bình
  const average = total / gradeCells.length;

  // Hiển thị kết quả (làm tròn đến 2 chữ số thập phân)
  const resultDiv = document.getElementById("resultArea");
  resultDiv.innerText = `Average Grade: ${average.toFixed(2)}`;
}