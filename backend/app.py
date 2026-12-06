
import os
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from functools import wraps
from pathlib import Path
import json
import urllib.request
import urllib.error

from dotenv import load_dotenv
from flask import Flask, jsonify, request, session, g
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DATABASE = Path(os.environ.get("DATABASE_PATH", str(BASE_DIR / "organize_me.db")))

app = Flask(__name__)

app.config.update(
    SECRET_KEY=os.getenv("SECRET_KEY", "dev-only-change-me"),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE=os.getenv("SESSION_COOKIE_SAMESITE", "None"),
    SESSION_COOKIE_SECURE=os.getenv("SESSION_COOKIE_SECURE", "1") == "1",
)


allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

frontend_origin = os.getenv("FRONTEND_ORIGIN")

if frontend_origin:
    allowed_origins.append(frontend_origin.rstrip("/"))

CORS(
    app,
    origins=allowed_origins,
    supports_credentials=True,
)


# --------------------------------------------------
# DATABASE
# --------------------------------------------------

def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    db = sqlite3.connect(DATABASE)
    db.execute("PRAGMA foreign_keys = ON")

    db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Personal',
            due_date TEXT,
            priority TEXT NOT NULL DEFAULT 'Medium',
            completed INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS diary_settings (
            user_id INTEGER PRIMARY KEY,
            pin_hash TEXT NOT NULL,
            failed_attempts INTEGER NOT NULL DEFAULT 0,
            locked_until TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS diary_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL DEFAULT 'Untitled entry',
            content TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS calendar_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            event_date TEXT NOT NULL,
            event_time TEXT,
            event_type TEXT NOT NULL DEFAULT 'Personal',
            details TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS schedule_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
            subject TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            room TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS subjects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            code TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            UNIQUE(user_id, name)
        );

        CREATE TABLE IF NOT EXISTS syllabus_topics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            subject_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            completed INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS exams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            subject_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            exam_date TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            subject_id INTEGER NOT NULL,
            class_date TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('Present', 'Absent')),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
            UNIQUE(user_id, subject_id, class_date)
        );

        CREATE TABLE IF NOT EXISTS reminders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            reminder_date TEXT NOT NULL,
            reminder_time TEXT,
            category TEXT NOT NULL DEFAULT 'Personal',
            notes TEXT NOT NULL DEFAULT '',
            completed INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
    """)

    db.commit()
    db.close()


# --------------------------------------------------
# AUTHENTICATION
# --------------------------------------------------

def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not session.get("user_id"):
            return jsonify({"error": "Please log in to continue."}), 401
        return fn(*args, **kwargs)
    return wrapper



def diary_required(fn):
    @wraps(fn)
    @login_required
    def wrapper(*args, **kwargs):
        if not session.get("diary_unlocked"):
            return jsonify({"error": "Unlock your diary first."}), 423
        return fn(*args, **kwargs)
    return wrapper



def valid_pin(pin):
    return isinstance(pin, str) and re.fullmatch(r"\d{4}", pin) is not None


# --------------------------------------------------
# HEALTH
# --------------------------------------------------

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "app": "OrganizeMe"})


# --------------------------------------------------
# REGISTER
# --------------------------------------------------

@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or "@" not in email:
        return jsonify({"error": "Enter a valid email address."}), 400

    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters."}), 400

    db = get_db()

    try:
        cursor = db.execute(
            "INSERT INTO users (email, password_hash) VALUES (?, ?)",
            (email, generate_password_hash(password)),
        )
        db.commit()
    except sqlite3.IntegrityError:
        return jsonify({"error": "An account with this email already exists."}), 409

    session.clear()
    session["user_id"] = cursor.lastrowid
    session["email"] = email

    return jsonify({"user": {"email": email}}), 201


# --------------------------------------------------
# LOGIN
# --------------------------------------------------

@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    user = get_db().execute(
        "SELECT id, email, password_hash FROM users WHERE email = ?",
        (email,),
    ).fetchone()

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Email or password is incorrect."}), 401

    session.clear()
    session["user_id"] = user["id"]
    session["email"] = user["email"]

    return jsonify({"user": {"email": user["email"]}})


# --------------------------------------------------
# LOGOUT
# --------------------------------------------------

@app.post("/api/auth/logout")
def logout():
    session.clear()
    return jsonify({"message": "Logged out."})


# --------------------------------------------------
# CURRENT USER
# --------------------------------------------------

@app.get("/api/auth/me")
def me():
    if not session.get("user_id"):
        return jsonify({"user": None}), 200

    return jsonify({"user": {"email": session.get("email")}})


# --------------------------------------------------
# TASK MANAGER
# --------------------------------------------------

@app.get("/api/tasks")
@login_required
def list_tasks():
    rows = get_db().execute(
        """SELECT id, title, category, due_date, priority, completed
           FROM tasks WHERE user_id = ?
           ORDER BY completed ASC,
                    CASE WHEN due_date IS NULL OR due_date = '' THEN 1 ELSE 0 END,
                    due_date ASC, id DESC""",
        (session["user_id"],),
    ).fetchall()

    return jsonify({"tasks": [dict(row) for row in rows]})


@app.post("/api/tasks")
@login_required
def create_task():
    data = request.get_json(silent=True) or {}

    title = str(data.get("title", "")).strip()
    category = str(data.get("category", "Personal")).strip() or "Personal"
    due_date = data.get("due_date") or None
    priority = str(data.get("priority", "Medium"))

    if not title:
        return jsonify({"error": "Task title is required."}), 400

    if priority not in {"Low", "Medium", "High"}:
        return jsonify({"error": "Choose a valid priority."}), 400

    db = get_db()

    cursor = db.execute(
        """INSERT INTO tasks (user_id, title, category, due_date, priority)
           VALUES (?, ?, ?, ?, ?)""",
        (session["user_id"], title, category, due_date, priority),
    )
    db.commit()

    row = db.execute(
        """SELECT id, title, category, due_date, priority, completed
           FROM tasks WHERE id = ? AND user_id = ?""",
        (cursor.lastrowid, session["user_id"]),
    ).fetchone()

    return jsonify({"task": dict(row)}), 201


@app.patch("/api/tasks/<int:task_id>")
@login_required
def update_task(task_id):
    data = request.get_json(silent=True) or {}

    if "completed" not in data or not isinstance(data["completed"], bool):
        return jsonify({"error": "A completed true/false value is required."}), 400

    db = get_db()

    cursor = db.execute(
        "UPDATE tasks SET completed = ? WHERE id = ? AND user_id = ?",
        (int(data["completed"]), task_id, session["user_id"]),
    )
    db.commit()

    if cursor.rowcount == 0:
        return jsonify({"error": "Task not found."}), 404

    return jsonify({"message": "Task updated."})


@app.delete("/api/tasks/<int:task_id>")
@login_required
def delete_task(task_id):
    db = get_db()

    cursor = db.execute(
        "DELETE FROM tasks WHERE id = ? AND user_id = ?",
        (task_id, session["user_id"]),
    )
    db.commit()

    if cursor.rowcount == 0:
        return jsonify({"error": "Task not found."}), 404

    return jsonify({"message": "Task deleted."})


# --------------------------------------------------
# DIARY: STATUS
# --------------------------------------------------

@app.get("/api/diary/status")
@login_required
def diary_status():
    settings = get_db().execute(
        "SELECT user_id FROM diary_settings WHERE user_id = ?",
        (session["user_id"],),
    ).fetchone()

    return jsonify({
        "pin_setup": settings is not None,
        "unlocked": bool(session.get("diary_unlocked")),
    })


# --------------------------------------------------
# DIARY: SET UP PIN
# --------------------------------------------------

@app.post("/api/diary/pin")
@login_required
def setup_diary_pin():
    data = request.get_json(silent=True) or {}
    pin = data.get("pin")

    if not valid_pin(pin):
        return jsonify({"error": "PIN must contain exactly 4 digits."}), 400

    db = get_db()

    existing = db.execute(
        "SELECT user_id FROM diary_settings WHERE user_id = ?",
        (session["user_id"],),
    ).fetchone()

    if existing:
        return jsonify({"error": "A diary PIN already exists. Unlock your diary to change it."}), 409

    db.execute(
        "INSERT INTO diary_settings (user_id, pin_hash) VALUES (?, ?)",
        (session["user_id"], generate_password_hash(pin)),
    )
    db.commit()

    session["diary_unlocked"] = True

    return jsonify({"message": "Diary PIN created successfully."}), 201


# --------------------------------------------------
# DIARY: UNLOCK
# --------------------------------------------------

@app.post("/api/diary/unlock")
@login_required
def unlock_diary():
    data = request.get_json(silent=True) or {}
    pin = data.get("pin")

    if not valid_pin(pin):
        return jsonify({"error": "Enter a valid 4-digit PIN."}), 400

    db = get_db()

    settings = db.execute(
        "SELECT * FROM diary_settings WHERE user_id = ?",
        (session["user_id"],),
    ).fetchone()

    if settings is None:
        return jsonify({"error": "Set up your diary PIN first."}), 404

    now = datetime.now(timezone.utc)

    if settings["locked_until"]:
        locked_until = datetime.fromisoformat(settings["locked_until"])

        if now < locked_until:
            remaining = max(1, int((locked_until - now).total_seconds() // 60) + 1)
            return jsonify({
                "error": f"Too many incorrect attempts. Try again in {remaining} minute(s)."
            }), 429

    if not check_password_hash(settings["pin_hash"], pin):
        attempts = settings["failed_attempts"] + 1

        if attempts >= 5:
            lock_time = (now + timedelta(minutes=5)).isoformat()

            db.execute(
                """UPDATE diary_settings
                   SET failed_attempts = 0, locked_until = ?
                   WHERE user_id = ?""",
                (lock_time, session["user_id"]),
            )
            db.commit()

            return jsonify({
                "error": "Too many incorrect attempts. Your diary is locked for 5 minutes."
            }), 429

        db.execute(
            "UPDATE diary_settings SET failed_attempts = ? WHERE user_id = ?",
            (attempts, session["user_id"]),
        )
        db.commit()

        return jsonify({
            "error": f"Incorrect PIN. {5 - attempts} attempt(s) remaining."
        }), 401

    db.execute(
        """UPDATE diary_settings
           SET failed_attempts = 0, locked_until = NULL
           WHERE user_id = ?""",
        (session["user_id"],),
    )
    db.commit()

    session["diary_unlocked"] = True

    return jsonify({"message": "Diary unlocked successfully."})


# --------------------------------------------------
# DIARY: LOCK
# --------------------------------------------------

@app.post("/api/diary/lock")
@login_required
def lock_diary():
    session.pop("diary_unlocked", None)
    return jsonify({"message": "Diary locked."})


# --------------------------------------------------
# DIARY: CHANGE PIN
# --------------------------------------------------

@app.put("/api/diary/pin")
@login_required
def change_diary_pin():
    data = request.get_json(silent=True) or {}

    current_pin = data.get("current_pin")
    new_pin = data.get("new_pin")

    if not valid_pin(current_pin) or not valid_pin(new_pin):
        return jsonify({"error": "Both PINs must contain exactly 4 digits."}), 400

    db = get_db()

    settings = db.execute(
        "SELECT pin_hash FROM diary_settings WHERE user_id = ?",
        (session["user_id"],),
    ).fetchone()

    if settings is None:
        return jsonify({"error": "Set up your diary PIN first."}), 404

    if not check_password_hash(settings["pin_hash"], current_pin):
        return jsonify({"error": "Current PIN is incorrect."}), 401

    db.execute(
        """UPDATE diary_settings
           SET pin_hash = ?, failed_attempts = 0, locked_until = NULL
           WHERE user_id = ?""",
        (generate_password_hash(new_pin), session["user_id"]),
    )
    db.commit()

    session["diary_unlocked"] = True

    return jsonify({"message": "Diary PIN changed successfully."})


# --------------------------------------------------
# DIARY: LIST AND SEARCH ENTRIES
# --------------------------------------------------

@app.get("/api/diary/entries")
@diary_required
def list_diary_entries():
    search = request.args.get("q", "").strip()

    rows = get_db().execute(
        """SELECT id, title, content, created_at, updated_at
           FROM diary_entries
           WHERE user_id = ?
           AND (title LIKE ? OR content LIKE ?)
           ORDER BY updated_at DESC, id DESC""",
        (
            session["user_id"],
            f"%{search}%",
            f"%{search}%",
        ),
    ).fetchall()

    return jsonify({"entries": [dict(row) for row in rows]})


# --------------------------------------------------
# DIARY: CREATE ENTRY
# --------------------------------------------------

@app.post("/api/diary/entries")
@diary_required
def create_diary_entry():
    data = request.get_json(silent=True) or {}

    title = str(data.get("title", "Untitled entry")).strip()
    content = str(data.get("content", "")).strip()

    if not title:
        title = "Untitled entry"

    if not content:
        return jsonify({"error": "Diary entry cannot be empty."}), 400

    if len(title) > 120:
        return jsonify({"error": "Title cannot exceed 120 characters."}), 400

    if len(content) > 20000:
        return jsonify({"error": "Entry cannot exceed 20,000 characters."}), 400

    db = get_db()

    cursor = db.execute(
        """INSERT INTO diary_entries (user_id, title, content)
           VALUES (?, ?, ?)""",
        (session["user_id"], title, content),
    )
    db.commit()

    entry = db.execute(
        """SELECT id, title, content, created_at, updated_at
           FROM diary_entries
           WHERE id = ? AND user_id = ?""",
        (cursor.lastrowid, session["user_id"]),
    ).fetchone()

    return jsonify({"entry": dict(entry)}), 201


# --------------------------------------------------
# DIARY: EDIT ENTRY
# --------------------------------------------------

@app.patch("/api/diary/entries/<int:entry_id>")
@diary_required
def update_diary_entry(entry_id):
    data = request.get_json(silent=True) or {}

    if "title" not in data and "content" not in data:
        return jsonify({"error": "Provide a title or content to update."}), 400

    db = get_db()

    entry = db.execute(
        """SELECT title, content FROM diary_entries
           WHERE id = ? AND user_id = ?""",
        (entry_id, session["user_id"]),
    ).fetchone()

    if entry is None:
        return jsonify({"error": "Diary entry not found."}), 404

    title = str(data.get("title", entry["title"])).strip()
    content = str(data.get("content", entry["content"])).strip()

    if not title:
        title = "Untitled entry"

    if not content:
        return jsonify({"error": "Diary entry cannot be empty."}), 400

    if len(title) > 120 or len(content) > 20000:
        return jsonify({"error": "The title or entry is too long."}), 400

    db.execute(
        """UPDATE diary_entries
           SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND user_id = ?""",
        (title, content, entry_id, session["user_id"]),
    )
    db.commit()

    updated = db.execute(
        """SELECT id, title, content, created_at, updated_at
           FROM diary_entries
           WHERE id = ? AND user_id = ?""",
        (entry_id, session["user_id"]),
    ).fetchone()

    return jsonify({"entry": dict(updated)})


# --------------------------------------------------
# DIARY: DELETE ENTRY
# --------------------------------------------------

@app.delete("/api/diary/entries/<int:entry_id>")
@diary_required
def delete_diary_entry(entry_id):
    db = get_db()

    cursor = db.execute(
        """DELETE FROM diary_entries
           WHERE id = ? AND user_id = ?""",
        (entry_id, session["user_id"]),
    )
    db.commit()

    if cursor.rowcount == 0:
        return jsonify({"error": "Diary entry not found."}), 404

    return jsonify({"message": "Diary entry deleted."})




# --------------------------------------------------
# SHARED VALIDATION HELPERS
# --------------------------------------------------

def valid_date(value):
    if not isinstance(value, str):
        return False
    try:
        datetime.strptime(value, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def valid_time(value):
    if not isinstance(value, str):
        return False
    try:
        datetime.strptime(value, "%H:%M")
        return True
    except ValueError:
        return False


# --------------------------------------------------
# CALENDAR EVENTS (also displays task, exam and reminder dates)
# --------------------------------------------------

@app.get("/api/calendar/events")
@login_required
def calendar_events():
    uid = session["user_id"]
    db = get_db()
    events = []
    for row in db.execute("SELECT id, title, event_date, event_time, event_type, details FROM calendar_events WHERE user_id = ?", (uid,)).fetchall():
        events.append({"id": f"event-{row['id']}", "source_id": row["id"], "title": row["title"], "date": row["event_date"], "time": row["event_time"], "type": row["event_type"], "details": row["details"], "source": "event"})
    for row in db.execute("SELECT id, title, due_date, completed, priority FROM tasks WHERE user_id = ? AND due_date IS NOT NULL AND due_date != ''", (uid,)).fetchall():
        events.append({"id": f"task-{row['id']}", "source_id": row["id"], "title": row["title"], "date": row["due_date"], "time": None, "type": "Task", "details": f"{row['priority']} priority · {'Completed' if row['completed'] else 'Pending'}", "source": "task", "completed": bool(row["completed"])})
    for row in db.execute("SELECT e.id, e.title, e.exam_date, s.name AS subject FROM exams e JOIN subjects s ON s.id=e.subject_id WHERE e.user_id=?", (uid,)).fetchall():
        events.append({"id": f"exam-{row['id']}", "source_id": row["id"], "title": row["title"], "date": row["exam_date"], "time": None, "type": "Exam", "details": row["subject"], "source": "exam"})
    for row in db.execute("SELECT id, title, reminder_date, reminder_time, category, completed FROM reminders WHERE user_id=?", (uid,)).fetchall():
        events.append({"id": f"reminder-{row['id']}", "source_id": row["id"], "title": row["title"], "date": row["reminder_date"], "time": row["reminder_time"], "type": "Reminder", "details": row["category"], "source": "reminder", "completed": bool(row["completed"])})
    events.sort(key=lambda x: (x["date"], x["time"] or "23:59", x["title"].lower()))
    return jsonify({"events": events})


@app.post("/api/calendar/events")
@login_required
def create_calendar_event():
    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()
    event_date = data.get("date")
    event_time = data.get("time") or None
    event_type = str(data.get("type", "Personal")).strip() or "Personal"
    details = str(data.get("details", "")).strip()
    if not title or len(title) > 120:
        return jsonify({"error": "Enter an event title (maximum 120 characters)."}), 400
    if not valid_date(event_date):
        return jsonify({"error": "Choose a valid event date."}), 400
    if event_time and not valid_time(event_time):
        return jsonify({"error": "Choose a valid event time."}), 400
    db = get_db()
    cur = db.execute("INSERT INTO calendar_events (user_id,title,event_date,event_time,event_type,details) VALUES (?,?,?,?,?,?)", (session["user_id"], title, event_date, event_time, event_type, details))
    db.commit()
    return jsonify({"message": "Event added.", "id": cur.lastrowid}), 201


@app.delete("/api/calendar/events/<int:event_id>")
@login_required
def delete_calendar_event(event_id):
    cur = get_db().execute("DELETE FROM calendar_events WHERE id=? AND user_id=?", (event_id, session["user_id"]))
    get_db().commit()
    if not cur.rowcount:
        return jsonify({"error": "Event not found."}), 404
    return jsonify({"message": "Event deleted."})


# --------------------------------------------------
# WEEKLY COLLEGE TIMETABLE
# --------------------------------------------------

@app.get("/api/schedule")
@login_required
def list_schedule():
    rows = get_db().execute("SELECT id, day_of_week, subject, start_time, end_time, room FROM schedule_items WHERE user_id=? ORDER BY day_of_week, start_time", (session["user_id"],)).fetchall()
    return jsonify({"items": [dict(r) for r in rows]})


@app.post("/api/schedule")
@login_required
def create_schedule_item():
    data = request.get_json(silent=True) or {}
    try:
        day = int(data.get("day_of_week"))
    except (TypeError, ValueError):
        day = -1
    subject = str(data.get("subject", "")).strip()
    start, end = data.get("start_time"), data.get("end_time")
    room = str(data.get("room", "")).strip()
    if day not in range(6):
        return jsonify({"error": "Choose a weekday from Monday to Saturday."}), 400
    if not subject or len(subject) > 100:
        return jsonify({"error": "Enter a subject name (maximum 100 characters)."}), 400
    if not valid_time(start) or not valid_time(end) or start >= end:
        return jsonify({"error": "Enter valid class times; the end must be after the start."}), 400
    db = get_db()
    cur = db.execute("INSERT INTO schedule_items (user_id,day_of_week,subject,start_time,end_time,room) VALUES (?,?,?,?,?,?)", (session["user_id"], day, subject, start, end, room))
    db.commit()
    row = db.execute("SELECT id,day_of_week,subject,start_time,end_time,room FROM schedule_items WHERE id=?", (cur.lastrowid,)).fetchone()
    return jsonify({"item": dict(row)}), 201


@app.patch("/api/schedule/<int:item_id>")
@login_required
def update_schedule_item(item_id):
    data = request.get_json(silent=True) or {}
    fields = {"day_of_week", "subject", "start_time", "end_time", "room"}
    if not any(k in data for k in fields):
        return jsonify({"error": "Provide timetable details to update."}), 400
    db = get_db()
    row = db.execute("SELECT * FROM schedule_items WHERE id=? AND user_id=?", (item_id, session["user_id"])).fetchone()
    if row is None:
        return jsonify({"error": "Class not found."}), 404
    day = int(data.get("day_of_week", row["day_of_week"]))
    subject = str(data.get("subject", row["subject"])).strip()
    start, end = data.get("start_time", row["start_time"]), data.get("end_time", row["end_time"])
    room = str(data.get("room", row["room"])).strip()
    if day not in range(6) or not subject or not valid_time(start) or not valid_time(end) or start >= end:
        return jsonify({"error": "Check the day, subject and class times."}), 400
    db.execute("UPDATE schedule_items SET day_of_week=?,subject=?,start_time=?,end_time=?,room=? WHERE id=? AND user_id=?", (day,subject,start,end,room,item_id,session["user_id"]))
    db.commit()
    return jsonify({"message": "Class updated."})


@app.delete("/api/schedule/<int:item_id>")
@login_required
def delete_schedule_item(item_id):
    cur = get_db().execute("DELETE FROM schedule_items WHERE id=? AND user_id=?", (item_id, session["user_id"]))
    get_db().commit()
    if not cur.rowcount:
        return jsonify({"error": "Class not found."}), 404
    return jsonify({"message": "Class removed."})


# --------------------------------------------------
# SUBJECTS, SYLLABUS, EXAMS AND ATTENDANCE
# --------------------------------------------------

@app.get("/api/academics")
@login_required
def get_academics():
    uid = session["user_id"]
    db = get_db()
    subjects = db.execute("SELECT id,name,code FROM subjects WHERE user_id=? ORDER BY name", (uid,)).fetchall()
    result = []
    for s in subjects:
        topics = db.execute("SELECT id,title,completed FROM syllabus_topics WHERE user_id=? AND subject_id=? ORDER BY id", (uid,s["id"])).fetchall()
        exams = db.execute("SELECT id,title,exam_date FROM exams WHERE user_id=? AND subject_id=? ORDER BY exam_date", (uid,s["id"])).fetchall()
        attendance = db.execute("SELECT COUNT(*) AS total, SUM(CASE WHEN status='Present' THEN 1 ELSE 0 END) AS present FROM attendance WHERE user_id=? AND subject_id=?", (uid,s["id"])).fetchone()
        total = attendance["total"] or 0
        result.append({"id":s["id"],"name":s["name"],"code":s["code"],"topics":[dict(t) for t in topics],"exams":[dict(e) for e in exams],"attendance_total":total,"attendance_present":attendance["present"] or 0,"attendance_percent":round((attendance["present"] or 0)*100/total) if total else None})
    return jsonify({"subjects": result})


@app.post("/api/academics/subjects")
@login_required
def create_subject():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    code = str(data.get("code", "")).strip()
    if not name or len(name) > 100:
        return jsonify({"error": "Enter a subject name (maximum 100 characters)."}), 400
    try:
        cur = get_db().execute("INSERT INTO subjects (user_id,name,code) VALUES (?,?,?)", (session["user_id"],name,code))
        get_db().commit()
    except sqlite3.IntegrityError:
        return jsonify({"error": "That subject already exists."}), 409
    return jsonify({"id":cur.lastrowid,"message":"Subject added."}), 201


@app.delete("/api/academics/subjects/<int:subject_id>")
@login_required
def delete_subject(subject_id):
    cur = get_db().execute("DELETE FROM subjects WHERE id=? AND user_id=?", (subject_id,session["user_id"]))
    get_db().commit()
    if not cur.rowcount:
        return jsonify({"error":"Subject not found."}), 404
    return jsonify({"message":"Subject deleted."})


@app.post("/api/academics/topics")
@login_required
def create_topic():
    data = request.get_json(silent=True) or {}
    try: subject_id = int(data.get("subject_id"))
    except (TypeError,ValueError): subject_id = 0
    title = str(data.get("title", "")).strip()
    db = get_db()
    subject = db.execute("SELECT id FROM subjects WHERE id=? AND user_id=?", (subject_id,session["user_id"])).fetchone()
    if subject is None: return jsonify({"error":"Choose one of your subjects."}), 404
    if not title or len(title)>160: return jsonify({"error":"Enter a topic (maximum 160 characters)."}), 400
    cur = db.execute("INSERT INTO syllabus_topics (user_id,subject_id,title) VALUES (?,?,?)", (session["user_id"],subject_id,title))
    db.commit()
    return jsonify({"id":cur.lastrowid,"message":"Topic added."}), 201


@app.patch("/api/academics/topics/<int:topic_id>")
@login_required
def update_topic(topic_id):
    data = request.get_json(silent=True) or {}
    if not isinstance(data.get("completed"), bool): return jsonify({"error":"Choose completed true or false."}), 400
    cur = get_db().execute("UPDATE syllabus_topics SET completed=? WHERE id=? AND user_id=?", (int(data["completed"]),topic_id,session["user_id"]))
    get_db().commit()
    if not cur.rowcount: return jsonify({"error":"Topic not found."}), 404
    return jsonify({"message":"Topic updated."})


@app.delete("/api/academics/topics/<int:topic_id>")
@login_required
def delete_topic(topic_id):
    cur = get_db().execute("DELETE FROM syllabus_topics WHERE id=? AND user_id=?", (topic_id,session["user_id"]))
    get_db().commit()
    if not cur.rowcount: return jsonify({"error":"Topic not found."}), 404
    return jsonify({"message":"Topic deleted."})


@app.post("/api/academics/exams")
@login_required
def create_exam():
    data = request.get_json(silent=True) or {}
    try: subject_id = int(data.get("subject_id"))
    except (TypeError,ValueError): subject_id = 0
    title, exam_date = str(data.get("title", "")).strip(), data.get("exam_date")
    db = get_db()
    subject = db.execute("SELECT id FROM subjects WHERE id=? AND user_id=?", (subject_id,session["user_id"])).fetchone()
    if subject is None: return jsonify({"error":"Choose one of your subjects."}), 404
    if not title or not valid_date(exam_date): return jsonify({"error":"Enter an exam name and valid date."}), 400
    cur = db.execute("INSERT INTO exams (user_id,subject_id,title,exam_date) VALUES (?,?,?,?)", (session["user_id"],subject_id,title,exam_date))
    db.commit()
    return jsonify({"id":cur.lastrowid,"message":"Exam added."}), 201


@app.delete("/api/academics/exams/<int:exam_id>")
@login_required
def delete_exam(exam_id):
    cur = get_db().execute("DELETE FROM exams WHERE id=? AND user_id=?", (exam_id,session["user_id"]))
    get_db().commit()
    if not cur.rowcount: return jsonify({"error":"Exam not found."}), 404
    return jsonify({"message":"Exam deleted."})


@app.post("/api/academics/attendance")
@login_required
def mark_attendance():
    data = request.get_json(silent=True) or {}
    try: subject_id = int(data.get("subject_id"))
    except (TypeError,ValueError): subject_id = 0
    class_date, status = data.get("class_date"), data.get("status")
    db = get_db()
    subject = db.execute("SELECT id FROM subjects WHERE id=? AND user_id=?", (subject_id,session["user_id"])).fetchone()
    if subject is None: return jsonify({"error":"Choose one of your subjects."}), 404
    if not valid_date(class_date) or status not in {"Present","Absent"}: return jsonify({"error":"Choose a valid date and attendance status."}), 400
    db.execute("INSERT INTO attendance (user_id,subject_id,class_date,status) VALUES (?,?,?,?) ON CONFLICT(user_id,subject_id,class_date) DO UPDATE SET status=excluded.status", (session["user_id"],subject_id,class_date,status))
    db.commit()
    return jsonify({"message":"Attendance saved."})


# --------------------------------------------------
# REMINDERS
# --------------------------------------------------

@app.get("/api/reminders")
@login_required
def list_reminders():
    rows = get_db().execute("SELECT id,title,reminder_date,reminder_time,category,notes,completed FROM reminders WHERE user_id=? ORDER BY completed,reminder_date,reminder_time", (session["user_id"],)).fetchall()
    return jsonify({"reminders":[dict(r) for r in rows]})


@app.post("/api/reminders")
@login_required
def create_reminder():
    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()
    date = data.get("reminder_date")
    time = data.get("reminder_time") or None
    category = str(data.get("category", "Assignment")).strip() or "Assignment"
    notes = str(data.get("notes", "")).strip()
    if not title or len(title)>120: return jsonify({"error":"Enter a reminder title (maximum 120 characters)."}), 400
    if not valid_date(date): return jsonify({"error":"Choose a valid reminder date."}), 400
    if time and not valid_time(time): return jsonify({"error":"Choose a valid reminder time."}), 400
    cur = get_db().execute("INSERT INTO reminders (user_id,title,reminder_date,reminder_time,category,notes) VALUES (?,?,?,?,?,?)", (session["user_id"],title,date,time,category,notes))
    get_db().commit()
    return jsonify({"id":cur.lastrowid,"message":"Reminder created."}), 201


@app.patch("/api/reminders/<int:reminder_id>")
@login_required
def update_reminder(reminder_id):
    data = request.get_json(silent=True) or {}
    if not isinstance(data.get("completed"), bool): return jsonify({"error":"Choose completed true or false."}), 400
    cur = get_db().execute("UPDATE reminders SET completed=? WHERE id=? AND user_id=?", (int(data["completed"]),reminder_id,session["user_id"]))
    get_db().commit()
    if not cur.rowcount: return jsonify({"error":"Reminder not found."}), 404
    return jsonify({"message":"Reminder updated."})


@app.delete("/api/reminders/<int:reminder_id>")
@login_required
def delete_reminder(reminder_id):
    cur = get_db().execute("DELETE FROM reminders WHERE id=? AND user_id=?", (reminder_id,session["user_id"]))
    get_db().commit()
    if not cur.rowcount: return jsonify({"error":"Reminder not found."}), 404
    return jsonify({"message":"Reminder deleted."})



    

@app.route("/api/ai/chat", methods=["POST"])
@login_required
def ai_chat():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()

    if not message:
        return jsonify({"error": "Please enter a message"}), 400

    uid = session["user_id"]
    db = get_db()

    subjects = db.execute(
        "SELECT id,name,code FROM subjects WHERE user_id=? ORDER BY name",
        (uid,)
    ).fetchall()

    academic_context = ""

    for s in subjects:
        academic_context += f"\nSubject: {s['name']} ({s['code']})"

        topics = db.execute(
            "SELECT title,completed FROM syllabus_topics WHERE user_id=? AND subject_id=?",
            (uid, s["id"])
        ).fetchall()

        exams = db.execute(
            "SELECT title,exam_date FROM exams WHERE user_id=? AND subject_id=? ORDER BY exam_date",
            (uid, s["id"])
        ).fetchall()

        academic_context += "\nSyllabus:"
        for topic in topics:
            status = "Completed" if topic["completed"] else "Pending"
            academic_context += f"\n- {topic['title']}: {status}"

        academic_context += "\nExams:"
        if exams:
            for exam in exams:
                academic_context += f"\n- {exam['title']}: {exam['exam_date']}"
        else:
            academic_context += "\n- No exams added"

    if not academic_context:
        academic_context = "The user has not added any subjects yet."

    system_message = (
        "You are OrganizeMe AI, a friendly personal academic assistant. "
        "Help with exams, subjects, syllabus and study planning. "
        "Use the academic information below. Never invent subjects, "
        "exams or dates. If information is missing, say so honestly.\n\n"
        "USER'S ACADEMIC INFORMATION:\n" + academic_context
    )

    groq_api_key = os.environ.get("GROQ_API_KEY")

    try:
        if groq_api_key:
            # Use Groq when deployed or when an API key is configured
            payload = {
                "model": "openai/gpt-oss-20b",
                "messages": [
                    {"role": "system", "content": system_message},
                    {"role": "user", "content": message}
                ],
                "temperature": 0.7
            }

            ai_request = urllib.request.Request(
    "https://api.groq.com/openai/v1/chat/completions",
    data=json.dumps(payload).encode("utf-8"),
    headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {groq_api_key}",
        "User-Agent": "OrganizeMe/1.0",
        "Accept": "application/json"
    },
    method="POST"
)
            with urllib.request.urlopen(ai_request, timeout=60) as response:
                result = json.loads(response.read().decode("utf-8"))

            reply = result["choices"][0]["message"]["content"]

        else:
            # Keep using local Ollama when no Groq key is configured
            payload = {
                "model": "llama3.2:1b",
                "messages": [
                    {"role": "system", "content": system_message},
                    {"role": "user", "content": message}
                ],
                "stream": False
            }

            ai_request = urllib.request.Request(
                "http://127.0.0.1:11434/api/chat",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST"
            )

            with urllib.request.urlopen(ai_request, timeout=120) as response:
                result = json.loads(response.read().decode("utf-8"))

            reply = result.get("message", {}).get("content", "")

        if not reply:
            return jsonify({"error": "The AI returned an empty response."}), 502

        return jsonify({"reply": reply})

    except urllib.error.HTTPError as error:
        error_details = error.read().decode("utf-8", errors="replace")
        print("AI API error:", error.code, error_details)
        return jsonify({
            "error": "The AI service returned an error. Please try again."
        }), 502

    except (urllib.error.URLError, TimeoutError) as error:
        print("AI connection error:", error)
        return jsonify({
            "error": "Could not connect to the AI service. Please try again."
        }), 503

    except Exception as error:
        print("AI error:", error)
        return jsonify({
            "error": "Something went wrong while generating your response."
        }), 500



# Initialize database when the application starts
init_db()


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )


  

 

