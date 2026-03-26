"""
Seed script — faqat admin user yaratadi.
Run: python seed.py
"""
import asyncio
import sys
import os

sys.path.insert(0, os.path.dirname(__file__))

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from app.core.config import settings
from app.core.security import get_password_hash
from app.models.models import User, UserRole


async def seed():
    engine = create_async_engine(settings.DATABASE_URL, echo=False)
    AsyncSession_ = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with AsyncSession_() as db:
        from sqlalchemy import select

        # Admin allaqachon bormi tekshirish
        existing = await db.execute(select(User).where(User.email == "admin@edusaas.com"))
        if existing.scalar_one_or_none():
            print("✅ Admin allaqachon mavjud.")
            return

        # Admin yaratish
        admin_user = User(
            email="admin@edusaas.com",
            password_hash=get_password_hash("Admin1234!"),
            role=UserRole.ADMIN,
            is_active=True,
        )
        db.add(admin_user)
        await db.flush()
        await db.commit()

        print("🎉 Admin yaratildi!")
        print("  Email:  admin@edusaas.com")
        print("  Parol:  Admin1234!")


if __name__ == "__main__":
    asyncio.run(seed())