const stockForm = document.getElementById("stockForm");
const stockList = document.getElementById("stockList");
const money = value => "₹" + Number(value || 0).toFixed(2);

stockForm.addEventListener("submit", async event => {
  event.preventDefault();
  const message = document.getElementById("stockMessage");
  const payload = {
    model: document.getElementById("model").value.trim(),
    imei: document.getElementById("imei").value.trim(),
    price: Number(document.getElementById("price").value),
    gst: Number(document.getElementById("gst").value)
  };
  try {
    const response = await fetch("/api/stock", {
      method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not add phone to stock.");
    message.textContent = result.message;
    message.className = "success";
    stockForm.reset();
    document.getElementById("price").value = "0";
    document.getElementById("gst").value = "0";
    await loadStock();
  } catch (error) {
    message.textContent = error.message;
    message.className = "error";
  }
});

document.getElementById("refreshStock").addEventListener("click", loadStock);

async function loadStock() {
  try {
    const response = await fetch("/api/stock");
    if (!response.ok) throw new Error("Could not load phone stock.");
    const phones = await response.json();
    stockList.replaceChildren();
    if (!phones.length) {
      stockList.innerHTML = '<tr><td colspan="6">No phones in stock yet.</td></tr>';
      return;
    }
    phones.forEach(phone => {
      const row = document.createElement("tr");
      [phone.model, phone.imei, money(phone.price), `${phone.gst}%`, phone.status === "in_stock" ? "In stock" : "Sold", phone.invoice_no || "—"].forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });
      stockList.appendChild(row);
    });
  } catch (error) {
    stockList.innerHTML = `<tr><td colspan="6">${error.message}</td></tr>`;
  }
}

loadStock();
