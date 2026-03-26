from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone

from app.db.session import get_db
from app.models.models import Teacher, User, UserRole
from app.schemas.schemas import TeacherCreate, TeacherUpdate, TeacherOut
from app.core.security import get_password_hash
from app.api.deps import get_current_user, require_admin, require_admin_or_teacher
from app.services.storage import upload_file

router = APIRouter()


@router.get("", response_model=list[TeacherOut])
async def list_teachers(
    teacher_type: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    query = select(Teacher).where(Teacher.deleted_at.is_(None))
    if teacher_type:
        query = query.where(Teacher.teacher_type == teacher_type)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{teacher_id}", response_model=TeacherOut)
async def get_teacher(
    teacher_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(
        select(Teacher).where(and_(Teacher.id == teacher_id, Teacher.deleted_at.is_(None)))
    )
    teacher = result.scalar_one_or_none()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    return teacher


@router.post("", response_model=TeacherOut, status_code=201)
async def create_teacher(
    payload: TeacherCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    # Check email uniqueness
    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")

    user = User(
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
        teacher_type=payload.teacher_type,
        base_salary=payload.base_salary,
        hourly_rate=payload.hourly_rate,
        notes=payload.notes,
    )
    db.add(teacher)
    await db.flush()
    await db.refresh(teacher)
    return teacher


@router.put("/{teacher_id}", response_model=TeacherOut)
async def update_teacher(
    teacher_id: UUID,
    payload: TeacherUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Teacher).where(and_(Teacher.id == teacher_id, Teacher.deleted_at.is_(None)))
    )
    teacher = result.scalar_one_or_none()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(teacher, field, value)
    await db.flush()
    await db.refresh(teacher)
    return teacher


@router.delete("/{teacher_id}", status_code=204)
async def delete_teacher(
    teacher_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Teacher).where(and_(Teacher.id == teacher_id, Teacher.deleted_at.is_(None)))
    )
    teacher = result.scalar_one_or_none()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    teacher.deleted_at = datetime.now(timezone.utc)
    await db.flush()


@router.post("/{teacher_id}/avatar", response_model=TeacherOut)
async def upload_teacher_avatar(
    teacher_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(
        select(Teacher).where(and_(Teacher.id == teacher_id, Teacher.deleted_at.is_(None)))
    )
    teacher = result.scalar_one_or_none()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")

    url = await upload_file(file, folder="avatars/teachers")
    teacher.avatar_url = url
    await db.flush()
    await db.refresh(teacher)
    return teacher
