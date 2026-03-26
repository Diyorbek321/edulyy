from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func
from uuid import UUID
from typing import Optional
from datetime import datetime, timezone

from app.db.session import get_db
from app.models.models import Payment, Student, User, PaymentStatus
from app.schemas.schemas import PaymentCreate, PaymentUpdate, PaymentOut
from app.api.deps import require_admin, require_admin_or_teacher

router = APIRouter()


@router.get("", response_model=list[PaymentOut])
async def list_payments(
    response: Response,
    student_id: Optional[UUID] = Query(None),
    status: Optional[str] = Query(None),
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    base_query = select(Payment).where(Payment.deleted_at.is_(None))
    if student_id:
        base_query = base_query.where(Payment.student_id == student_id)
    if status:
        base_query = base_query.where(Payment.status == status)
    if date_from:
        base_query = base_query.where(Payment.payment_date >= date_from)
    if date_to:
        base_query = base_query.where(Payment.payment_date <= date_to)

    # Total count
    count_query = select(func.count()).select_from(base_query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    response.headers["X-Total-Count"] = str(total)
    response.headers["Access-Control-Expose-Headers"] = "X-Total-Count"

    result = await db.execute(
        base_query.order_by(Payment.payment_date.desc()).offset(skip).limit(limit)
    )
    return result.scalars().all()


@router.post("", response_model=PaymentOut, status_code=201)
async def create_payment(
    payload: PaymentCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    student_result = await db.execute(
        select(Student).where(and_(Student.id == payload.student_id, Student.deleted_at.is_(None)))
    )
    if not student_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Student not found")

    payment = Payment(
        student_id=payload.student_id,
        group_id=payload.group_id,
        amount=payload.amount,
        description=payload.description,
        payment_date=payload.payment_date or datetime.now(timezone.utc),
        status=PaymentStatus.PENDING,
    )
    db.add(payment)
    await db.flush()
    await db.refresh(payment)
    return payment


@router.put("/{payment_id}", response_model=PaymentOut)
async def update_payment(
    payment_id: UUID,
    payload: PaymentUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Payment).where(and_(Payment.id == payment_id, Payment.deleted_at.is_(None)))
    )
    payment = result.scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(payment, k, v)

    if payload.status == PaymentStatus.SUCCESS:
        student_result = await db.execute(select(Student).where(Student.id == payment.student_id))
        student = student_result.scalar_one_or_none()
        if student:
            student.balance = float(student.balance or 0) + float(payment.amount)

    await db.flush()
    await db.refresh(payment)
    return payment


@router.delete("/{payment_id}", status_code=204)
async def void_payment(
    payment_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(
        select(Payment).where(and_(Payment.id == payment_id, Payment.deleted_at.is_(None)))
    )
    payment = result.scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    payment.deleted_at = datetime.now(timezone.utc)
    payment.status = PaymentStatus.VOIDED
    await db.flush()