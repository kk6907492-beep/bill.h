# Mobile Shop Billing System

A mobile phone and accessories billing website built with HTML, CSS, JavaScript, Python (Flask), and SQLite. The home page links to invoice billing and phone stock management.

## Features
- Home page with links to billing and phone inventory
- Customer name, phone number, address, and optional GSTIN
- Invoice date and multiple products/accessories
- Quantity, unit price, and GST rate per item
- Separate phone-stock page to record each phone with its unique 15-digit IMEI
- Select an in-stock phone IMEI on an invoice; saving the invoice marks that phone sold
- Bill-level discount and automatic totals
- Save invoices to SQLite and view recent invoices
- Print bills from the browser

## Run the Python server locally
1. Install Python 3.10 or newer.
2. Open a terminal in this project folder.
3. (Optional) Create and activate a virtual environment: `python3 -m venv .venv` and `source .venv/bin/activate` (Windows: `py -m venv .venv` and `.venv\\Scripts\\activate`).
4. Install dependencies: `pip install -r requirements.txt`.
5. Start the Flask server: `python server.py`.
6. Open http://127.0.0.1:5000 for the home page.

Routes: `/` home, `/billing` invoice entry, `/stock` phone inventory. The `billing.db` database is created automatically when the server starts. Existing databases receive the phone-stock table automatically. The built-in Flask server is intended for local development; use a production WSGI server when deploying publicly.

## Important
This starter app is not certified GST accounting software. Confirm tax rates, invoice numbering, place-of-supply rules, HSN/SAC, CGST/SGST/IGST treatment, and statutory invoice fields with an accountant before using it for official invoices. It currently calculates a simple GST percentage per line and does not split CGST/SGST/IGST.
