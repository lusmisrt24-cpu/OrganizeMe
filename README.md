# OrganizeMe

A private personal organizer built with React + Vite, Flask, SQLite, and a lightweight PWA setup.

## What works in this starter
- Private account registration and login
- Password hashing on the backend
- Session-based authentication
- Add, view, complete, and delete tasks
- Pink, cream, and beige responsive dashboard
- PWA manifest and service-worker registration

This is the foundation. Timetable, exams, attendance, reminders, analytics, and AI will be added in later phases.

## Requirements
- Python 3.10+
- Node.js 20.19+ or 22.12+
- VS Code

## 1. Backend setup (PowerShell)
Open a terminal in the `backend` folder:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python app.py
```

The API runs at `http://127.0.0.1:5000`.

If PowerShell blocks activation, run this once in that terminal:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

## 2. Frontend setup
Open a second terminal in the project root:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL Vite prints, usually `http://localhost:5173`.

## 3. First use
1. Register a private account.
2. Log in.
3. Add a task with a title and optional due date.
4. Mark it complete or delete it.

The database is created automatically at `backend/organize_me.db`.

## Project structure

```text
organize-me/
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   ├── .env.example
│   └── .gitignore
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── public/
│   │   ├── manifest.webmanifest
│   │   ├── sw.js
│   │   └── icon.svg
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       └── styles.css
└── README.md
```

## Security notes before deployment
- Change `SECRET_KEY` to a long random value.
- Set `SESSION_COOKIE_SECURE=1` when using HTTPS.
- Use HTTPS in production.
- Add CSRF protection before exposing state-changing endpoints publicly.
- Back up the SQLite database. For a multi-user production deployment, consider PostgreSQL.
- The service worker only caches the app shell; it does not cache private API responses.
