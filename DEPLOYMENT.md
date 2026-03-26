# EduSaaS Deployment Guide

## Prerequisites

- Docker & Docker Compose installed
- Domain name (optional, for SSL)
- VPS with at least 2GB RAM (Ubuntu 22.04+ recommended)

---

## Quick Start (Docker Compose)

### 1. Clone the repository

```bash
git clone https://github.com/Diyorbek321/edulyy.git
cd edulyy
```

### 2. Configure environment

```bash
cp .env.production.example .env.production
```

Edit `.env.production` and set:
- `SECRET_KEY` — Generate with: `python -c "import secrets; print(secrets.token_urlsafe(64))"`
- `POSTGRES_PASSWORD` — Use a strong password
- `ALLOWED_ORIGINS` — Your frontend domain (e.g., `https://yourdomain.com`)
- `VITE_API_URL` — Your backend URL (e.g., `https://api.yourdomain.com/api/v1`)
- `VITE_WS_URL` — Your WebSocket URL (e.g., `wss://api.yourdomain.com/api/v1`)

### 3. Start all services

```bash
docker compose up -d
```

This starts:
- **PostgreSQL 16** (port 5432)
- **Redis 7** (port 6379)
- **FastAPI backend** (port 8000)
- **React frontend** (port 3000)

Migrations run automatically on first start.

### 4. Seed the database (first time only)

```bash
docker compose exec backend python -m app.db.seed
```

### 5. Verify

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000/docs
- Health check: http://localhost:8000/health

---

## Production Deployment (VPS + Nginx + SSL)

### 1. Install Docker on your VPS

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
```

### 2. Set up the project

```bash
git clone https://github.com/Diyorbek321/edulyy.git
cd edulyy
cp .env.production.example .env.production
# Edit .env.production with production values
```

### 3. Start services

```bash
docker compose up -d
```

### 4. Install Nginx and Certbot

```bash
sudo apt install nginx certbot python3-certbot-nginx -y
```

### 5. Configure Nginx

Copy the provided Nginx config:

```bash
sudo cp nginx/nginx.conf /etc/nginx/sites-available/edusaas
sudo ln -sf /etc/nginx/sites-available/edusaas /etc/nginx/sites-enabled/
```

Edit the file and replace `yourdomain.com` with your actual domain.

### 6. Get SSL certificate

```bash
sudo certbot --nginx -d yourdomain.com -d api.yourdomain.com
```

### 7. Restart Nginx

```bash
sudo nginx -t && sudo systemctl restart nginx
```

---

## Environment Variables

| Variable | Description | Required |
|---|---|---|
| `SECRET_KEY` | JWT signing key (64+ chars) | Yes |
| `POSTGRES_PASSWORD` | Database password | Yes |
| `DATABASE_URL` | Async DB connection string | Auto-set by docker-compose |
| `REDIS_URL` | Redis connection string | Auto-set by docker-compose |
| `ALLOWED_ORIGINS` | CORS allowed origins (comma-separated) | Yes |
| `VITE_API_URL` | Frontend API base URL | Yes |
| `VITE_WS_URL` | Frontend WebSocket base URL | Yes |
| `STORAGE_BACKEND` | File storage: `local`, `s3`, `cloudinary` | No (default: `local`) |
| `ESKIZ_EMAIL` | SMS provider email | No |
| `ESKIZ_PASSWORD` | SMS provider password | No |
| `DEBUG` | Enable debug mode | No (default: `False`) |

---

## Useful Commands

```bash
# View logs
docker compose logs -f backend
docker compose logs -f frontend

# Restart a service
docker compose restart backend

# Run database migrations
docker compose exec backend python -m alembic upgrade head

# Stop all services
docker compose down

# Stop and remove volumes (WARNING: deletes data)
docker compose down -v

# Rebuild after code changes
docker compose build --no-cache
docker compose up -d
```

---

## Architecture

```
                    ┌──────────────┐
                    │    Nginx     │
                    │  (SSL/Proxy) │
                    └──────┬───────┘
                           │
              ┌────────────┼────────────┐
              │                         │
     ┌────────▼────────┐      ┌────────▼────────┐
     │    Frontend      │      │    Backend       │
     │  (React + Nginx) │      │  (FastAPI)       │
     │    Port 3000     │      │    Port 8000     │
     └─────────────────┘      └────────┬─────────┘
                                       │
                          ┌────────────┼────────────┐
                          │                         │
                 ┌────────▼────────┐      ┌────────▼────────┐
                 │   PostgreSQL    │      │      Redis      │
                 │   Port 5432    │      │    Port 6379    │
                 └────────────────┘      └────────────────┘
```

---

## CI/CD

The project includes a GitHub Actions workflow (`.github/workflows/ci.yml`) that runs on every push/PR to `main`:

1. **Frontend**: TypeScript check + build
2. **Backend**: Import check with test database
3. **Docker**: Build verification for both images

To deploy automatically, add deployment steps to the workflow with your server credentials.
