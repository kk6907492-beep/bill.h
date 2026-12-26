from flask import Flask, request, jsonify, send_from_directory
import json
import sqlite3
from pathlib import Path

app = Flask(__name__, static_folder="static")
DB = Path(__file__).with_name("billing.db")


def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    with db() as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS invoices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                invoice_no TEXT UNIQUE NOT NULL,
                customer_name TEXT NOT NULL,
                phone TEXT NOT NULL,
                address TEXT,
                customer_gstin TEXT,
                invoice_date TEXT NOT NULL,
                subtotal REAL NOT NULL,
                discount REAL NOT NULL,
                tax_total REAL NOT NULL,
                grand_total REAL NOT NULL,
                items_json TEXT NOT NULL
            )
        """)


@app.get("/")
def home():
    return send_from_directory("static", "index.html")


@app.post("/api/invoices")
def create_invoice():
    data = request.get_json(silent=True) or {}
    required = ["customer_name", "phone", "invoice_date", "items"]
    if any(not data.get(key) for key in required):
        return jsonify(error="Enter customer name, phone number, date and at least one item."), 400
    if not isinstance(data["items"], list) or not data["items"]:
        return jsonify(error="Add at least one product."), 400

    clean_items = []
    subtotal = tax_total = 0.0
    try:
        for item in data["items"]:
            name = str(item.get("name", "")).strip()
            qty = int(item.get("qty", 0))
            price = float(item.get("price", 0))
            gst = float(item.get("gst", 0))
            if not name or qty <= 0 or price < 0 or not 0 <= gst <= 100:
                raise ValueError()
            amount = qty * price
            tax = amount * gst / 100
            subtotal += amount
            tax_total += tax
            clean_items.append({
                "name": name, "qty": qty, "price": price,
                "gst": gst, "amount": round(amount, 2), "tax": round(tax, 2)
            })
        discount = float(data.get("discount", 0) or 0)
        if discount < 0 or discount > subtotal + tax_total:
            raise ValueError()
    except (ValueError, TypeError):
        return jsonify(error="Check product quantity, price, GST rate and discount."), 400

    grand_total = max(0, subtotal + tax_total - discount)
    with db() as con:
        cur = con.execute("""
            INSERT INTO invoices
            (invoice_no, customer_name, phone, address, customer_gstin, invoice_date,
             subtotal, discount, tax_total, grand_total, items_json)
            VALUES ('TEMP',?,?,?,?,?,?,?,?,?,?)
        """, (
            str(data["customer_name"]).strip(), str(data["phone"]).strip(),
            str(data.get("address", "")).strip(),
            str(data.get("customer_gstin", "")).strip(),
            data["invoice_date"], round(subtotal, 2), round(discount, 2),
            round(tax_total, 2), round(grand_total, 2),
            json.dumps(clean_items)
        ))
        invoice_id = cur.lastrowid
        invoice_no = f"MS-{invoice_id:05d}"
        con.execute("UPDATE invoices SET invoice_no=? WHERE id=?", (invoice_no, invoice_id))
    return jsonify(message="Invoice saved", invoice_no=invoice_no,
                   subtotal=round(subtotal, 2), tax_total=round(tax_total, 2),
                   grand_total=round(grand_total, 2)), 201


@app.get("/api/invoices")
def list_invoices():
    with db() as con:
        rows = con.execute("""
            SELECT id, invoice_no, customer_name, phone, invoice_date, grand_total
            FROM invoices ORDER BY id DESC LIMIT 100
        """).fetchall()
    return jsonify([dict(row) for row in rows])


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
