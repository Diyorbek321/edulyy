import os
import uuid
import aiofiles
from pathlib import Path
from typing import Optional
from fastapi import UploadFile
from app.core.config import settings


async def save_upload_local(file: UploadFile, folder: str = "uploads") -> str:
    """Save file locally and return its relative URL."""
    upload_dir = Path(settings.UPLOAD_DIR) / folder
    upload_dir.mkdir(parents=True, exist_ok=True)

    ext = Path(file.filename).suffix if file.filename else ".bin"
    filename = f"{uuid.uuid4()}{ext}"
    filepath = upload_dir / filename

    async with aiofiles.open(filepath, "wb") as out_file:
        content = await file.read()
        await out_file.write(content)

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
