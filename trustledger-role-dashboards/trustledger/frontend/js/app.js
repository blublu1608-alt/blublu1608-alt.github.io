const statusElement = document.querySelector('#status');
fetch('http://localhost:3000/api/health')
  .then((response) => response.json())
  .then((data) => { statusElement.textContent = JSON.stringify(data, null, 2); })
  .catch(() => { statusElement.textContent = 'API unavailable. Start the backend at http://localhost:3000.'; });
