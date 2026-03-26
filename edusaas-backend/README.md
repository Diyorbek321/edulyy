# EduSaaS Backend API

A production-ready FastAPI backend for the EduSaaS education management platform.

## 🏗 Tech Stack

| Layer | Technology |
|---|---|
| Framework | FastAPI 0.111 |
| ORM | SQLAlchemy 2.0 (async) |
| Database | PostgreSQL 16 |
| Migrations | Alembic |
| Auth | JWT (python-jose) |
| File Storage | Local / AWS S3 / Cloudinary |
| Real-time Chat | WebSockets (built-in) |
| SMS | Twilio |
| Cache/Queue | Redis |
| Containerisation | Docker + Docker Compose |

---

## 🚀 Quick Start

### Option A — Docker Compose (recommended)

```bash
# 1. Clone / unzip the project
cd edusaas-backend

# 2. Start all services (API + PostgreSQL + Redis)
docker-compose up --build

# 3. Run migrations (first time)
docker-compose exec api alembic upgrade head

# 4. Seed initial data
docker-compose exec api python seed.py
```

API available at: http://localhost:8000  
Swagger docs: http://localhost:8000/docs

---

### Option B — Local Python

```bash
# 1. Create virtualenv
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure environment
cp .env.example .env
# Edit .env with your DATABASE_URL etc.

# 4. Run migrations
alembic upgrade head

# 5. Seed data
python seed.py

# 6. Start server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

---

## 🔑 Default Credentials (after seeding)

| Role | Email | Password |
|---|---|---|
| Admin | admin@edusaas.com | Admin1234! |
| Teacher | teacher@edusaas.com | Teacher1234! |
| Support Teacher | support@edusaas.com | Support1234! |
| Student 1-3 | student1@edusaas.com | Student1234! |

---

## 📡 API Overview

| Module | Prefix | Description |
|---|---|---|
| Auth | `/api/v1/auth` | Login, refresh, me |
| Teachers | `/api/v1/teachers` | CRUD + avatar upload |
| Support Teachers | `/api/v1/support-teachers` | CRUD |
| Support Bookings | `/api/v1/support-bookings` | 30-min booking system |
| Students | `/api/v1/students` | CRUD + avatar + soft delete |
| Courses | `/api/v1/courses` | CRUD |
| Groups | `/api/v1/groups` | CRUD + enroll/unenroll |
| Rooms | `/api/v1/rooms` | CRUD |
| Schedule | `/api/v1/schedule` | Sessions + conflict prevention |
| Attendance | `/api/v1/attendance` | Batch recording |
| Payments | `/api/v1/payments` | Transactions + void |
| Salaries | `/api/v1/salaries` | Auto-calculate + snapshots |
| Rewards | `/api/v1/rewards` | Gamification rewards |
| Gamification | `/api/v1/gamification` | Coins + purchases |
| Chat | `/api/v1/chats` | REST + WebSocket real-time |
| SMS | `/api/v1/sms` | Send + templates |

Full interactive docs: **http://localhost:8000/docs**

---

## ⚙️ Environment Variables

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | Async PostgreSQL URL | required |
| `SECRET_KEY` | JWT signing key (32+ chars) | required |
| `STORAGE_BACKEND` | `local` / `s3` / `cloudinary` | `local` |
| `TWILIO_ACCOUNT_SID` | Twilio SID for SMS | optional |
| `REDIS_URL` | Redis connection URL | `redis://localhost:6379/0` |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins | `http://localhost:3000` |

---

## 🗄 Database Migrations

```bash
# Create a new migration
alembic revision --autogenerate -m "describe change"

# Apply migrations
alembic upgrade head

# Rollback one step
alembic downgrade -1
```

---

## 🧪 Running Tests

```bash
# Install test deps (included in requirements.txt)
pip install pytest pytest-asyncio httpx aiosqlite

# Run all tests
pytest tests/ -v

# With coverage
pytest tests/ -v --cov=app --cov-report=term-missing
```

---

## 💬 WebSocket Chat

Connect to real-time chat:
```
ws://localhost:8000/api/v1/chats/ws/{chat_id}?token=<jwt_access_token>
```

Send messages as JSON:
```json
{ "text": "Hello everyone!" }
```

Received messages:
```json
{
  "id": "uuid",
  "chat_id": "uuid",
  "sender_id": "uuid",
  "text": "Hello everyone!",
  "created_at": "2025-01-01T12:00:00"
}
```

---

## 🔒 Business Rules Implemented

1. **Debt Calculation** — Dynamic: `(months_enrolled × course_price) - total_payments`
2. **Room Conflict Prevention** — Returns `409 Conflict` on overlapping bookings
3. **Teacher Double-Booking** — Prevents same teacher in two sessions at once
4. **Salary Snapshotting** — Copies `hourly_rate` & `base_salary` into salary record at payment time
5. **Soft Deletes** — Students, Teachers, Payments use `deleted_at` instead of hard DELETE
6. **Real-time Chat** — WebSocket broadcasts + REST persistence in one call
7. **RBAC** — Admin / Teacher / Student roles with per-endpoint enforcement

---

## 📁 Project Structure

```
edusaas-backend/
├── app/
│   ├── api/
│   │   ├── deps.py              # Auth dependencies, role checkers
│   │   └── v1/
│   │       ├── router.py        # Master router
│   │       └── endpoints/
│   │           ├── auth.py
│   │           ├── teachers.py
│   │           ├── students.py
│   │           ├── courses_groups.py
│   │           ├── schedule.py
│   │           ├── attendance.py
│   │           ├── payments.py
│   │           ├── salaries.py
│   │           ├── gamification.py
│   │           ├── chats.py
│   │           ├── sms.py
│   │           └── support.py
│   ├── core/
│   │   ├── config.py            # Settings (pydantic-settings)
│   │   └── security.py          # JWT + password hashing
│   ├── db/
│   │   └── session.py           # Async SQLAlchemy engine
│   ├── models/
│   │   └── models.py            # All SQLAlchemy models
│   ├── schemas/
│   │   └── schemas.py           # All Pydantic schemas
│   ├── services/
│   │   ├── storage.py           # File upload (local/S3/Cloudinary)
│   │   └── sms.py               # Twilio SMS service
│   └── main.py                  # FastAPI app factory
├── alembic/
│   └── env.py                   # Async Alembic config
├── tests/
│   └── test_api.py              # Integration tests
├── seed.py                      # Database seeder
├── alembic.ini
├── docker-compose.yml
├── Dockerfile
├── requirements.txt
└── .env.example
```
