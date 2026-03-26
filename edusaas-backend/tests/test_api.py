"""
Integration tests for EduSaaS API.
Run: pytest tests/ -v
"""
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy import text

from app.main import app
from app.db.session import Base, get_db
from app.core.security import get_password_hash
from app.models.models import User, UserRole

# Use SQLite in-memory for tests
TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

test_engine = create_async_engine(TEST_DATABASE_URL, echo=False)
TestSessionLocal = async_sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)


async def override_get_db():
    async with TestSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


app.dependency_overrides[get_db] = override_get_db


@pytest_asyncio.fixture(scope="function", autouse=True)
async def setup_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest_asyncio.fixture
async def admin_token(client: AsyncClient):
    """Create admin user and return JWT token."""
    async with TestSessionLocal() as db:
        user = User(
            email="admin@test.com",
            password_hash=get_password_hash("Admin1234!"),
            role=UserRole.ADMIN,
        )
        db.add(user)
        await db.commit()

    resp = await client.post("/api/v1/auth/login", json={"email": "admin@test.com", "password": "Admin1234!"})
    assert resp.status_code == 200
    return resp.json()["access_token"]


@pytest_asyncio.fixture
async def auth_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


# ─── Auth Tests ───────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_health(client):
    resp = await client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"


@pytest.mark.asyncio
async def test_login_success(client, admin_token):
    assert admin_token is not None


@pytest.mark.asyncio
async def test_login_wrong_password(client, auth_headers):
    resp = await client.post("/api/v1/auth/login", json={"email": "admin@test.com", "password": "wrong"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_me(client, auth_headers):
    resp = await client.get("/api/v1/auth/me", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["email"] == "admin@test.com"


# ─── Teacher Tests ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_teacher(client, auth_headers):
    payload = {
        "email": "teacher@test.com",
        "password": "Teacher1234!",
        "name": "Alice Smith",
        "specialty": "Math",
        "teacher_type": "MAIN",
        "base_salary": 1000,
        "hourly_rate": 20,
    }
    resp = await client.post("/api/v1/teachers", json=payload, headers=auth_headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Alice Smith"
    assert data["specialty"] == "Math"
    return data["id"]


@pytest.mark.asyncio
async def test_list_teachers(client, auth_headers):
    await test_create_teacher(client, auth_headers)
    resp = await client.get("/api/v1/teachers", headers=auth_headers)
    assert resp.status_code == 200
    assert len(resp.json()) >= 1


@pytest.mark.asyncio
async def test_teacher_duplicate_email(client, auth_headers):
    payload = {"email": "dup@test.com", "password": "Pass1234!", "name": "T1", "teacher_type": "MAIN", "base_salary": 0, "hourly_rate": 0}
    await client.post("/api/v1/teachers", json=payload, headers=auth_headers)
    resp = await client.post("/api/v1/teachers", json=payload, headers=auth_headers)
    assert resp.status_code == 409


# ─── Student Tests ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_student(client, auth_headers):
    resp = await client.post("/api/v1/students", json={"name": "Bob Jones", "phone": "+1234"}, headers=auth_headers)
    assert resp.status_code == 201
    assert resp.json()["name"] == "Bob Jones"


@pytest.mark.asyncio
async def test_list_students(client, auth_headers):
    await test_create_student(client, auth_headers)
    resp = await client.get("/api/v1/students", headers=auth_headers)
    assert resp.status_code == 200
    assert len(resp.json()) >= 1


@pytest.mark.asyncio
async def test_soft_delete_student(client, auth_headers):
    resp = await client.post("/api/v1/students", json={"name": "To Delete"}, headers=auth_headers)
    student_id = resp.json()["id"]
    del_resp = await client.delete(f"/api/v1/students/{student_id}", headers=auth_headers)
    assert del_resp.status_code == 204
    # Should not appear in list
    list_resp = await client.get("/api/v1/students", headers=auth_headers)
    ids = [s["id"] for s in list_resp.json()]
    assert student_id not in ids


# ─── Course Tests ─────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_create_course(client, auth_headers):
    resp = await client.post("/api/v1/courses", json={"name": "Python 101", "price_per_month": 100}, headers=auth_headers)
    assert resp.status_code == 201
    assert resp.json()["name"] == "Python 101"


# ─── Room & Schedule Conflict Tests ───────────────────────────────────────────

@pytest.mark.asyncio
async def test_room_conflict_prevention(client, auth_headers):
    # Create prerequisites
    room_resp = await client.post("/api/v1/rooms", json={"name": "Lab 1", "capacity": 10}, headers=auth_headers)
    room_id = room_resp.json()["id"]

    teacher_resp = await client.post("/api/v1/teachers", json={
        "email": "sch_teacher@test.com", "password": "Pass1234!", "name": "Schedule Teacher",
        "teacher_type": "MAIN", "base_salary": 0, "hourly_rate": 0
    }, headers=auth_headers)
    teacher_id = teacher_resp.json()["id"]

    course_resp = await client.post("/api/v1/courses", json={"name": "Test Course", "price_per_month": 0}, headers=auth_headers)
    course_id = course_resp.json()["id"]

    group_resp = await client.post("/api/v1/groups", json={
        "name": "Group 1", "course_id": course_id, "teacher_id": teacher_id, "room_id": room_id
    }, headers=auth_headers)
    group_id = group_resp.json()["id"]

    session_payload = {
        "group_id": group_id,
        "room_id": room_id,
        "teacher_id": teacher_id,
        "start_time": "2025-06-01T09:00:00",
        "end_time": "2025-06-01T11:00:00",
    }
    resp1 = await client.post("/api/v1/schedule", json=session_payload, headers=auth_headers)
    assert resp1.status_code == 201

    # Same room, overlapping time -> conflict
    teacher2_resp = await client.post("/api/v1/teachers", json={
        "email": "teacher2@test.com", "password": "Pass1234!", "name": "Teacher 2",
        "teacher_type": "MAIN", "base_salary": 0, "hourly_rate": 0
    }, headers=auth_headers)
    teacher2_id = teacher2_resp.json()["id"]

    session_payload2 = {**session_payload, "teacher_id": teacher2_id, "start_time": "2025-06-01T10:00:00", "end_time": "2025-06-01T12:00:00"}
    resp2 = await client.post("/api/v1/schedule", json=session_payload2, headers=auth_headers)
    assert resp2.status_code == 409


# ─── Gamification Tests ───────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_coin_workflow(client, auth_headers):
    # Create student
    student_resp = await client.post("/api/v1/students", json={"name": "Coin Student"}, headers=auth_headers)
    student_id = student_resp.json()["id"]

    # Add coins
    resp = await client.post("/api/v1/gamification/coins", json={"student_id": student_id, "amount": 100, "reason": "Test"}, headers=auth_headers)
    assert resp.status_code == 201

    # Create reward
    reward_resp = await client.post("/api/v1/rewards", json={"name": "Prize", "cost_coins": 50, "stock": 10}, headers=auth_headers)
    reward_id = reward_resp.json()["id"]

    # Redeem reward
    redeem_resp = await client.post("/api/v1/gamification/purchases", json={"student_id": student_id, "reward_id": reward_id}, headers=auth_headers)
    assert redeem_resp.status_code == 201
    assert redeem_resp.json()["coins_spent"] == 50


@pytest.mark.asyncio
async def test_insufficient_coins(client, auth_headers):
    student_resp = await client.post("/api/v1/students", json={"name": "Poor Student"}, headers=auth_headers)
    student_id = student_resp.json()["id"]

    reward_resp = await client.post("/api/v1/rewards", json={"name": "Expensive Prize", "cost_coins": 999, "stock": 5}, headers=auth_headers)
    reward_id = reward_resp.json()["id"]

    resp = await client.post("/api/v1/gamification/purchases", json={"student_id": student_id, "reward_id": reward_id}, headers=auth_headers)
    assert resp.status_code == 400


# ─── Payment Tests ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_payment_crud(client, auth_headers):
    student_resp = await client.post("/api/v1/students", json={"name": "Paying Student"}, headers=auth_headers)
    student_id = student_resp.json()["id"]

    pay_resp = await client.post("/api/v1/payments", json={"student_id": student_id, "amount": 150.0, "description": "Month 1"}, headers=auth_headers)
    assert pay_resp.status_code == 201
    assert pay_resp.json()["status"] == "PENDING"

    payment_id = pay_resp.json()["id"]
    update_resp = await client.put(f"/api/v1/payments/{payment_id}", json={"status": "SUCCESS"}, headers=auth_headers)
    assert update_resp.status_code == 200
    assert update_resp.json()["status"] == "SUCCESS"
