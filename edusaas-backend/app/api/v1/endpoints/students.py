from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func, or_
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone

from app.db.session import get_db
from app.models.models import Student, User, UserRole, Payment, PaymentStatus, GroupEnrollment, Course, Group
from app.schemas.schemas import StudentCreate, StudentUpdate, StudentOut, StudentDetail
from app.core.security import get_password_hash
from app.api.deps import get_current_user, require_admin, require_admin_or_teacher
from app.services.storage import upload_file

router = APIRouter()


async def calculate_debt(student_id: UUID, db: AsyncSession) -> float:
    pay_result = await db.execute(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            and_(Payment.student_id == student_id, Payment.status == PaymentStatus.SUCCESS, Payment.deleted_at.is_(None))
        )
    )
    total_paid = float(pay_result.scalar() or 0)

    enroll_result = await db.execute(
        select(GroupEnrollment, Course).join(Group, GroupEnrollment.group_id == Group.id)
        .join(Course, Group.course_id == Course.id)
        .where(GroupEnrollment.student_id == student_id)
    )
    rows = enroll_result.all()
    total_expected = 0.0
    now = datetime.now(timezone.utc)
    for enrollment, course in rows:
        months = max(1, ((now.year - enrollment.enrolled_at.year) * 12
                         + now.month - enrollment.enrolled_at.month + 1))
        total_expected += months * float(course.price_per_month)

    return max(0.0, total_expected - total_paid)


@router.get("", response_model=list[StudentOut])
async def list_students(
    response: Response,
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    group_id: Optional[UUID] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    # Base query
    base_query = select(Student).where(Student.deleted_at.is_(None))
    if search:
        base_query = base_query.where(or_(
            Student.name.ilike(f"%{search}%"),
            Student.phone.ilike(f"%{search}%"),
        ))
    if status == "active":
        base_query = base_query.where(Student.is_active == True)
    elif status == "inactive":
        base_query = base_query.where(Student.is_active == False)
    if group_id:
        base_query = base_query.join(GroupEnrollment, GroupEnrollment.student_id == Student.id).where(
            GroupEnrollment.group_id == group_id
        )

    # Total count
    count_query = select(func.count()).select_from(base_query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # X-Total-Count headerga qo'shamiz
    response.headers["X-Total-Count"] = str(total)
    response.headers["Access-Control-Expose-Headers"] = "X-Total-Count"

    # Paginated data
    result = await db.execute(
        base_query.order_by(Student.created_at.desc()).offset(skip).limit(limit)
    )
    return result.scalars().all()


@router.get("/{student_id}", response_model=StudentDetail)
async def get_student(
    student_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(
        select(Student).where(and_(Student.id == student_id, Student.deleted_at.is_(None)))
    )
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    debt = await calculate_debt(student_id, db)
    out = StudentDetail.model_validate(student)
    out.debt = debt
    return out


@router.post("", response_model=StudentOut, status_code=201)
async def create_student(
    payload: StudentCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    user_id = None
    if payload.email and payload.password:
        existing = await db.execute(select(User).where(User.email == payload.email))
        if existing.scalar_one_or_none():
            raise HTTPException(status_code=409, detail="Email already registered")
        user = User(
            email=payload.email,
            password_hash=get_password_hash(payload.password),
            role=UserRole.STUDENT,
        )
        db.add(user)
        await db.flush()
        user_id = user.id

    student = Student(
        user_id=user_id,
        name=payload.name,
        phone=payload.phone,
        date_of_birth=payload.date_of_birth,
        notes=payload.notes,
    )
    db.add(student)
    await db.flush()
    await db.refresh(student)
    return student


@router.put("/{student_id}", response_model=StudentOut)
async def update_student(
    student_id: UUID,
    payload: StudentUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Student).where(and_(Student.id == student_id, Student.deleted_at.is_(None)))
    )
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(student, field, value)
    await db.flush()
    await db.refresh(student)
    return student


@router.delete("/{student_id}", status_code=204)
async def delete_student(
    student_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Student).where(and_(Student.id == student_id, Student.deleted_at.is_(None)))
    )
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.deleted_at = datetime.now(timezone.utc)
    await db.flush()


@router.post("/{student_id}/avatar", response_model=StudentOut)
async def upload_student_avatar(
    student_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(
        select(Student).where(and_(Student.id == student_id, Student.deleted_at.is_(None)))
    )
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    url = await upload_file(file, folder="avatars/students")
    student.avatar_url = url
    await db.flush()
    await db.refresh(student)
    return student