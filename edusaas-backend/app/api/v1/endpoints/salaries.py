from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone
from sqlalchemy.orm import selectinload

from app.db.session import get_db
from app.models.models import Salary, Teacher, ScheduleSession, User, SalaryStatus, Group, GroupEnrollment
from app.schemas.schemas import SalaryCreate, SalaryUpdate, SalaryOut, SalaryCalculateRequest
from app.api.deps import require_admin, require_admin_or_teacher

router = APIRouter()


@router.get("", response_model=list[SalaryOut])
async def list_salaries(
    teacher_id: Optional[UUID] = Query(None),
    month: Optional[int] = Query(None),
    year: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    query = select(Salary)
    if teacher_id:
        query = query.where(Salary.teacher_id == teacher_id)
    if month:
        query = query.where(Salary.month == month)
    if year:
        query = query.where(Salary.year == year)
    result = await db.execute(query.order_by(Salary.year.desc(), Salary.month.desc()))
    return result.scalars().all()


@router.post("/calculate", response_model=SalaryOut)
async def calculate_salary(
    payload: SalaryCalculateRequest,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """O'qituvchining oylik maoshini 60/40 tizimi bo'yicha hisoblash"""
    
    # 1. O'qituvchini va uning guruhlarini + kurslarni birga yuklaymiz
    teacher_result = await db.execute(
        select(Teacher)
        .where(and_(Teacher.id == payload.teacher_id, Teacher.deleted_at.is_(None)))
        .options(selectinload(Teacher.groups).selectinload(Group.course))  # Muhim qism!
    )
    teacher = teacher_result.scalar_one_or_none()

    if not teacher:
        raise HTTPException(status_code=404, detail="O'qituvchi topilmadi")

    total_students = 0
    total_revenue = 0.0

    # 2. Har bir guruh bo'yicha hisoblash
    for group in teacher.groups:
        if not group.is_active:  # agar is_active maydoni bo'lsa
            continue

        # Guruhdagi talabalar soni
        students_result = await db.execute(
            select(func.count(GroupEnrollment.id)).where(
                GroupEnrollment.group_id == group.id
            )
        )
        student_count = students_result.scalar() or 0

        # Kurs narxi
        course_price = float(group.course.price_per_month if group.course else 0)

        total_students += student_count
        total_revenue += student_count * course_price

    # 3. 60/40 hisoblash
    teacher_share = round(total_revenue * 0.4, 2)

    # 4. Mavjud DRAFT maoshni yangilash yoki yangisini yaratish
    existing_result = await db.execute(
        select(Salary).where(
            and_(
                Salary.teacher_id == payload.teacher_id,
                Salary.month == payload.month,
                Salary.year == payload.year,
                Salary.status == SalaryStatus.DRAFT,
            )
        )
    )
    existing = existing_result.scalar_one_or_none()

    if existing:
        existing.base_salary_snapshot = float(teacher.base_salary or 0)
        existing.total_amount = teacher_share
        existing.bonus = 0
        existing.deductions = 0
        existing.notes = f"{total_students} ta talaba • {len(teacher.groups)} ta guruh"
        await db.commit()
        await db.refresh(existing)
        return existing

    # Yangi maosh yaratish
    salary = Salary(
        teacher_id=payload.teacher_id,
        month=payload.month,
        year=payload.year,
        hours_worked=0,
        hourly_rate_snapshot=0,
        base_salary_snapshot=float(teacher.base_salary or 0),
        bonus=0,
        deductions=0,
        total_amount=teacher_share,
        status=SalaryStatus.DRAFT,
        notes=f"{total_students} ta talaba • {len(teacher.groups)} ta guruh",
    )
    db.add(salary)
    await db.commit()
    await db.refresh(salary)
    return salary

@router.post("", response_model=SalaryOut, status_code=201)
async def confirm_salary(
    payload: SalaryCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    teacher_result = await db.execute(
        select(Teacher).where(and_(Teacher.id == payload.teacher_id, Teacher.deleted_at.is_(None)))
    )
    teacher = teacher_result.scalar_one_or_none()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")

    hourly_rate_snapshot = float(teacher.hourly_rate or 0)
    base_salary_snapshot = float(teacher.base_salary or 0)
    total = base_salary_snapshot + (payload.hours_worked * hourly_rate_snapshot) + payload.bonus - payload.deductions

    salary = Salary(
        teacher_id=payload.teacher_id,
        month=payload.month,
        year=payload.year,
        hours_worked=payload.hours_worked,
        hourly_rate_snapshot=hourly_rate_snapshot,
        base_salary_snapshot=base_salary_snapshot,
        bonus=payload.bonus,
        deductions=payload.deductions,
        total_amount=total,
        status=SalaryStatus.CONFIRMED,
        notes=payload.notes,
        paid_at=datetime.now(timezone.utc),
    )
    db.add(salary)
    await db.flush()
    await db.refresh(salary)
    return salary


@router.put("/{salary_id}", response_model=SalaryOut)
async def update_salary(
    salary_id: UUID,
    payload: SalaryUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(Salary).where(Salary.id == salary_id))
    salary = result.scalar_one_or_none()
    if not salary:
        raise HTTPException(status_code=404, detail="Salary record not found")

    update_data = payload.model_dump(exclude_none=True)
    for k, v in update_data.items():
        setattr(salary, k, v)

    if any(k in update_data for k in ("hours_worked", "bonus", "deductions")):
        salary.total_amount = (
            salary.base_salary_snapshot
            + salary.hours_worked * salary.hourly_rate_snapshot
            + salary.bonus
            - salary.deductions
        )

    if payload.status == SalaryStatus.CONFIRMED and not salary.paid_at:
        salary.paid_at = datetime.now(timezone.utc)

    await db.flush()
    await db.refresh(salary)
    return salary


# ── DELETE — yangi qo'shildi ──────────────────────────────────────────────────
@router.delete("/{salary_id}", status_code=204)
async def delete_salary(
    salary_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Maosh yozuvini o'chirish."""
    result = await db.execute(select(Salary).where(Salary.id == salary_id))
    salary = result.scalar_one_or_none()
    if not salary:
        raise HTTPException(status_code=404, detail="Salary record not found")
    await db.delete(salary)
    await db.flush()