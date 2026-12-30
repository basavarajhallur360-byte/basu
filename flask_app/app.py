import os
import re
import secrets
import sqlite3
from datetime import datetime, timezone
from functools import wraps
from flask import (
    Flask,
    flash,
    g,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "procurement.db")

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32)

CROPS = [
    "Wheat (Sharbati)",
    "Paddy (Basmati)",
    "Soybean (Yellow)",
    "Maize (Yellow)",
    "Mustard (Rapeseed)",
]
STATES = ["Haryana", "Punjab", "Madhya Pradesh", "Uttar Pradesh"]
APP_STATUSES = [
    "Application Submitted",
    "Under Verification",
    "Approved",
    "Scheduled",
    "Procurement Completed",
    "Rejected",
]
NOTIF_CATEGORIES = [
    "New Schedule",
    "Weather & Date Update",
    "Token Confirmation",
    "Centre Guidelines",
]


def get_db():
    if "db" not in g:
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        g.db = conn
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def mask_govt_id(raw_value: str | None) -> str | None:
    if not raw_value:
        return None
    cleaned = raw_value.strip()
    if not cleaned:
        return None
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) >= 4:
        return f"XXXX-XXXX-{digits[-4:]}"
    return f"XXXX-{cleaned[-4:].upper()}"


def compute_schedule_status(available: int, total: int, requested: str | None = None) -> str:
    if requested == "Closed" or available <= 0:
        return "Closed"
    ratio = (available / total) if total > 0 else 0
    if available <= 10 or ratio <= 0.25:
        return "Filling Fast"
    return "Open"


def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS farmers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            farmer_code TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            mobile TEXT UNIQUE NOT NULL,
            village TEXT NOT NULL,
            district TEXT NOT NULL,
            state TEXT NOT NULL,
            govt_id_masked TEXT,
            land_area_acres REAL NOT NULL,
            main_crop TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS centres (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            centre_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            village TEXT NOT NULL,
            district TEXT NOT NULL,
            state TEXT NOT NULL,
            contact_phone TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS schedules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            centre_id INTEGER NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
            crop_name TEXT NOT NULL,
            msp_rate REAL NOT NULL,
            start_date TEXT NOT NULL,
            last_date TEXT NOT NULL,
            total_slots INTEGER NOT NULL,
            available_slots INTEGER NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            application_id TEXT UNIQUE NOT NULL,
            token_number TEXT UNIQUE NOT NULL,
            farmer_id INTEGER NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
            schedule_id INTEGER NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
            centre_id INTEGER NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
            crop_name TEXT NOT NULL,
            quantity_quintals REAL NOT NULL,
            msp_rate REAL NOT NULL,
            estimated_payout REAL NOT NULL,
            preferred_date TEXT NOT NULL,
            allocated_date TEXT,
            vehicle_number TEXT NOT NULL,
            status TEXT NOT NULL,
            remarks TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            target_farmer_id INTEGER REFERENCES farmers(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS admin_credentials (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            username TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            claimed_at TEXT NOT NULL
        );
        """
    )

    cnt = conn.execute("SELECT COUNT(*) FROM centres").fetchone()[0]
    if cnt == 0:
        now = "2026-12-01T08:00:00Z"
        cur = conn.cursor()
        cur.execute(
            "INSERT INTO centres (centre_code, name, village, district, state, contact_phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("HR-KNL-01", "Karnal New Grain Market — Gate 2", "Nilokheri", "Karnal", "Haryana", "0184-2254102", now),
        )
        c1 = cur.lastrowid
        cur.execute(
            "INSERT INTO centres (centre_code, name, village, district, state, contact_phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("HR-KKR-02", "Kurukshetra APMC Procurement Yard", "Thanesar", "Kurukshetra", "Haryana", "01744-220918", now),
        )
        c2 = cur.lastrowid
        cur.execute(
            "INSERT INTO centres (centre_code, name, village, district, state, contact_phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("PB-KHN-01", "Khanna Asia Grain Mandi", "Samrala", "Ludhiana", "Punjab", "01628-231044", now),
        )
        c3 = cur.lastrowid
        cur.execute(
            "INSERT INTO centres (centre_code, name, village, district, state, contact_phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("MP-SHR-01", "Sehore Krishi Upaj Mandi", "Ashta", "Sehore", "Madhya Pradesh", "07562-224019", now),
        )
        c4 = cur.lastrowid

        cur.execute(
            "INSERT INTO schedules (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, available_slots, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (c1, "Wheat (Sharbati)", 2425, "2026-12-03", "2026-12-18", 60, 24, "Open", now),
        )
        s1 = cur.lastrowid
        cur.execute(
            "INSERT INTO schedules (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, available_slots, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (c2, "Mustard (Rapeseed)", 5950, "2026-12-04", "2026-12-15", 40, 8, "Filling Fast", now),
        )
        s2 = cur.lastrowid
        cur.execute(
            "INSERT INTO schedules (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, available_slots, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (c3, "Paddy (Basmati)", 2320, "2026-12-03", "2026-12-16", 80, 31, "Open", now),
        )
        s3 = cur.lastrowid
        cur.execute(
            "INSERT INTO schedules (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, available_slots, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (c4, "Soybean (Yellow)", 4892, "2026-12-04", "2026-12-14", 45, 7, "Filling Fast", now),
        )
        s4 = cur.lastrowid

        cur.execute(
            "INSERT INTO farmers (farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("FMR-HR-4821", "Rameshwar Singh", "9812456789", "Nilokheri", "Karnal", "Haryana", "XXXX-XXXX-4821", 6.5, "Wheat (Sharbati)", "RESET_REQUIRED", now),
        )
        f1 = cur.lastrowid
        cur.execute(
            "INSERT INTO farmers (farmer_code, full_name, mobile, village, district, state, govt_id_masked, land_area_acres, main_crop, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("FMR-PB-7310", "Harpreet Kaur Gill", "9876501234", "Samrala", "Ludhiana", "Punjab", "XXXX-XXXX-7310", 8.0, "Paddy (Basmati)", "RESET_REQUIRED", now),
        )
        f2 = cur.lastrowid

        cur.execute(
            """INSERT INTO applications (
                application_id, token_number, farmer_id, schedule_id, centre_id,
                crop_name, quantity_quintals, msp_rate, estimated_payout,
                preferred_date, allocated_date, vehicle_number, status, remarks, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            ("APP-2026-1001", "TKN-501", f1, s1, c1, "Wheat (Sharbati)", 48, 2425, 116400, "2026-12-06", "2026-12-06", "HR-05-AT-4412", "Scheduled", "Bay A-04 assigned for morning shift.", now, now),
        )
        cur.execute(
            """INSERT INTO applications (
                application_id, token_number, farmer_id, schedule_id, centre_id,
                crop_name, quantity_quintals, msp_rate, estimated_payout,
                preferred_date, allocated_date, vehicle_number, status, remarks, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            ("APP-2026-1002", "TKN-502", f2, s3, c3, "Paddy (Basmati)", 62, 2320, 143840, "2026-12-07", None, "PB-10-GQ-8910", "Under Verification", "Acreage verification in progress.", now, now),
        )

        cur.execute(
            "INSERT INTO notifications (category, title, message, target_farmer_id, created_at) VALUES (?, ?, ?, ?, ?)",
            ("New Schedule", "Rabi Wheat Procurement Window Open at Karnal", "Slots released for Sharbati Wheat (MSP Rs 2,425/Qtl) through Dec 18.", None, now),
        )
        cur.execute(
            "INSERT INTO notifications (category, title, message, target_farmer_id, created_at) VALUES (?, ?, ?, ?, ?)",
            ("Weather & Date Update", "Morning Dew Advisory for Mustard Deliveries", "Dry produce below 8% moisture before arrival at Kurukshetra yard.", None, now),
        )
        cur.execute(
            "INSERT INTO notifications (category, title, message, target_farmer_id, created_at) VALUES (?, ?, ?, ?, ?)",
            ("Centre Guidelines", "Carry Passbook Copy & Digital Token", "Keep your Token Number ready at the mandi weighbridge gate.", None, now),
        )
        conn.commit()
    conn.close()


def farmer_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if session.get("role") != "farmer" or not session.get("farmer_id"):
            flash("Please log in with your farmer account to continue.", "warning")
            return redirect(url_for("farmer_login"))
        return fn(*args, **kwargs)
    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if session.get("role") != "admin":
            flash("Administrator authentication required.", "warning")
            return redirect(url_for("admin_login"))
        return fn(*args, **kwargs)
    return wrapper


@app.route("/")
def home():
    conn = get_db()
    alerts = conn.execute(
        "SELECT * FROM notifications WHERE target_farmer_id IS NULL ORDER BY created_at DESC LIMIT 3"
    ).fetchall()
    return render_template("index.html", alerts=alerts)


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        full_name = request.form.get("full_name", "").strip()
        mobile = re.sub(r"\D", "", request.form.get("mobile", ""))
        village = request.form.get("village", "").strip()
        district = request.form.get("district", "").strip()
        state = request.form.get("state", "").strip()
        govt_id = mask_govt_id(request.form.get("govt_id"))
        main_crop = request.form.get("main_crop", "").strip()
        password = request.form.get("password", "")
        try:
            land_area = float(request.form.get("land_area", "0"))
        except ValueError:
            land_area = 0.0

        if not full_name or len(mobile) != 10 or not village or not district or land_area <= 0 or len(password) < 6:
            flash("Please fill in all required fields with a 10-digit mobile number and minimum 6-character password.", "danger")
            return render_template("register.html", crops=CROPS, states=STATES)

        conn = get_db()
        if conn.execute("SELECT id FROM farmers WHERE mobile = ?", (mobile,)).fetchone():
            flash("This mobile number is already registered. Please log in instead.", "warning")
            return redirect(url_for("farmer_login"))

        prefix = {"Haryana": "HR", "Punjab": "PB", "Madhya Pradesh": "MP", "Uttar Pradesh": "UP"}.get(state, "IN")
        farmer_code = f"FMR-{prefix}-{1000 + secrets.randbelow(9000)}"
        now_iso = datetime.now(timezone.utc).isoformat()

        cur = conn.execute(
            """INSERT INTO farmers (
                farmer_code, full_name, mobile, village, district, state,
                govt_id_masked, land_area_acres, main_crop, password_hash, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (farmer_code, full_name, mobile, village, district, state, govt_id, land_area, main_crop, generate_password_hash(password), now_iso),
        )
        conn.commit()
        session["role"] = "farmer"
        session["farmer_id"] = cur.lastrowid
        session["farmer_name"] = full_name
        flash(f"Registration complete! Your Farmer ID is {farmer_code}.", "success")
        return redirect(url_for("farmer_dashboard"))

    return render_template("register.html", crops=CROPS, states=STATES)


@app.route("/login", methods=["GET", "POST"])
def farmer_login():
    if request.method == "POST":
        mobile = re.sub(r"\D", "", request.form.get("mobile", ""))
        password = request.form.get("password", "")
        conn = get_db()
        farmer = conn.execute("SELECT * FROM farmers WHERE mobile = ?", (mobile,)).fetchone()
        if not farmer or farmer["password_hash"] == "RESET_REQUIRED" or not check_password_hash(farmer["password_hash"], password):
            flash("Invalid mobile number or password. If using a demo record, use Forgot Password to set a password.", "danger")
            return render_template("login.html")
        session["role"] = "farmer"
        session["farmer_id"] = farmer["id"]
        session["farmer_name"] = farmer["full_name"]
        return redirect(url_for("farmer_dashboard"))
    return render_template("login.html")


@app.route("/forgot-password", methods=["GET", "POST"])
def forgot_password():
    if request.method == "POST":
        mobile = re.sub(r"\D", "", request.form.get("mobile", ""))
        village = request.form.get("village", "").strip().lower()
        district = request.form.get("district", "").strip().lower()
        new_password = request.form.get("new_password", "")

        if len(new_password) < 6:
            flash("New password must be at least 6 characters.", "danger")
            return render_template("forgot_password.html")

        conn = get_db()
        farmer = conn.execute("SELECT id, village, district FROM farmers WHERE mobile = ?", (mobile,)).fetchone()
        if not farmer or farmer["village"].lower() != village or farmer["district"].lower() != district:
            flash("Verification failed. Mobile, village, and district do not match.", "danger")
            return render_template("forgot_password.html")

        conn.execute(
            "UPDATE farmers SET password_hash = ? WHERE id = ?",
            (generate_password_hash(new_password), farmer["id"]),
        )
        conn.commit()
        flash("Password updated successfully. Please sign in.", "success")
        return redirect(url_for("farmer_login"))
    return render_template("forgot_password.html")


@app.route("/logout")
def logout():
    session.clear()
    flash("Signed out successfully.", "info")
    return redirect(url_for("home"))


@app.route("/dashboard")
@farmer_required
def farmer_dashboard():
    conn = get_db()
    farmer_id = session["farmer_id"]
    farmer = conn.execute("SELECT * FROM farmers WHERE id = ?", (farmer_id,)).fetchone()
    apps = conn.execute(
        """SELECT a.*, c.name AS centre_name
           FROM applications a JOIN centres c ON c.id = a.centre_id
           WHERE a.farmer_id = ? ORDER BY a.created_at DESC""",
        (farmer_id,),
    ).fetchall()
    alerts = conn.execute(
        "SELECT * FROM notifications WHERE target_farmer_id IS NULL OR target_farmer_id = ? ORDER BY created_at DESC LIMIT 6",
        (farmer_id,),
    ).fetchall()
    return render_template("dashboard.html", farmer=farmer, applications=apps, alerts=alerts)


@app.route("/schedules")
def schedules():
    conn = get_db()
    crop = request.args.get("crop", "All")
    district = request.args.get("district", "All")
    village = request.args.get("village", "All")
    q = request.args.get("q", "").strip()

    query = """
        SELECT s.*, c.centre_code, c.name AS centre_name, c.village, c.district, c.state
        FROM schedules s JOIN centres c ON c.id = s.centre_id WHERE 1=1
    """
    params = []
    if crop and crop != "All":
        query += " AND s.crop_name = ?"
        params.append(crop)
    if district and district != "All":
        query += " AND c.district = ?"
        params.append(district)
    if village and village != "All":
        query += " AND c.village = ?"
        params.append(village)
    if q:
        query += " AND (s.crop_name LIKE ? OR c.name LIKE ? OR c.district LIKE ? OR c.village LIKE ?)"
        like = f"%{q}%"
        params.extend([like, like, like, like])
    query += " ORDER BY s.start_date ASC"

    rows = conn.execute(query, params).fetchall()
    districts = [r[0] for r in conn.execute("SELECT DISTINCT district FROM centres ORDER BY district").fetchall()]
    villages = [r[0] for r in conn.execute("SELECT DISTINCT village FROM centres ORDER BY village").fetchall()]
    return render_template(
        "schedules.html",
        schedules=rows,
        crops=CROPS,
        districts=districts,
        villages=villages,
        selected_crop=crop,
        selected_district=district,
        selected_village=village,
        q=q,
    )


@app.route("/apply", methods=["GET", "POST"])
@farmer_required
def apply_procurement():
    conn = get_db()
    open_schedules = conn.execute(
        """SELECT s.*, c.name AS centre_name, c.district
           FROM schedules s JOIN centres c ON c.id = s.centre_id
           WHERE s.status != 'Closed' AND s.available_slots > 0
           ORDER BY s.start_date ASC"""
    ).fetchall()

    if request.method == "POST":
        schedule_id = request.form.get("schedule_id", type=int)
        qty = request.form.get("quantity_quintals", type=float) or 0.0
        preferred_date = request.form.get("preferred_date", "").strip()
        vehicle_number = request.form.get("vehicle_number", "").strip().upper()

        sched = conn.execute(
            "SELECT s.*, c.name AS centre_name FROM schedules s JOIN centres c ON c.id = s.centre_id WHERE s.id = ?",
            (schedule_id,),
        ).fetchone()
        if not sched or sched["available_slots"] <= 0 or qty <= 0 or not preferred_date or not vehicle_number:
            flash("Please provide valid procurement details for an open schedule.", "danger")
            return render_template("apply.html", schedules=open_schedules)

        count = conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0] + 1
        app_id = f"APP-2026-{1000 + count}"
        token_no = f"TKN-{500 + count}"
        payout = round(qty * sched["msp_rate"], 2)
        now_iso = datetime.now(timezone.utc).isoformat()

        next_slots = sched["available_slots"] - 1
        next_status = compute_schedule_status(next_slots, sched["total_slots"])

        conn.execute(
            "UPDATE schedules SET available_slots = ?, status = ? WHERE id = ?",
            (next_slots, next_status, sched["id"]),
        )
        conn.execute(
            """INSERT INTO applications (
                application_id, token_number, farmer_id, schedule_id, centre_id,
                crop_name, quantity_quintals, msp_rate, estimated_payout,
                preferred_date, allocated_date, vehicle_number, status, remarks, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (app_id, token_no, session["farmer_id"], sched["id"], sched["centre_id"], sched["crop_name"], qty, sched["msp_rate"], payout, preferred_date, preferred_date, vehicle_number, "Application Submitted", f"Token {token_no} issued.", now_iso, now_iso),
        )
        conn.execute(
            "INSERT INTO notifications (category, title, message, target_farmer_id, created_at) VALUES (?, ?, ?, ?, ?)",
            ("Token Confirmation", f"Token {token_no} Issued ({app_id})", f"Slot booked at {sched['centre_name']} for {preferred_date}.", session["farmer_id"], now_iso),
        )
        conn.commit()
        flash(f"Application {app_id} submitted! Your Digital Token is {token_no}.", "success")
        return redirect(url_for("tracker", query=app_id))

    return render_template("apply.html", schedules=open_schedules)


@app.route("/tracker")
def tracker():
    conn = get_db()
    query = request.args.get("query", "").strip().upper()
    if query:
        apps = conn.execute(
            """SELECT a.*, f.full_name AS farmer_name, f.farmer_code, c.name AS centre_name
               FROM applications a
               JOIN farmers f ON f.id = a.farmer_id
               JOIN centres c ON c.id = a.centre_id
               WHERE UPPER(a.application_id) = ? OR UPPER(a.token_number) = ?""",
            (query, query),
        ).fetchall()
    else:
        apps = conn.execute(
            """SELECT a.*, f.full_name AS farmer_name, f.farmer_code, c.name AS centre_name
               FROM applications a
               JOIN farmers f ON f.id = a.farmer_id
               JOIN centres c ON c.id = a.centre_id
               ORDER BY a.updated_at DESC LIMIT 5"""
        ).fetchall()
    return render_template("tracker.html", applications=apps, query=query, steps=APP_STATUSES[:5])


@app.route("/notifications")
def notifications():
    conn = get_db()
    category = request.args.get("category", "All")
    farmer_id = session.get("farmer_id") if session.get("role") == "farmer" else None
    if farmer_id:
        sql = "SELECT * FROM notifications WHERE (target_farmer_id IS NULL OR target_farmer_id = ?)"
        params = [farmer_id]
    else:
        sql = "SELECT * FROM notifications WHERE target_farmer_id IS NULL"
        params = []
    if category != "All":
        sql += " AND category = ?"
        params.append(category)
    sql += " ORDER BY created_at DESC"
    rows = conn.execute(sql, params).fetchall()
    return render_template("notifications.html", notifications=rows, categories=NOTIF_CATEGORIES, selected=category)


@app.route("/admin/login", methods=["GET", "POST"])
def admin_login():
    conn = get_db()
    env_pass = os.environ.get("ADMIN_PASSWORD", "").strip()
    claimed_row = conn.execute("SELECT * FROM admin_credentials WHERE id = 1").fetchone()
    needs_claim = (not env_pass) and (claimed_row is None)

    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        if needs_claim:
            if len(password) < 6:
                flash("Choose an administrator password of at least 6 characters.", "danger")
                return render_template("admin_login.html", needs_claim=True)
            conn.execute(
                "INSERT INTO admin_credentials (id, username, password_hash, claimed_at) VALUES (1, 'admin', ?, ?)",
                (generate_password_hash(password), datetime.now(timezone.utc).isoformat()),
            )
            conn.commit()
            session["role"] = "admin"
            return redirect(url_for("admin_dashboard"))

        valid = False
        if username == "admin":
            if env_pass:
                valid = secrets.compare_digest(password, env_pass)
            elif claimed_row is not None:
                valid = check_password_hash(claimed_row["password_hash"], password)

        if not valid:
            flash("Invalid administrator credentials.", "danger")
            return render_template("admin_login.html", needs_claim=False)
        session["role"] = "admin"
        return redirect(url_for("admin_dashboard"))

    return render_template("admin_login.html", needs_claim=needs_claim)


@app.route("/admin", methods=["GET", "POST"])
@admin_required
def admin_dashboard():
    conn = get_db()
    if request.method == "POST":
        action = request.form.get("action")
        now_iso = datetime.now(timezone.utc).isoformat()

        if action == "add_schedule":
            centre_id = request.form.get("centre_id", type=int)
            crop_name = request.form.get("crop_name", "").strip()
            msp_rate = request.form.get("msp_rate", type=float) or 0
            start_date = request.form.get("start_date", "").strip()
            last_date = request.form.get("last_date", "").strip()
            total_slots = request.form.get("total_slots", type=int) or 0
            status = compute_schedule_status(total_slots, total_slots)
            conn.execute(
                "INSERT INTO schedules (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, available_slots, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (centre_id, crop_name, msp_rate, start_date, last_date, total_slots, total_slots, status, now_iso),
            )
            conn.commit()
            flash("Procurement schedule added.", "success")

        elif action == "edit_schedule":
            sid = request.form.get("schedule_id", type=int)
            msp_rate = request.form.get("msp_rate", type=float) or 0
            start_date = request.form.get("start_date", "").strip()
            last_date = request.form.get("last_date", "").strip()
            total_slots = request.form.get("total_slots", type=int) or 0
            avail_slots = request.form.get("available_slots", type=int) or 0
            req_status = request.form.get("status", "Open")
            status = compute_schedule_status(avail_slots, total_slots, req_status)
            conn.execute(
                "UPDATE schedules SET msp_rate=?, start_date=?, last_date=?, total_slots=?, available_slots=?, status=? WHERE id=?",
                (msp_rate, start_date, last_date, total_slots, avail_slots, status, sid),
            )
            conn.commit()
            flash("Schedule updated.", "success")

        elif action == "delete_schedule":
            sid = request.form.get("schedule_id", type=int)
            conn.execute("DELETE FROM schedules WHERE id = ?", (sid,))
            conn.commit()
            flash("Schedule deleted.", "info")

        elif action == "add_centre":
            conn.execute(
                "INSERT INTO centres (centre_code, name, village, district, state, contact_phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    request.form.get("centre_code", "").strip().upper(),
                    request.form.get("name", "").strip(),
                    request.form.get("village", "").strip(),
                    request.form.get("district", "").strip(),
                    request.form.get("state", "").strip(),
                    request.form.get("contact_phone", "").strip(),
                    now_iso,
                ),
            )
            conn.commit()
            flash("Procurement centre added.", "success")

        elif action == "update_application":
            aid = request.form.get("app_id", type=int)
            new_status = request.form.get("status", "")
            allocated_date = request.form.get("allocated_date", "").strip()
            remarks = request.form.get("remarks", "").strip()
            row = conn.execute("SELECT application_id, token_number, farmer_id FROM applications WHERE id = ?", (aid,)).fetchone()
            if row and new_status in APP_STATUSES:
                conn.execute(
                    "UPDATE applications SET status=?, allocated_date=?, remarks=?, updated_at=? WHERE id=?",
                    (new_status, allocated_date, remarks, now_iso, aid),
                )
                conn.execute(
                    "INSERT INTO notifications (category, title, message, target_farmer_id, created_at) VALUES (?, ?, ?, ?, ?)",
                    ("Token Confirmation", f"{row['application_id']} Updated: {new_status}", remarks or f"Token {row['token_number']} status is now {new_status}.", row["farmer_id"], now_iso),
                )
                conn.commit()
                flash("Application status updated.", "success")

        elif action == "broadcast_notification":
            conn.execute(
                "INSERT INTO notifications (category, title, message, target_farmer_id, created_at) VALUES (?, ?, ?, NULL, ?)",
                (
                    request.form.get("category", "New Schedule"),
                    request.form.get("title", "").strip(),
                    request.form.get("message", "").strip(),
                    now_iso,
                ),
            )
            conn.commit()
            flash("Notification broadcast to all farmers.", "success")

        return redirect(url_for("admin_dashboard"))

    centres = conn.execute("SELECT * FROM centres ORDER BY state, district").fetchall()
    schedules_list = conn.execute(
        "SELECT s.*, c.name AS centre_name FROM schedules s JOIN centres c ON c.id = s.centre_id ORDER BY s.start_date"
    ).fetchall()
    farmers = conn.execute("SELECT * FROM farmers ORDER BY created_at DESC").fetchall()
    applications = conn.execute(
        """SELECT a.*, f.full_name AS farmer_name, f.village AS farmer_village, c.name AS centre_name
           FROM applications a JOIN farmers f ON f.id = a.farmer_id JOIN centres c ON c.id = a.centre_id
           ORDER BY a.created_at DESC"""
    ).fetchall()
    return render_template(
        "admin_dashboard.html",
        centres=centres,
        schedules=schedules_list,
        farmers=farmers,
        applications=applications,
        crops=CROPS,
        states=STATES,
        app_statuses=APP_STATUSES,
        notif_categories=NOTIF_CATEGORIES,
    )


if __name__ == "__main__":
    init_db()
    app.run(host="127.0.0.1", port=5000, debug=False)
