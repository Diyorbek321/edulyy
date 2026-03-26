from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_
from uuid import UUID
from typing import Optional
from datetime import datetime

from app.db.session import get_db
from app.models.models import ScheduleSession, Room, User, Group
from app.schemas.schemas import (
    ScheduleCreate, ScheduleUpdate, ScheduleOut,
    RoomCreate, RoomUpdate, RoomOut,
)
from app.api.deps import require_admin, require_admin_or_teacher

rooms_router = APIRouter()
schedule_router = APIRouter()


# ─── Conflict Detection ───────────────────────────────────────────────────────

async def check_room_conflict(
    db: AsyncSession, room_id: UUID, start_time: datetime, end_time: datetime, exclude_id: Optional[UUID] = None
):
    query = select(ScheduleSession).where(
        and_(
            ScheduleSession.room_id == room_id,
            ScheduleSession.is_canceled == False,
            or_(
                and_(ScheduleSession.start_time <= start_time, ScheduleSession.end_time > start_time),
                and_(ScheduleSession.start_time < end_time, ScheduleSession.end_time >= end_time),
                and_(ScheduleSession.start_time >= start_time, ScheduleSession.end_time <= end_time),
            ),
        )
    )
    if exclude_id:
        query = query.where(ScheduleSession.id != exclude_id)
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def check_teacher_conflict(
    db: AsyncSession, teacher_id: UUID, start_time: datetime, end_time: datetime, exclude_id: Optional[UUID] = None
):
    query = select(ScheduleSession).where(
        and_(
            ScheduleSession.teacher_id == teacher_id,
            ScheduleSession.is_canceled == False,
            or_(
                and_(ScheduleSession.start_time <= start_time, ScheduleSession.end_time > start_time),
                and_(ScheduleSession.start_time < end_time, ScheduleSession.end_time >= end_time),
                and_(ScheduleSession.start_time >= start_time, ScheduleSession.end_time <= end_time),
            ),
        )
    )
    if exclude_id:
        query = query.where(ScheduleSession.id != exclude_id)
    result = await db.execute(query)
    return result.scalar_one_or_none()


# ─── Rooms ────────────────────────────────────────────────────────────────────

@rooms_router.get("", response_model=list[RoomOut])
async def list_rooms(db: AsyncSession = Depends(get_db), _: User = Depends(require_admin_or_teacher)):
    result = await db.execute(select(Room))
    return result.scalars().all()


@rooms_router.post("", response_model=RoomOut, status_code=201)
async def create_room(payload: RoomCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    room = Room(**payload.model_dump())
    db.add(room)
    await db.flush()
    await db.refresh(room)
    return room


@rooms_router.put("/{room_id}", response_model=RoomOut)
async def update_room(room_id: UUID, payload: RoomUpdate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(Room).where(Room.id == room_id))
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(room, k, v)
    await db.flush()
    await db.refresh(room)
    return room


@rooms_router.delete("/{room_id}", status_code=204)
async def delete_room(room_id: UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(Room).where(Room.id == room_id))
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    await db.delete(room)
    await db.flush()


# ─── Schedule ─────────────────────────────────────────────────────────────────

@schedule_router.get("", response_model=list[ScheduleOut])
async def list_sessions(
    room_id: Optional[UUID] = Query(None),
    teacher_id: Optional[UUID] = Query(None),
    group_id: Optional[UUID] = Query(None),
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    query = select(ScheduleSession).where(ScheduleSession.is_canceled == False)
    if room_id:
        query = query.where(ScheduleSession.room_id == room_id)
    if teacher_id:
        query = query.where(ScheduleSession.teacher_id == teacher_id)
    if group_id:
        query = query.where(ScheduleSession.group_id == group_id)
    if date_from:
        query = query.where(ScheduleSession.start_time >= date_from)
    if date_to:
        query = query.where(ScheduleSession.end_time <= date_to)
    result = await db.execute(query.order_by(ScheduleSession.start_time))
    return result.scalars().all()


@schedule_router.post("", response_model=ScheduleOut, status_code=201)
async def create_session(
    payload: ScheduleCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    # Business rule: Room conflict check
    if payload.room_id:
        conflict = await check_room_conflict(db, payload.room_id, payload.start_time, payload.end_time)
        if conflict:
            raise HTTPException(status_code=409, detail="Room is already booked for this time slot")

    # Business rule: Teacher double-booking check
    teacher_conflict = await check_teacher_conflict(db, payload.teacher_id, payload.start_time, payload.end_time)
    if teacher_conflict:
        raise HTTPException(status_code=409, detail="Teacher is already assigned to another session at this time")

    session = ScheduleSession(**payload.model_dump())
    db.add(session)
    await db.flush()
    await db.refresh(session)
    return session


@schedule_router.put("/{session_id}", response_model=ScheduleOut)
async def update_session(
    session_id: UUID,
    payload: ScheduleUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(ScheduleSession).where(ScheduleSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    update_data = payload.model_dump(exclude_none=True)

    # Re-check conflicts if times are changing
    new_start = update_data.get("start_time", session.start_time)
    new_end = update_data.get("end_time", session.end_time)
    new_room = update_data.get("room_id", session.room_id)

    if new_room:
        conflict = await check_room_conflict(db, new_room, new_start, new_end, exclude_id=session_id)
        if conflict:
            raise HTTPException(status_code=409, detail="Room conflict detected")

    for k, v in update_data.items():
        setattr(session, k, v)
    await db.flush()
    await db.refresh(session)
    return session


@schedule_router.delete("/{session_id}", status_code=204)
async def cancel_session(session_id: UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(ScheduleSession).where(ScheduleSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    session.is_canceled = True
    await db.flush()
