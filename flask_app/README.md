# Farmers' Procurement Schedule and Status Information System (Flask + SQLite)

## Directory Structure
```
flask_app/
├── app.py
├── requirements.txt
├── procurement.db          # Auto-created on first run
├── static/
│   ├── css/style.css
│   └── js/main.js
└── templates/
    ├── base.html
    ├── index.html
    ├── register.html
    ├── login.html
    ├── forgot_password.html
    ├── dashboard.html
    ├── schedules.html
    ├── apply.html
    ├── tracker.html
    ├── notifications.html
    ├── admin_login.html
    └── admin_dashboard.html
```

## Local Setup & Run Instructions
1. Navigate to the `flask_app` directory:
   ```bash
   cd flask_app
   ```
2. Create and activate a virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate   # On Windows: venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. (Optional) Configure environment variables:
   ```bash
   export FLASK_SECRET_KEY="your-random-secret-key"
   export ADMIN_PASSWORD="your-chosen-admin-password"
   ```
   If `ADMIN_PASSWORD` is omitted, visiting `/admin/login` on first run displays a one-time Admin Setup form to claim and hash your administrator password securely in SQLite.
5. Start the Flask server:
   ```bash
   python app.py
   ```
6. Open `http://127.0.0.1:5000` in your browser.
