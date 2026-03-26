import os
import uuid
import logging
import aiofiles
from pathlib import Path
from typing import Optional
from fastapi import UploadFile, HTTPException
from app.core.config import settings

logger = logging.getLogger(__name__)

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"}


def _validate_file(file: UploadFile, allowed_extensions: set[str] | None = None) -> str:
    """Validate file and return sanitized extension."""
    ext = Path(file.filename).suffix.lower() if file.filename else ".bin"
    if allowed_extensions and ext not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail=f"File type '{ext}' not allowed. Allowed: {', '.join(allowed_extensions)}",
        )
    return ext


async def save_upload_local(file: UploadFile, folder: str = "uploads") -> str:
    """Save file locally and return its relative URL."""
    upload_dir = Path(settings.UPLOAD_DIR) / folder
    upload_dir.mkdir(parents=True, exist_ok=True)

    ext = Path(file.filename).suffix if file.filename else ".bin"
    filename = f"{uuid.uuid4()}{ext}"
    filepath = upload_dir / filename

    try:
        async with aiofiles.open(filepath, "wb") as out_file:
            content = await file.read()
            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(status_code=400, detail="File too large (max 10MB)")
            await out_file.write(content)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to save file locally: {e}")
        raise HTTPException(status_code=500, detail="File upload failed")

    return f"/{settings.UPLOAD_DIR}/{folder}/{filename}"


async def save_upload_s3(file: UploadFile, folder: str = "uploads") -> str:
    """Upload file to AWS S3 and return public URL."""
    import boto3
    s3 = boto3.client(
        "s3",
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name=settings.AWS_REGION,
    )
    ext = Path(file.filename).suffix if file.filename else ".bin"
    key = f"{folder}/{uuid.uuid4()}{ext}"
    content = await file.read()
    s3.put_object(
        Bucket=settings.AWS_BUCKET_NAME,
        Key=key,
        Body=content,
        ContentType=file.content_type or "application/octet-stream",
    )
    return f"https://{settings.AWS_BUCKET_NAME}.s3.{settings.AWS_REGION}.amazonaws.com/{key}"


async def save_upload_cloudinary(file: UploadFile, folder: str = "uploads") -> str:
    """Upload to Cloudinary and return secure URL."""
    import cloudinary
    import cloudinary.uploader
    cloudinary.config(
        cloud_name=settings.CLOUDINARY_CLOUD_NAME,
        api_key=settings.CLOUDINARY_API_KEY,
        api_secret=settings.CLOUDINARY_API_SECRET,
    )
    content = await file.read()
    result = cloudinary.uploader.upload(content, folder=folder)
    return result["secure_url"]


async def upload_file(file: UploadFile, folder: str = "avatars") -> str:
    """Route upload to the configured backend."""
    backend = settings.STORAGE_BACKEND
    if backend == "s3":
        return await save_upload_s3(file, folder)
    elif backend == "cloudinary":
        return await save_upload_cloudinary(file, folder)
    else:
        return await save_upload_local(file, folder)
