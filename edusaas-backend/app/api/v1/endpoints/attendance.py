from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from uuid import UUID
from typing import Optional
from datetime import datetime, date

from app.db.session import get_db
from app.models.models import Attendance, ScheduleSession, GroupEnrollment, User
from app.schemas.schemas import AttendanceBatch, AttendanceOut
from app.api.deps import require_admin_or_teacher, get_current_user

router = APIRouter()


@router.get("", response_model=list[AttendanceOut])
async def list_attendance(
    group_id: Optional[UUID] = Query(None),
    session_id: Optional[UUID] = Query(None),
    date_str: Optional[str] = Query(None, alias="date"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    query = select(Attendance)
    if session_id:
        query = query.where(Attendance.session_id == session_id)
    if group_id:
        query = query.join(ScheduleSession, ScheduleSession.id == Attendance.session_id).where(
            ScheduleSession.group_id == group_id
        )
    if date_str:
        try:
            d = date.fromisoformat(date_str)
            day_start = datetime(d.year, d.month, d.day)
            day_end = datetime(d.year, d.month, d.day, 23, 59, 59)
            query = query.join(ScheduleSession, ScheduleSession.id == Attendance.session_id, isouter=True).where(
                and_(ScheduleSession.start_time >= day_start, ScheduleSession.start_time <= day_end)
            )
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/batch", response_model=list[AttendanceOut], status_code=201)
async def batch_attendance(
    payload: AttendanceBatch,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_teacher),
):
    # Verify session exists
    session_result = await db.execute(select(ScheduleSession).where(ScheduleSession.id == payload.session_id))
    if not session_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Session not found")

    created = []
    for record in payload.records:
        # Upsert: check if attendance already exists
        existing_result = await db.execute(
            select(Attendance).where(
                and_(Attendance.session_id == payload.session_id, Attendance.student_id == record.student_id)
            )
        )
        existing = existing_result.scalar_one_or_none()

        if existing:
            existing.status = record.status
            existing.comment = record.comment
            existing.marked_by = current_user.id
            await db.flush()
            await db.refresh(existing)
            created.append(existing)
        else:
            att = Attendance(
                session_id=payload.session_id,
                student_id=record.student_id,
                status=record.status,
                comment=record.comment,
                marked_by=current_user.id,
            )
            db.add(att)
            await db.flush()
            await db.refresh(att)
            created.append(att)

    return created


@router.get("/student/{student_id}", response_model=list[AttendanceOut])
async def student_attendance(
    student_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(
        select(Attendance).where(Attendance.student_id == student_id).order_by(Attendance.created_at.desc())
    )
    return result.scalars().all()
