from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone
from sqlalchemy import delete   # yuqoriga qo'shing
from app.db.session import get_db
from app.models.models import Course, Group, GroupEnrollment, Student, Teacher, Room, User
from app.schemas.schemas import (
    CourseCreate, CourseUpdate, CourseOut,
    GroupCreate, GroupUpdate, GroupOut,
    StudentOut, EnrollStudentRequest,
)
from app.api.deps import require_admin, require_admin_or_teacher

courses_router = APIRouter()
groups_router = APIRouter()


# ─── Courses ──────────────────────────────────────────────────────────────────

@courses_router.get("", response_model=list[CourseOut])
async def list_courses(
    db: AsyncSession = Depends(get_db), 
    _: User = Depends(require_admin_or_teacher)
):
    result = await db.execute(
        select(Course).where(Course.deleted_at.is_(None))   # faqat o'chirilmaganlarni ko'rsatish
    )
    return result.scalars().all()
@courses_router.get("/{course_id}", response_model=CourseOut)
async def get_course(
    course_id: UUID, 
    db: AsyncSession = Depends(get_db), 
    _: User = Depends(require_admin_or_teacher)
):
    result = await db.execute(
        select(Course).where(and_(Course.id == course_id, Course.deleted_at.is_(None)))
    )
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return course

@courses_router.post("", response_model=CourseOut, status_code=201)
async def create_course(payload: CourseCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    course = Course(**payload.model_dump())
    db.add(course)
    await db.flush()
    await db.refresh(course)
    return course


@courses_router.put("/{course_id}", response_model=CourseOut)
async def update_course(course_id: UUID, payload: CourseUpdate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(Course).where(Course.id == course_id))
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(course, k, v)
    await db.flush()
    await db.refresh(course)
    return course


@courses_router.delete("/{course_id}", status_code=204)
async def delete_course(
    course_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    # Kurs mavjudligini tekshirish
    result = await db.execute(
        select(Course).where(and_(Course.id == course_id, Course.deleted_at.is_(None)))
    )
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    # Bog'liq guruhlar va enrollments ni tozalash
    groups_result = await db.execute(
        select(Group).where(Group.course_id == course_id)
    )
    groups = groups_result.scalars().all()

    for group in groups:
        # Guruhdagi talabalar ro'yxatini o'chirish
        await db.execute(
            delete(GroupEnrollment).where(GroupEnrollment.group_id == group.id)
        )
        # Guruhni soft delete
        group.deleted_at = datetime.now(timezone.utc)

    # Kursni soft delete qilish (hard delete o'rniga)
    course.deleted_at = datetime.now(timezone.utc)

    await db.commit()
    return

# ─── Groups ───────────────────────────────────────────────────────────────────

@groups_router.get("", response_model=list[GroupOut])
async def list_groups(
    teacher_id: Optional[UUID] = Query(None),
    course_id: Optional[UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    query = select(Group).where(Group.deleted_at.is_(None))
    if teacher_id:
        query = query.where(Group.teacher_id == teacher_id)
    if course_id:
        query = query.where(Group.course_id == course_id)
    result = await db.execute(query)
    return result.scalars().all()


@groups_router.get("/{group_id}", response_model=GroupOut)
async def get_group(group_id: UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin_or_teacher)):
    result = await db.execute(select(Group).where(and_(Group.id == group_id, Group.deleted_at.is_(None))))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    return group


@groups_router.post("", response_model=GroupOut, status_code=201)
async def create_group(payload: GroupCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    teacher = await db.execute(select(Teacher).where(Teacher.id == payload.teacher_id))
    if not teacher.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Teacher not found")

    group = Group(**payload.model_dump())
    db.add(group)
    await db.flush()
    await db.refresh(group)
    return group


@groups_router.put("/{group_id}", response_model=GroupOut)
async def update_group(group_id: UUID, payload: GroupUpdate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(Group).where(and_(Group.id == group_id, Group.deleted_at.is_(None))))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(group, k, v)
    await db.flush()
    await db.refresh(group)
    return group


@groups_router.delete("/{group_id}", status_code=204)
async def delete_group(group_id: UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(Group).where(and_(Group.id == group_id, Group.deleted_at.is_(None))))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    group.deleted_at = datetime.now(timezone.utc)
    await db.flush()


@groups_router.get("/{group_id}/students", response_model=list[StudentOut])
async def get_group_students(group_id: UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin_or_teacher)):
    result = await db.execute(
        select(Student).join(GroupEnrollment, GroupEnrollment.student_id == Student.id)
        .where(and_(GroupEnrollment.group_id == group_id, Student.deleted_at.is_(None)))
    )
    return result.scalars().all()


@groups_router.post("/{group_id}/enroll", status_code=201)
async def enroll_student(group_id: UUID, payload: EnrollStudentRequest, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    group_result = await db.execute(select(Group).where(and_(Group.id == group_id, Group.deleted_at.is_(None))))
    if not group_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Group not found")

    student_result = await db.execute(select(Student).where(and_(Student.id == payload.student_id, Student.deleted_at.is_(None))))
    if not student_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Student not found")

    existing = await db.execute(
        select(GroupEnrollment).where(and_(GroupEnrollment.group_id == group_id, GroupEnrollment.student_id == payload.student_id))
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Student already enrolled in this group")

    enrollment = GroupEnrollment(group_id=group_id, student_id=payload.student_id)
    db.add(enrollment)
    await db.flush()
    return {"message": "Student enrolled successfully"}


@groups_router.delete("/{group_id}/enroll/{student_id}", status_code=204)
async def unenroll_student(group_id: UUID, student_id: UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(
        select(GroupEnrollment).where(and_(GroupEnrollment.group_id == group_id, GroupEnrollment.student_id == student_id))
    )
    enrollment = result.scalar_one_or_none()
    if not enrollment:
        raise HTTPException(status_code=404, detail="Enrollment not found")
    await db.delete(enrollment)
    await db.flush()