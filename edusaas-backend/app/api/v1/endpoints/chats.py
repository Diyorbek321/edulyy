from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_,delete
from uuid import UUID
from typing import Optional
import json
from datetime import datetime, timezone

from app.db.session import get_db, AsyncSessionLocal
from app.models.models import Chat, ChatMember, Message, User
from app.schemas.schemas import (
    ChatCreate, ChatUpdate, ChatOut,
    AddMemberRequest, MessageCreate, MessageOut,
)
from app.api.deps import get_current_user, require_admin_or_teacher
from app.core.security import decode_token   # <--- Eng muhim qator!
router = APIRouter()


# ─── WebSocket Connection Manager ────────────────────────────────────────────

class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, chat_id: str):
        await websocket.accept()
        if chat_id not in self.active_connections:
            self.active_connections[chat_id] = []
        self.active_connections[chat_id].append(websocket)
        print(f"[WS] New connection to chat {chat_id}. Total: {len(self.active_connections[chat_id])}")

    def disconnect(self, websocket: WebSocket, chat_id: str):
        if chat_id in self.active_connections:
            if websocket in self.active_connections[chat_id]:
                self.active_connections[chat_id].remove(websocket)
            if not self.active_connections[chat_id]:
                del self.active_connections[chat_id]
            print(f"[WS] Disconnected from chat {chat_id}")

    async def broadcast(self, chat_id: str, message: dict):
        if chat_id not in self.active_connections:
            print(f"[WS] No active connections for chat {chat_id}")
            return

        dead_connections = []
        for websocket in self.active_connections[chat_id]:
            try:
                await websocket.send_text(json.dumps(message))
            except Exception as e:
                print(f"[WS] Failed to send to one client: {e}")
                dead_connections.append(websocket)

        # O'lik connectionlarni tozalash
        for dead in dead_connections:
            self.disconnect(dead, chat_id)

manager = ConnectionManager()


# ─── WebSocket Endpoint ───────────────────────────────────────────────────────
@router.websocket("/ws/{chat_id}")
async def websocket_chat(websocket: WebSocket, chat_id: str):
    token = websocket.query_params.get("token")
    if not token:
        print("[WS] Token missing")
        await websocket.close(code=4001, reason="Token missing")
        return

    # Token decode
    try:
        payload = decode_token(token)
        sender_id = UUID(payload.get("sub"))
        print(f"[WS] Token decoded successfully → User: {sender_id}")
    except Exception as e:
        print(f"[WS] Token decode FAILED: {e}")
        await websocket.close(code=4003, reason="Invalid token")
        return

    # A'zolikni tekshirish
    try:
        async with AsyncSessionLocal() as db:
            result = await db.execute(
                select(ChatMember).where(
                    and_(
                        ChatMember.chat_id == UUID(chat_id),
                        ChatMember.user_id == sender_id
                    )
                )
            )
            if not result.scalar_one_or_none():
                print(f"[WS] User {sender_id} is NOT member of chat {chat_id}")
                await websocket.close(code=4004, reason="Not a member")
                return
    except Exception as e:
        print(f"[WS] Membership check error: {e}")
        await websocket.close(code=1011, reason="Database error")
        return

    # Ulash
    await manager.connect(websocket, chat_id)
    print(f"[WS] ✅ SUCCESS: User {sender_id} connected to chat {chat_id}")

    try:
        while True:
            data = await websocket.receive_text()
            msg_data = json.loads(data)
            text = msg_data.get("text", "").strip()
            if not text:
                continue

            # DB ga yozish
            async with AsyncSessionLocal() as db:
                message = Message(
                    chat_id=UUID(chat_id),
                    sender_id=sender_id,
                    text=text,
                )
                db.add(message)
                await db.commit()
                await db.refresh(message)

                payload = {
                    "id": str(message.id),
                    "chat_id": str(message.chat_id),
                    "sender_id": str(message.sender_id),
                    "text": message.text,
                    "created_at": message.created_at.isoformat(),
                    "is_edited": False,
                }

            await manager.broadcast(chat_id, payload)
            print(f"[WS] Message broadcasted to chat {chat_id} | Text: {text[:50]}...")

    except WebSocketDisconnect:
        print(f"[WS] User {sender_id} disconnected")
        manager.disconnect(websocket, chat_id)
    except Exception as e:
        print(f"[WS] Error in websocket: {e}")
        manager.disconnect(websocket, chat_id)
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=4001, reason="Token missing")
        return

    # Tokenni decode qilish
    try:
        payload = decode_token(token)
        sender_id = UUID(payload.get("sub"))
        print(f"[WS] Token decoded successfully for user: {sender_id}")
    except Exception as e:
        print(f"[WS] Token decode error: {e}")
        await websocket.close(code=4003, reason="Invalid token")
        return

    # Membership tekshirish
    try:
        async with AsyncSessionLocal() as db:
            member_result = await db.execute(
                select(ChatMember).where(
                    and_(ChatMember.chat_id == UUID(chat_id), ChatMember.user_id == sender_id)
                )
            )
            if not member_result.scalar_one_or_none():
                print(f"[WS] User {sender_id} is not a member of chat {chat_id}")
                await websocket.close(code=4004, reason="Not a member of this chat")
                return
    except Exception as e:
        print(f"[WS] Membership check error: {e}")
        await websocket.close(code=1011, reason="Internal server error")
        return

    await manager.connect(websocket, chat_id)

    try:
        while True:
            data = await websocket.receive_text()
            try:
                msg_data = json.loads(data)
                text = msg_data.get("text", "").strip()
                if not text or len(text) > 2000:
                    continue
            except json.JSONDecodeError:
                continue

            # Xabarni DB ga saqlash
            async with AsyncSessionLocal() as db:
                message = Message(
                    chat_id=UUID(chat_id),
                    sender_id=sender_id,
                    text=text,
                )
                db.add(message)
                await db.commit()
                await db.refresh(message)

                broadcast_payload = {
                    "id": str(message.id),
                    "chat_id": str(message.chat_id),
                    "sender_id": str(message.sender_id),
                    "text": message.text,
                    "created_at": message.created_at.isoformat(),
                    "is_edited": False,
                }

            # Broadcast qilish
            await manager.broadcast(chat_id, broadcast_payload)
            print(f"[WS] Message broadcasted to chat {chat_id}")

    except WebSocketDisconnect:
        print(f"[WS] User {sender_id} disconnected from chat {chat_id}")
        manager.disconnect(websocket, chat_id)
    except Exception as e:
        print(f"[WS] Unexpected error in chat {chat_id}: {e}")
        manager.disconnect(websocket, chat_id)

# ─── REST Chat Endpoints ──────────────────────────────────────────────────────

@router.get("", response_model=list[ChatOut])
async def list_chats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Chat)
        .join(ChatMember, ChatMember.chat_id == Chat.id)
        .where(ChatMember.user_id == current_user.id)
    )
    return result.scalars().all()


@router.post("", response_model=ChatOut, status_code=201)
async def create_chat(
    payload: ChatCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chat = Chat(name=payload.name, created_by=current_user.id)
    db.add(chat)
    await db.flush()

    # Add creator as member
    member_ids = set(payload.member_ids or [])
    member_ids.add(current_user.id)
    for uid in member_ids:
        db.add(ChatMember(chat_id=chat.id, user_id=uid))

    await db.flush()
    await db.refresh(chat)
    return chat


@router.get("/{chat_id}", response_model=ChatOut)
async def get_chat(
    chat_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Chat).where(Chat.id == chat_id))
    chat = result.scalar_one_or_none()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")

    # Check membership
    mem = await db.execute(
        select(ChatMember).where(and_(ChatMember.chat_id == chat_id, ChatMember.user_id == current_user.id))
    )
    if not mem.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not a member of this chat")
    return chat


@router.put("/{chat_id}", response_model=ChatOut)
async def update_chat(
    chat_id: UUID,
    payload: ChatUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Chat).where(Chat.id == chat_id))
    chat = result.scalar_one_or_none()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    chat.name = payload.name
    await db.flush()
    await db.refresh(chat)
    return chat


@router.post("/{chat_id}/members", status_code=201)
async def add_member(
    chat_id: UUID,
    payload: AddMemberRequest,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    chat = await db.execute(select(Chat).where(Chat.id == chat_id))
    if not chat.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Chat not found")

    existing = await db.execute(
        select(ChatMember).where(and_(ChatMember.chat_id == chat_id, ChatMember.user_id == payload.user_id))
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="User already a member")

    db.add(ChatMember(chat_id=chat_id, user_id=payload.user_id))
    await db.flush()
    return {"message": "Member added"}


@router.delete("/{chat_id}/members/{user_id}", status_code=204)
async def remove_member(
    chat_id: UUID,
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ChatMember).where(and_(ChatMember.chat_id == chat_id, ChatMember.user_id == user_id))
    )
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found")
    await db.delete(member)
    await db.flush()


@router.get("/{chat_id}/messages", response_model=list[MessageOut])
async def get_messages(
    chat_id: UUID,
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Check membership
    mem = await db.execute(
        select(ChatMember).where(and_(ChatMember.chat_id == chat_id, ChatMember.user_id == current_user.id))
    )
    if not mem.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not a member of this chat")

    offset = (page - 1) * size
    result = await db.execute(
        select(Message)
        .where(Message.chat_id == chat_id)
        .order_by(Message.created_at.desc())
        .offset(offset)
        .limit(size)
    )
    return result.scalars().all()


@router.post("/{chat_id}/messages", response_model=MessageOut, status_code=201)
async def send_message(
    chat_id: UUID,
    payload: MessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Check membership
    mem = await db.execute(
        select(ChatMember).where(and_(ChatMember.chat_id == chat_id, ChatMember.user_id == current_user.id))
    )
    if not mem.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Not a member of this chat")

    message = Message(chat_id=chat_id, sender_id=current_user.id, text=payload.text)
    db.add(message)
    await db.flush()
    await db.refresh(message)

    # Broadcast via WebSocket
    await manager.broadcast(str(chat_id), {
        "id": str(message.id),
        "chat_id": str(message.chat_id),
        "sender_id": str(message.sender_id),
        "text": message.text,
        "created_at": message.created_at.isoformat(),
    })

    return message
