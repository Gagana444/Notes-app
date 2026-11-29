import secrets
from functools import wraps

import mysql.connector
from flask import Flask, jsonify, redirect, render_template, request, session
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)
app.secret_key = "change-this-to-any-long-random-text"
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["PERMANENT_SESSION_LIFETIME"] = 60 * 60 * 24 * 14

DB_NAME = "notenest"
DB_CONFIG = {
    "host": "localhost",
    "user": "root",
    "password": "system",
}

CATEGORIES = ["General", "Study", "Work", "Personal", "Ideas"]
COLORS = ["blue", "green", "yellow", "red", "purple"]

WELCOME_TITLE = "Welcome to NoteNest"
WELCOME_BODY = (
    "# Hello! 👋\n"
    "NoteNest understands **Markdown**, so you can write *rich* notes quickly.\n\n"
    "## Try these\n"
    "- [x] Create your account\n"
    "- [ ] Tick this checklist item\n"
    "- [ ] Press **Ctrl + K** to open the command palette\n"
    "- [ ] Start a focus session with the timer in the sidebar\n"
    "- [ ] Open a note and click Share to get a public link\n\n"
    "> Tip: your notes save automatically while you type.\n"
)


# ---------- database ----------
def get_db():
    return mysql.connector.connect(database=DB_NAME, **DB_CONFIG)


def init_db():
    db = mysql.connector.connect(**DB_CONFIG)
    cur = db.cursor()
    cur.execute(f"CREATE DATABASE IF NOT EXISTS {DB_NAME} CHARACTER SET utf8mb4")
    cur.execute(f"USE {DB_NAME}")
    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(60) NOT NULL,
            email VARCHAR(120) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS notes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            title VARCHAR(150) NOT NULL,
            content TEXT NOT NULL,
            category VARCHAR(30) NOT NULL DEFAULT 'General',
            color VARCHAR(20) NOT NULL DEFAULT 'blue',
            tags VARCHAR(200) NOT NULL DEFAULT '',
            due_date DATE NULL,
            is_pinned TINYINT(1) NOT NULL DEFAULT 0,
            is_archived TINYINT(1) NOT NULL DEFAULT 0,
            is_deleted TINYINT(1) NOT NULL DEFAULT 0,
            share_token VARCHAR(40) NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    """)
    db.commit()
    cur.close()
    db.close()


def query(sql, params=(), one=False, write=False):
    db = get_db()
    cur = db.cursor(dictionary=True)
    cur.execute(sql, params)
    if write:
        db.commit()
        result = cur.lastrowid
    else:
        result = cur.fetchone() if one else cur.fetchall()
    cur.close()
    db.close()
    return result


@app.errorhandler(mysql.connector.Error)
def db_error(e):
    return jsonify({"error": "Database error: " + str(e)}), 500


# ---------- helpers ----------
def login_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if not session.get("uid"):
            return jsonify({"error": "Please log in"}), 401
        return f(*args, **kwargs)
    return wrapper


def start_session(uid, name):
    session.clear()
    session["uid"] = uid
    session["name"] = name
    session.permanent = True


def clean_tags(raw):
    tags = []
    for t in str(raw or "").split(","):
        t = t.strip().lower()[:20]
        if t and t not in tags:
            tags.append(t)
    return ",".join(tags[:8])


def clean_due(raw):
    from datetime import datetime
    if not raw:
        return None
    try:
        return datetime.strptime(str(raw), "%Y-%m-%d").date()
    except ValueError:
        return None


def read_note_data(data):
    if not isinstance(data, dict):
        return None, "Invalid data"
    title = str(data.get("title") or "").strip()[:150]
    content = str(data.get("content") or "").rstrip()[:20000]
    category = data.get("category", "General")
    color = data.get("color", "blue")
    if not title and not content.strip():
        return None, "Write something first"
    if category not in CATEGORIES:
        category = "General"
    if color not in COLORS:
        color = "blue"
    values = (title or "Untitled", content, category, color,
              clean_tags(data.get("tags")), clean_due(data.get("due_date")))
    return values, None


def note_row(n):
    n.pop("user_id", None)
    n["created_at"] = str(n["created_at"])
    n["updated_at"] = str(n["updated_at"])
    n["due_date"] = n["due_date"].isoformat() if n["due_date"] else None
    return n


# ---------- pages ----------
@app.route("/")
def home():
    if not session.get("uid"):
        return redirect("/login")
    return render_template("index.html", user={"name": session.get("name", "")})


@app.route("/login")
def login_page():
    if session.get("uid"):
        return redirect("/")
    return render_template("login.html")


@app.route("/s/<token>")
def shared_page(token):
    n = query(
        "SELECT n.title, n.content, n.category, n.updated_at, u.name "
        "FROM notes n JOIN users u ON u.id = n.user_id "
        "WHERE n.share_token=%s AND n.is_deleted=0",
        (token,), one=True,
    )
    if not n:
        return render_template("shared.html", note=None), 404
    n["updated_at"] = str(n["updated_at"])[:16]
    return render_template("shared.html", note=n)


# ---------- auth ----------
@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name") or "").strip()[:60]
    email = str(data.get("email") or "").strip().lower()[:120]
    password = str(data.get("password") or "")

    if not name:
        return jsonify({"error": "Please enter your name"}), 400
    if "@" not in email or "." not in email:
        return jsonify({"error": "Please enter a valid email"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if query("SELECT id FROM users WHERE email=%s", (email,), one=True):
        return jsonify({"error": "That email is already registered"}), 409

    uid = query(
        "INSERT INTO users (name, email, password_hash) VALUES (%s, %s, %s)",
        (name, email, generate_password_hash(password, method="pbkdf2:sha256")),
        write=True,
    )
    query(
        "INSERT INTO notes (user_id, title, content, color, is_pinned) VALUES (%s, %s, %s, 'purple', 1)",
        (uid, WELCOME_TITLE, WELCOME_BODY), write=True,
    )
    start_session(uid, name)
    return jsonify({"ok": True}), 201


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    user = query("SELECT * FROM users WHERE email=%s", (email,), one=True)
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Wrong email or password"}), 401
    start_session(user["id"], user["name"])
    return jsonify({"ok": True})


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


# ---------- notes ----------
@app.route("/api/notes", methods=["GET"])
@login_required
def get_notes():
    rows = query("SELECT * FROM notes WHERE user_id=%s ORDER BY updated_at DESC",
                 (session["uid"],))
    return jsonify([note_row(n) for n in rows])


@app.route("/api/notes", methods=["POST"])
@login_required
def add_note():
    values, error = read_note_data(request.get_json(silent=True))
    if error:
        return jsonify({"error": error}), 400
    new_id = query(
        "INSERT INTO notes (user_id, title, content, category, color, tags, due_date) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s)",
        (session["uid"],) + values, write=True,
    )
    return jsonify({"id": new_id}), 201


@app.route("/api/notes/<int:nid>", methods=["PUT"])
@login_required
def update_note(nid):
    values, error = read_note_data(request.get_json(silent=True))
    if error:
        return jsonify({"error": error}), 400
    query(
        "UPDATE notes SET title=%s, content=%s, category=%s, color=%s, tags=%s, due_date=%s "
        "WHERE id=%s AND user_id=%s",
        values + (nid, session["uid"]), write=True,
    )
    return jsonify({"ok": True})


@app.route("/api/notes/<int:nid>/content", methods=["PATCH"])
@login_required
def update_content(nid):
    data = request.get_json(silent=True) or {}
    content = str(data.get("content") or "").rstrip()[:20000]
    query("UPDATE notes SET content=%s, updated_at=updated_at WHERE id=%s AND user_id=%s",
          (content, nid, session["uid"]), write=True)
    return jsonify({"ok": True})


FLAGS = {"pin": "is_pinned", "archive": "is_archived", "trash": "is_deleted"}


@app.route("/api/notes/<int:nid>/toggle/<action>", methods=["PATCH"])
@login_required
def toggle(nid, action):
    col = FLAGS.get(action)
    if not col:
        return jsonify({"error": "Unknown action"}), 400
    extra = "" if action == "pin" else ", is_pinned = 0"
    query(
        f"UPDATE notes SET {col} = NOT {col}{extra}, updated_at = updated_at "
        "WHERE id=%s AND user_id=%s",
        (nid, session["uid"]), write=True,
    )
    return jsonify({"ok": True})


@app.route("/api/notes/<int:nid>/duplicate", methods=["POST"])
@login_required
def duplicate(nid):
    new_id = query(
        "INSERT INTO notes (user_id, title, content, category, color, tags, due_date) "
        "SELECT user_id, LEFT(CONCAT(title, ' (copy)'), 150), content, category, color, tags, due_date "
        "FROM notes WHERE id=%s AND user_id=%s",
        (nid, session["uid"]), write=True,
    )
    return jsonify({"id": new_id}), 201


@app.route("/api/notes/<int:nid>/share", methods=["POST"])
@login_required
def share(nid):
    data = request.get_json(silent=True) or {}
    note = query("SELECT share_token FROM notes WHERE id=%s AND user_id=%s",
                 (nid, session["uid"]), one=True)
    if not note:
        return jsonify({"error": "Note not found"}), 404

    if data.get("enable"):
        token = note["share_token"] or secrets.token_urlsafe(12)
    else:
        token = None
    query("UPDATE notes SET share_token=%s, updated_at=updated_at WHERE id=%s AND user_id=%s",
          (token, nid, session["uid"]), write=True)
    return jsonify({"token": token})


@app.route("/api/notes/trash", methods=["DELETE"])
@login_required
def empty_trash():
    query("DELETE FROM notes WHERE is_deleted=1 AND user_id=%s", (session["uid"],), write=True)
    return jsonify({"ok": True})


@app.route("/api/notes/<int:nid>", methods=["DELETE"])
@login_required
def delete_note(nid):
    query("DELETE FROM notes WHERE id=%s AND user_id=%s", (nid, session["uid"]), write=True)
    return jsonify({"ok": True})


@app.route("/api/notes/import", methods=["POST"])
@login_required
def import_notes():
    data = request.get_json(silent=True)
    if not isinstance(data, list):
        return jsonify({"error": "Invalid backup file"}), 400
    count = 0
    for item in data[:500]:
        values, error = read_note_data(item)
        if error:
            continue
        query(
            "INSERT INTO notes (user_id, title, content, category, color, tags, due_date, is_pinned) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (session["uid"],) + values + (1 if item.get("is_pinned") else 0,), write=True,
        )
        count += 1
    return jsonify({"imported": count})


if __name__ == "__main__":
    try:
        init_db()
    except mysql.connector.Error as e:
        print("\nCould not connect to MySQL. Check the password in DB_CONFIG.\n", e)
        raise
    app.run(debug=True)