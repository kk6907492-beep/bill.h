"use strict";

const itemsList = document.querySelector("#items-list");
const invoiceForm = document.querySelector("#invoice-form");
const discountInput = document.querySelector("#discount");
const toast = document.querySelector("#toast");
let toastTimer;

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(amount);
}

function addItem(description = "", price = "", quantity = "1", gstRate = "18") {
  const row = document.createElement("tr");
  row.innerHTML = `
    <td><input class="item-input item-description" type="text" aria-label="Item description" placeholder="e.g. Smartphone, case, screen protector" value="${escapeAttribute(description)}"></td>
    <td class="number-col"><input class="item-input item-number unit-price" type="number" min="0" step="0.01" inputmode="decimal" aria-label="Unit price in rupees" placeholder="0.00" value="${escapeAttribute(price)}"></td>
    <td class="number-col"><input class="item-input item-number item-qty" type="number" min="1" step="1" inputmode="numeric" aria-label="Quantity" value="${escapeAttribute(quantity)}"></td>
    <td class="number-col"><input class="item-input item-number gst-rate" type="number" min="0" max="100" step="0.01" inputmode="decimal" aria-label="GST percentage" value="${escapeAttribute(gstRate)}"></td>
    <td class="row-amount">${formatCurrency(0)}</td>
    <td><button class="remove-item" type="button" aria-label="Remove item">&times;</button></td>
  `;
  itemsList.append(row);
}

function escapeAttribute(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function calculateTotals() {
  let subtotal = 0;
  const taxableItems = [];

  itemsList.querySelectorAll("tr").forEach((row) => {
    const price = Math.max(0, Number(row.querySelector(".unit-price").value) || 0);
    const quantity = Math.max(1, Number(row.querySelector(".item-qty").value) || 1);
    const gstRate = Math.min(100, Math.max(0, Number(row.querySelector(".gst-rate").value) || 0));
    const amount = price * quantity;
    subtotal += amount;
    taxableItems.push({ amount, gstRate });
    row.querySelector(".row-amount").textContent = formatCurrency(amount);
  });

  const discount = Math.min(subtotal, Math.max(0, Number(discountInput.value) || 0));
  const taxableAmountRatio = subtotal > 0 ? (subtotal - discount) / subtotal : 0;
  const gstTotal = taxableItems.reduce(
    (sum, item) => sum + item.amount * taxableAmountRatio * item.gstRate / 100,
    0,
  );
  const payable = Math.max(0, subtotal - discount + gstTotal);
  document.querySelector("#subtotal").textContent = formatCurrency(subtotal);
  document.querySelector("#gst-total").textContent = formatCurrency(gstTotal);
  document.querySelector("#grand-total").textContent = formatCurrency(payable);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3200);
}

function createInvoiceNumber() {
  const today = new Date();
  const datePart = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `INV-${datePart}-${suffix}`;
}

const currentDate = new Date();
document.querySelector("#invoice-date").value = [
  currentDate.getFullYear(),
  String(currentDate.getMonth() + 1).padStart(2, "0"),
  String(currentDate.getDate()).padStart(2, "0"),
].join("-");
document.querySelector("#invoice-number").textContent = createInvoiceNumber();
addItem();
calculateTotals();

document.querySelector("#add-item").addEventListener("click", () => {
  addItem();
  itemsList.lastElementChild.querySelector(".item-description").focus();
});

itemsList.addEventListener("input", calculateTotals);
itemsList.addEventListener("click", (event) => {
  const removeButton = event.target.closest(".remove-item");
  if (!removeButton) return;

  if (itemsList.children.length === 1) {
    showToast("An invoice needs at least one item.");
    return;
  }

  removeButton.closest("tr").remove();
  calculateTotals();
});

discountInput.addEventListener("input", calculateTotals);
discountInput.addEventListener("change", () => {
  const subtotal = [...itemsList.querySelectorAll(".unit-price")]
    .reduce((sum, input, index) => sum + Math.max(0, Number(input.value) || 0)
      * Math.max(1, Number(itemsList.querySelectorAll(".item-qty")[index].value) || 1), 0);
  discountInput.value = Math.min(subtotal, Math.max(0, Number(discountInput.value) || 0)).toFixed(2);
  calculateTotals();
});

invoiceForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!invoiceForm.reportValidity()) return;

  const hasItem = [...itemsList.querySelectorAll(".item-description")]
    .some((input) => input.value.trim());
  if (!hasItem) {
    showToast("Add a description for at least one item before printing.");
    itemsList.querySelector(".item-description").focus();
    return;
  }

  const gstin = document.querySelector("#customer-gstin").value.trim();
  if (gstin && !/^[0-9A-Z]{15}$/i.test(gstin)) {
    document.querySelector("#customer-gstin").setCustomValidity("Enter a valid 15-character GSTIN, or leave this field blank.");
    document.querySelector("#customer-gstin").reportValidity();
    return;
  }
  document.querySelector("#customer-gstin").setCustomValidity("");
  window.print();
});

document.querySelector("#customer-gstin").addEventListener("input", (event) => {
  event.currentTarget.setCustomValidity("");
});
