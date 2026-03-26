from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone

from app.db.session import get_db
from app.models.models import Teacher, TeacherType, SupportBooking, User, BookingStatus
from app.schemas.schemas import (
    TeacherCreate, TeacherUpdate, TeacherOut,
    SupportBookingCreate, SupportBookingStatusUpdate, SupportBookingOut,
)
from app.core.security import get_password_hash
from app.models.models import UserRole
from app.api.deps import require_admin, require_admin_or_teacher, get_current_user

support_teachers_router = APIRouter()
support_bookings_router = APIRouter()


# ─── Support Teachers ─────────────────────────────────────────────────────────

@support_teachers_router.get("", response_model=list[TeacherOut])
async def list_support_teachers(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(
        select(Teacher).where(
            and_(Teacher.teacher_type == TeacherType.SUPPORT, Teacher.deleted_at.is_(None))
        )
    )
    return result.scalars().all()


@support_teachers_router.post("", response_model=TeacherOut, status_code=201)
async def add_support_teacher(
    payload: TeacherCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    from app.models.models import User as UserModel
    existing = await db.execute(select(UserModel).where(UserModel.email == payload.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")

    user = UserModel(
        email=payload.email,
        password_hash=get_password_hash(payload.password),
        role=UserRole.TEACHER,
    )
    db.add(user)
    await db.flush()

    teacher = Teacher(
        user_id=user.id,
        name=payload.name,
        phone=payload.phone,
        specialty=payload.specialty,
        teacher_type=TeacherType.SUPPORT,
        base_salary=payload.base_salary,
        hourly_rate=payload.hourly_rate,
        notes=payload.notes,
    )
    db.add(teacher)
    await db.flush()
    await db.refresh(teacher)
    return teacher


@support_teachers_router.put("/{teacher_id}", response_model=TeacherOut)
async def update_support_teacher(
    teacher_id: UUID,
    payload: TeacherUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Teacher).where(
            and_(Teacher.id == teacher_id, Teacher.teacher_type == TeacherType.SUPPORT, Teacher.deleted_at.is_(None))
        )
    )
    teacher = result.scalar_one_or_none()
    if not teacher:
        raise HTTPException(status_code=404, detail="Support teacher not found")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(teacher, k, v)
    await db.flush()
    await db.refresh(teacher)
    return teacher


@support_teachers_router.delete("/{teacher_id}", status_code=204)
async def remove_support_teacher(
    teacher_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Teacher).where(
            and_(Teacher.id == teacher_id, Teacher.teacher_type == TeacherType.SUPPORT, Teacher.deleted_at.is_(None))
        )
    )
    teacher = result.scalar_one_or_none()
    if not teacher:
        raise HTTPException(status_code=404, detail="Support teacher not found")
    teacher.deleted_at = datetime.now(timezone.utc)
    await db.flush()


# ─── Support Bookings ─────────────────────────────────────────────────────────

@support_bookings_router.get("", response_model=list[SupportBookingOut])
async def list_bookings(
    student_id: Optional[UUID] = Query(None),
    teacher_id: Optional[UUID] = Query(None),
    status: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    query = select(SupportBooking)
    if student_id:
        query = query.where(SupportBooking.student_id == student_id)
    if teacher_id:
        query = query.where(SupportBooking.support_teacher_id == teacher_id)
    if status:
        query = query.where(SupportBooking.status == status)
    result = await db.execute(query.order_by(SupportBooking.scheduled_at.desc()))
    return result.scalars().all()


@support_bookings_router.post("", response_model=SupportBookingOut, status_code=201)
async def create_booking(
    payload: SupportBookingCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    # Validate teacher is a support teacher
    teacher_result = await db.execute(
        select(Teacher).where(
            and_(
                Teacher.id == payload.support_teacher_id,
                Teacher.teacher_type == TeacherType.SUPPORT,
                Teacher.deleted_at.is_(None),
            )
        )
    )
    if not teacher_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Support teacher not found")

    booking = SupportBooking(**payload.model_dump())
    db.add(booking)
    await db.flush()
    await db.refresh(booking)
    return booking


@support_bookings_router.put("/{booking_id}/status", response_model=SupportBookingOut)
async def update_booking_status(
    booking_id: UUID,
    payload: SupportBookingStatusUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(select(SupportBooking).where(SupportBooking.id == booking_id))
    booking = result.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    booking.status = payload.status
    await db.flush()
    await db.refresh(booking)
    return booking
