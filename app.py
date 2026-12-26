from flask import Flask, request, jsonify, send_from_directory
import json
import re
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
        con.execute("""
            CREATE TABLE IF NOT EXISTS phone_stock (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                model TEXT NOT NULL,
                imei TEXT NOT NULL UNIQUE,
                price REAL NOT NULL,
                gst REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'in_stock'
                    CHECK (status IN ('in_stock', 'sold')),
                invoice_no TEXT
            )
        """)


@app.get("/")
def home():
    return send_from_directory("static", "home.html")


@app.get("/billing")
def billing_page():
    return send_from_directory("static", "index.html")


@app.get("/stock")
def stock_page():
    return send_from_directory("static", "stock.html")


@app.get("/api/stock")
def list_stock():
    available_only = request.args.get("available") == "1"
    query = "SELECT id, model, imei, price, gst, status, invoice_no FROM phone_stock"
    if available_only:
        query += " WHERE status='in_stock'"
    query += " ORDER BY id DESC"
    with db() as con:
        rows = con.execute(query).fetchall()
    return jsonify([dict(row) for row in rows])


@app.post("/api/stock")
def add_stock():
    data = request.get_json(silent=True) or {}
    model = str(data.get("model", "")).strip()
    imei = str(data.get("imei", "")).strip()
    try:
        price = float(data.get("price", 0))
        gst = float(data.get("gst", 0))
        if (not model or not re.fullmatch(r"\d{15}", imei) or
                price < 0 or not 0 <= gst <= 100):
            raise ValueError()
    except (ValueError, TypeError):
        return jsonify(error="Enter a phone model, a 15-digit IMEI, a valid price and GST rate."), 400

    try:
        with db() as con:
            con.execute(
                "INSERT INTO phone_stock (model, imei, price, gst) VALUES (?, ?, ?, ?)",
                (model, imei, price, gst)
            )
    except sqlite3.IntegrityError:
        return jsonify(error="That IMEI is already recorded in stock."), 409
    return jsonify(message="Phone added to stock."), 201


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
    used_imeis = set()
    try:
        with db() as con:
            for item in data["items"]:
                name = str(item.get("name", "")).strip()
                qty = int(item.get("qty", 0))
                price = float(item.get("price", 0))
                gst = float(item.get("gst", 0))
                is_phone = bool(item.get("is_phone"))
                imei = str(item.get("imei", "")).strip()
                if (not name or qty <= 0 or price < 0 or not 0 <= gst <= 100):
                    raise ValueError()
                if is_phone:
                    if qty != 1 or not re.fullmatch(r"\d{15}", imei) or imei in used_imeis:
                        raise ValueError()
                    stock = con.execute(
                        "SELECT model, price, gst FROM phone_stock WHERE imei=? AND status='in_stock'",
                        (imei,)
                    ).fetchone()
                    if stock is None:
                        return jsonify(error=f"IMEI {imei} is not available in stock. Refresh stock and try again."), 409
                    used_imeis.add(imei)
                    name, price, gst = stock["model"], stock["price"], stock["gst"]
                amount = qty * price
                tax = amount * gst / 100
                subtotal += amount
                tax_total += tax
                clean_items.append({
                    "name": name, "qty": qty, "price": price,
                    "gst": gst, "amount": round(amount, 2), "tax": round(tax, 2),
                    **({"imei": imei} if is_phone else {})
                })
            discount = float(data.get("discount", 0) or 0)
            if discount < 0 or discount > subtotal + tax_total:
                raise ValueError()

            grand_total = max(0, subtotal + tax_total - discount)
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
                round(tax_total, 2), round(grand_total, 2), json.dumps(clean_items)
            ))
            invoice_id = cur.lastrowid
            invoice_no = f"MS-{invoice_id:05d}"
            con.execute("UPDATE invoices SET invoice_no=? WHERE id=?", (invoice_no, invoice_id))
            for imei in used_imeis:
                updated = con.execute(
                    "UPDATE phone_stock SET status='sold', invoice_no=? WHERE imei=? AND status='in_stock'",
                    (invoice_no, imei)
                )
                if updated.rowcount != 1:
                    raise sqlite3.IntegrityError("Phone stock changed while saving invoice.")
    except (ValueError, TypeError):
        return jsonify(error="Check product names, quantities, prices, GST rates and discount."), 400
    except sqlite3.IntegrityError:
        return jsonify(error="A selected phone is no longer in stock. Refresh the page and try again."), 409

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
