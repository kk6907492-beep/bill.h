const itemsBody = document.getElementById("itemsBody");
const money = n => "₹" + Number(n || 0).toFixed(2);

function addItem(isPhone = false) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input class="product-name" aria-label="Product name" placeholder="Mobile / charger / case" required></td>
    <td><select class="item-type" aria-label="Product type"><option value="other">Accessory / other</option><option value="phone">Phone (IMEI required)</option></select></td>
    <td><input class="qty" aria-label="Quantity" type="number" min="1" step="1" value="1"></td>
    <td><input class="price" aria-label="Price" type="number" min="0" step="0.01" value="0"></td>
    <td><input class="gst" aria-label="GST percent" type="number" min="0" max="100" step="0.01" value="0"></td>
    <td><select class="imei" aria-label="Phone IMEI" hidden><option value="">Select phone IMEI</option></select><a class="stock-link" href="/stock" hidden>Add phone stock</a></td>
    <td class="amount">₹0.00</td>
    <td><button type="button" class="remove" aria-label="Remove item">×</button></td>`;
  const type = tr.querySelector(".item-type");
  type.value = isPhone ? "phone" : "other";
  tr.querySelectorAll("input").forEach(input => input.addEventListener("input", calculate));
  type.addEventListener("change", () => setPhoneMode(tr, type.value === "phone"));
  tr.querySelector(".imei").addEventListener("change", () => selectStockPhone(tr));
  tr.querySelector(".product-name").addEventListener("input", event => {
    if (/\b(phone|mobile|smartphone|iphone)\b/i.test(event.target.value) && type.value !== "phone") {
      type.value = "phone";
      setPhoneMode(tr, true);
    }
  });
  tr.querySelector(".remove").addEventListener("click", () => { tr.remove(); calculate(); });
  itemsBody.appendChild(tr);
  setPhoneMode(tr, isPhone);
  calculate();
}

async function setPhoneMode(tr, enabled) {
  const imei = tr.querySelector(".imei");
  const stockLink = tr.querySelector(".stock-link");
  const qty = tr.querySelector(".qty");
  imei.hidden = !enabled;
  stockLink.hidden = true;
  qty.readOnly = enabled;
  if (!enabled) {
    imei.value = "";
    tr.querySelector(".product-name").value = "";
    tr.querySelector(".price").value = "0";
    tr.querySelector(".gst").value = "0";
    qty.value = "1";
    calculate();
    return;
  }
  imei.replaceChildren(new Option("Loading stock...", ""));
  try {
    const response = await fetch("/api/stock?available=1");
    if (!response.ok) throw new Error("Could not load phone stock.");
    const stock = await response.json();
    imei.replaceChildren(new Option(stock.length ? "Select phone IMEI" : "No phones in stock", ""));
    stock.forEach(phone => {
      const option = new Option(`${phone.model} — IMEI ${phone.imei}`, phone.imei);
      option.dataset.model = phone.model;
      option.dataset.price = phone.price;
      option.dataset.gst = phone.gst;
      imei.add(option);
    });
    stockLink.hidden = stock.length > 0;
  } catch (error) {
    imei.replaceChildren(new Option("Could not load stock", ""));
    stockLink.hidden = false;
  }
}

function selectStockPhone(tr) {
  const option = tr.querySelector(".imei").selectedOptions[0];
  if (!option.value) return;
  tr.querySelector(".product-name").value = option.dataset.model;
  tr.querySelector(".qty").value = "1";
  tr.querySelector(".price").value = option.dataset.price;
  tr.querySelector(".gst").value = option.dataset.gst;
  calculate();
}

function getItems() {
  return [...itemsBody.querySelectorAll("tr")].map(tr => ({
    name: tr.querySelector(".product-name").value.trim(),
    qty: Number(tr.querySelector(".qty").value),
    price: Number(tr.querySelector(".price").value),
    gst: Number(tr.querySelector(".gst").value),
    is_phone: tr.querySelector(".item-type").value === "phone",
    imei: tr.querySelector(".imei").value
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
document.getElementById("addPhone").addEventListener("click", () => addItem(true));
document.getElementById("discount").addEventListener("input", calculate);
document.getElementById("invoiceDate").value = new Date().toISOString().slice(0, 10);
addItem();

document.getElementById("billForm").addEventListener("submit", async event => {
  event.preventDefault();
  const message = document.getElementById("message");
  const items = getItems();
  if (!items.length || items.some(item => !item.name || !Number.isInteger(item.qty) || item.qty < 1 || item.price < 0 || item.gst < 0 || item.gst > 100 || (item.is_phone && (!item.imei || item.qty !== 1)))) {
    message.textContent = "Check product details. Select an in-stock IMEI for every phone.";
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
    refreshPhoneRows();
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

async function refreshPhoneRows() {
  for (const row of itemsBody.querySelectorAll("tr")) {
    if (row.querySelector(".item-type").value === "phone") await setPhoneMode(row, true);
  }
}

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
