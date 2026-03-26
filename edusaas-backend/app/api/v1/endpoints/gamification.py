from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from uuid import UUID
from typing import Optional
from datetime import datetime

from app.db.session import get_db
from app.models.models import Reward, RewardPurchase, CoinTransaction, Student, User
from app.schemas.schemas import (
    RewardCreate, RewardUpdate, RewardOut,
    CoinTransactionCreate, CoinTransactionOut,
    RewardRedeemRequest, RewardPurchaseOut,
)
from app.api.deps import require_admin, require_admin_or_teacher, get_current_user
from app.services.storage import upload_file

rewards_router = APIRouter()
gamification_router = APIRouter()


# ─── Rewards CRUD ─────────────────────────────────────────────────────────────

@rewards_router.get("", response_model=list[RewardOut])
async def list_rewards(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(select(Reward).where(Reward.is_active == True))
    return result.scalars().all()


@rewards_router.get("/{reward_id}", response_model=RewardOut)
async def get_reward(
    reward_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(select(Reward).where(Reward.id == reward_id))
    reward = result.scalar_one_or_none()
    if not reward:
        raise HTTPException(status_code=404, detail="Reward not found")
    return reward


@rewards_router.post("", response_model=RewardOut, status_code=201)
async def create_reward(
    payload: RewardCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    reward = Reward(**payload.model_dump())
    db.add(reward)
    await db.flush()
    await db.refresh(reward)
    return reward


@rewards_router.put("/{reward_id}", response_model=RewardOut)
async def update_reward(
    reward_id: UUID,
    payload: RewardUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(Reward).where(Reward.id == reward_id))
    reward = result.scalar_one_or_none()
    if not reward:
        raise HTTPException(status_code=404, detail="Reward not found")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(reward, k, v)
    await db.flush()
    await db.refresh(reward)
    return reward


@rewards_router.delete("/{reward_id}", status_code=204)
async def delete_reward(
    reward_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(Reward).where(Reward.id == reward_id))
    reward = result.scalar_one_or_none()
    if not reward:
        raise HTTPException(status_code=404, detail="Reward not found")
    await db.delete(reward)
    await db.flush()


@rewards_router.post("/{reward_id}/image", response_model=RewardOut)
async def upload_reward_image(
    reward_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(Reward).where(Reward.id == reward_id))
    reward = result.scalar_one_or_none()
    if not reward:
        raise HTTPException(status_code=404, detail="Reward not found")
    url = await upload_file(file, folder="rewards")
    reward.image_url = url
    await db.flush()
    await db.refresh(reward)
    return reward


# ─── Coins ────────────────────────────────────────────────────────────────────

@gamification_router.post("/coins", response_model=CoinTransactionOut, status_code=201)
async def add_deduct_coins(
    payload: CoinTransactionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_teacher),
):
    student_result = await db.execute(
        select(Student).where(and_(Student.id == payload.student_id, Student.deleted_at.is_(None)))
    )
    student = student_result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Prevent coins going negative
    if payload.amount < 0 and (student.coins + payload.amount) < 0:
        raise HTTPException(status_code=400, detail="Student does not have enough coins")

    student.coins += payload.amount

    tx = CoinTransaction(
        student_id=payload.student_id,
        amount=payload.amount,
        reason=payload.reason,
        created_by=current_user.id,
    )
    db.add(tx)
    await db.flush()
    await db.refresh(tx)
    return tx


@gamification_router.get("/coins/{student_id}", response_model=list[CoinTransactionOut])
async def get_coin_history(
    student_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(
        select(CoinTransaction)
        .where(CoinTransaction.student_id == student_id)
        .order_by(CoinTransaction.created_at.desc())
    )
    return result.scalars().all()


# ─── Purchases ────────────────────────────────────────────────────────────────

@gamification_router.get("/purchases", response_model=list[RewardPurchaseOut])
async def list_purchases(
    student_id: Optional[UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    query = select(RewardPurchase)
    if student_id:
        query = query.where(RewardPurchase.student_id == student_id)
    result = await db.execute(query.order_by(RewardPurchase.redeemed_at.desc()))
    return result.scalars().all()


@gamification_router.post("/purchases", response_model=RewardPurchaseOut, status_code=201)
async def redeem_reward(
    payload: RewardRedeemRequest,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    # Load student
    student_result = await db.execute(
        select(Student).where(and_(Student.id == payload.student_id, Student.deleted_at.is_(None)))
    )
    student = student_result.scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Load reward
    reward_result = await db.execute(
        select(Reward).where(and_(Reward.id == payload.reward_id, Reward.is_active == True))
    )
    reward = reward_result.scalar_one_or_none()
    if not reward:
        raise HTTPException(status_code=404, detail="Reward not found or inactive")

    # Check stock
    if reward.stock <= 0:
        raise HTTPException(status_code=400, detail="Reward is out of stock")

    # Check coins
    if student.coins < reward.cost_coins:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient coins. Student has {student.coins}, reward costs {reward.cost_coins}",
        )

    # Deduct coins and reduce stock
    student.coins -= reward.cost_coins
    reward.stock -= 1

    purchase = RewardPurchase(
        student_id=payload.student_id,
        reward_id=payload.reward_id,
        coins_spent=reward.cost_coins,
    )
    db.add(purchase)
    await db.flush()
    await db.refresh(purchase)
    return purchase
