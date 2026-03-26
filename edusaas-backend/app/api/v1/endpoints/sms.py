from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from uuid import UUID

from app.db.session import get_db
from app.models.models import SmsTemplate, SmsLog, User
from app.schemas.schemas import (
    SmsSendRequest, SmsTemplateCreate, SmsTemplateUpdate,
    SmsTemplateOut, SmsLogOut,
)
from app.api.deps import require_admin, require_admin_or_teacher, get_current_user
from app.services.sms import send_bulk_sms

router = APIRouter()


@router.get("/history", response_model=list[SmsLogOut])
async def sms_history(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(SmsLog).order_by(SmsLog.sent_at.desc()))
    return result.scalars().all()


@router.post("/send", status_code=201)
async def send_sms_endpoint(
    payload: SmsSendRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    body = payload.body

    # If template_id provided, load template body
    if payload.template_id:
        tmpl_result = await db.execute(select(SmsTemplate).where(SmsTemplate.id == payload.template_id))
        tmpl = tmpl_result.scalar_one_or_none()
        if not tmpl:
            raise HTTPException(status_code=404, detail="Template not found")
        body = tmpl.body

    results = await send_bulk_sms(payload.recipients, body)

    # Log all sends
    for r in results:
        log = SmsLog(
            recipient=r["phone"],
            body=body,
            status=r.get("status", "unknown"),
            external_id=r.get("sid"),
            error_message=r.get("error"),
            sent_by=current_user.id,
        )
        db.add(log)
    await db.flush()

    return {"sent": len([r for r in results if r.get("status") != "failed"]), "results": results}


@router.get("/templates", response_model=list[SmsTemplateOut])
async def list_templates(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_teacher),
):
    result = await db.execute(select(SmsTemplate))
    return result.scalars().all()


@router.post("/templates", response_model=SmsTemplateOut, status_code=201)
async def create_template(
    payload: SmsTemplateCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    tmpl = SmsTemplate(**payload.model_dump())
    db.add(tmpl)
    await db.flush()
    await db.refresh(tmpl)
    return tmpl


@router.put("/templates/{template_id}", response_model=SmsTemplateOut)
async def update_template(
    template_id: UUID,
    payload: SmsTemplateUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(SmsTemplate).where(SmsTemplate.id == template_id))
    tmpl = result.scalar_one_or_none()
    if not tmpl:
        raise HTTPException(status_code=404, detail="Template not found")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(tmpl, k, v)
    await db.flush()
    await db.refresh(tmpl)
    return tmpl


@router.delete("/templates/{template_id}", status_code=204)
async def delete_template(
    template_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    result = await db.execute(select(SmsTemplate).where(SmsTemplate.id == template_id))
    tmpl = result.scalar_one_or_none()
    if not tmpl:
        raise HTTPException(status_code=404, detail="Template not found")
    await db.delete(tmpl)
    await db.flush()
