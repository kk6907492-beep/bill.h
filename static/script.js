const itemsBody = document.getElementById("itemsBody");
const money = n => "₹" + Number(n || 0).toFixed(2);

function addItem(name = "", qty = 1, price = 0, gst = 0) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input class="product-name" aria-label="Product name" placeholder="Mobile / charger / case" value="${escapeAttr(name)}" required></td>
    <td><input class="qty" aria-label="Quantity" type="number" min="1" step="1" value="${qty}"></td>
    <td><input class="price" aria-label="Price" type="number" min="0" step="0.01" value="${price}"></td>
    <td><input class="gst" aria-label="GST percent" type="number" min="0" max="100" step="0.01" value="${gst}"></td>
    <td class="amount">₹0.00</td>
    <td><button type="button" class="remove" aria-label="Remove item">×</button></td>`;
  tr.querySelectorAll("input").forEach(input => input.addEventListener("input", calculate));
  tr.querySelector(".remove").addEventListener("click", () => { tr.remove(); calculate(); });
  itemsBody.appendChild(tr);
  calculate();
}
function escapeAttr(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}
function getItems() {
  return [...itemsBody.querySelectorAll("tr")].map(tr => ({
    name: tr.querySelector(".product-name").value.trim(),
    qty: Number(tr.querySelector(".qty").value),
    price: Number(tr.querySelector(".price").value),
    gst: Number(tr.querySelector(".gst").value)
  }));
}
function calculate() {
  let subtotal = 0, tax = 0;
  [...itemsBody.querySelectorAll("tr")].forEach(tr => {
    const qty = Number(tr.querySelector(".qty").value) || 0;
    const price = Number(tr.querySelector(".price").value) || 0;
    const gst = Number(tr.querySelector(".gst").value) || 0;
    const amount = qty * price;
    subtotal += amount;
    tax += amount * gst / 100;
    tr.querySelector(".amount").textContent = money(amount + amount * gst / 100);
  });
  const discount = Math.max(0, Number(document.getElementById("discount").value) || 0);
  document.getElementById("subtotal").textContent = money(subtotal);
  document.getElementById("taxTotal").textContent = money(tax);
  document.getElementById("discountView").textContent = "− " + money(discount);
  document.getElementById("grandTotal").textContent = money(Math.max(0, subtotal + tax - discount));
}
document.getElementById("addItem").addEventListener("click", () => addItem());
document.getElementById("discount").addEventListener("input", calculate);
document.getElementById("invoiceDate").value = new Date().toISOString().slice(0, 10);
addItem();

document.getElementById("billForm").addEventListener("submit", async event => {
  event.preventDefault();
  const message = document.getElementById("message");
  const items = getItems();
  if (!items.length || items.some(item => !item.name || !Number.isInteger(item.qty) || item.qty < 1 || item.price < 0 || item.gst < 0 || item.gst > 100)) {
    message.textContent = "Please check product names, quantities, prices and GST rates.";
    message.className = "error"; return;
  }
  const payload = {
    customer_name: document.getElementById("customerName").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    address: document.getElementById("address").value.trim(),
    customer_gstin: document.getElementById("customerGstin").value.trim(),
    invoice_date: document.getElementById("invoiceDate").value,
    discount: Number(document.getElementById("discount").value) || 0,
    items
  };
  try {
    const response = await fetch("/api/invoices", {
      method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not save invoice.");
    message.textContent = `Saved successfully. Invoice number: ${result.invoice_no}`;
    message.className = "success";
    loadInvoices();
  } catch (error) {
    message.textContent = error.message + " Make sure the Python server is running.";
    message.className = "error";
  }
});
document.getElementById("printBtn").addEventListener("click", () => window.print());
document.getElementById("refreshInvoices").addEventListener("click", loadInvoices);
document.getElementById("resetBtn").addEventListener("click", () => {
  setTimeout(() => {
    itemsBody.innerHTML = "";
    addItem();
    document.getElementById("invoiceDate").value = new Date().toISOString().slice(0, 10);
    document.getElementById("message").textContent = "";
    calculate();
  }, 0);
});
async function loadInvoices() {
  const tbody = document.getElementById("invoiceList");
  try {
    const response = await fetch("/api/invoices");
    const invoices = await response.json();
    tbody.innerHTML = "";
    if (!invoices.length) {
      tbody.innerHTML = '<tr><td colspan="5">No saved invoices yet.</td></tr>'; return;
    }
    invoices.forEach(invoice => {
      const tr = document.createElement("tr");
      [invoice.invoice_no, invoice.customer_name, invoice.phone, invoice.invoice_date, money(invoice.grand_total)].forEach(value => {
        const td = document.createElement("td"); td.textContent = value; tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  } catch {
    tbody.innerHTML = '<tr><td colspan="5">Could not load invoices. Start the Python server.</td></tr>';
  }
}
loadInvoices();
