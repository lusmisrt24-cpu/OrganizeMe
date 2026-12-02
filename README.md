# OrganizeMe ♡

A personal organizer and academic assistant designed to make everyday college life easier. OrganizeMe brings your schedule, academics, tasks, reminders, and personal notes together in one place.

## ✨ Features

- **Personal Dashboard** – Keep track of your daily activities.
- **Calendar & Weekly Schedule** – Organize your plans and timetable.
- **Academic Manager** – Manage subjects, syllabus progress, exams, and attendance.
- **Task Manager** – Add, track, and complete daily tasks.
- **Smart Reminders** – Set reminders with browser notifications.
- **Private Diary** – Write personal notes protected by a PIN.
- **AI Assistant** – Get academic assistance using a locally running LLM.
- **Installable PWA** – Access the app like a mobile application.

## 🛠️ Tech Stack

**Frontend**
- React.js
- Vite
- JavaScript
- CSS

**Backend**
- Python
- Flask
- SQLite
- Flask-CORS

**AI**
- Ollama
- Llama 3.2 (1B)

## 📁 Project Structure

```text
OrganizeMe/
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/
│   └── src/
├── .gitignore
└── README.md
```

## 🚀 Run Locally

### 1. Clone the repository

```bash
git clone https://github.com/lusmisrt24-cpu/OrganizeMe.git
cd OrganizeMe
```

### 2. Backend setup

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python app.py
```

### 3. Frontend setup

Open another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL provided by Vite.

### 4. AI Assistant setup

Install Ollama, download the required model, and start Ollama locally:

```bash
ollama pull llama3.2:1b
```

The AI assistant requires the backend to be able to access the local Ollama service.

## 🔐 Security

- Password hashing
- Session-based authentication
- Private diary PIN protection
- Environment variables for sensitive configuration
- Database and environment files excluded from Git

## 💗 About

OrganizeMe is a personal project built to simplify student life by combining productivity, academic organization, and AI assistance in one application.

---

*Built with care ♡*