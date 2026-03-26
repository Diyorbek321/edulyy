import httpx
from typing import List
from app.core.config import settings

ESKIZ_BASE_URL = "https://notify.eskiz.uz/api"

# Token ni xotirada saqlash (server qayta ishga tushmaguncha amal qiladi)
_cached_token: str | None = None


def _get_eskiz_token(force_refresh: bool = False) -> str:
    """
    Eskiz API dan token olish.
    Token bir necha kun amal qiladi, shuning uchun cache ishlatamiz.
    """
    global _cached_token

    if _cached_token and not force_refresh:
        return _cached_token

    response = httpx.post(
        f"{ESKIZ_BASE_URL}/auth/login",
        data={
            "email": settings.ESKIZ_EMAIL,
            "password": settings.ESKIZ_PASSWORD,
        },
    )
    response.raise_for_status()
    _cached_token = response.json()["data"]["token"]
    return _cached_token


def send_sms(to: str, body: str) -> dict:
    """
    Eskiz orqali SMS yuborish.

    MUHIM: Test rejimida faqat quyidagi matnlar ishlaydi:
      - "Bu Eskiz dan test"
      - "Это тест от Eskiz"
      - "This is test from Eskiz"
    """
    if not settings.ESKIZ_EMAIL or not settings.ESKIZ_PASSWORD:
        # Dev mode: just print
        print(f"[SMS DEV] To: {to} | Body: {body}")
        return {"status": "sent_dev", "sid": "DEV_MODE"}

    token = _get_eskiz_token()

    response = httpx.post(
        f"{ESKIZ_BASE_URL}/message/sms/send",
        headers={"Authorization": f"Bearer {token}"},
        data={
            "mobile_phone": to,       # masalan: +998901234567
            "message": body,
            "from": settings.ESKIZ_SENDER,  # masalan: "4546"
            "callback_url": "",
        },
    )

    # Agar token eskirgan bo'lsa (401), yangilab qayta urinish
    if response.status_code == 401:
        token = _get_eskiz_token(force_refresh=True)
        response = httpx.post(
            f"{ESKIZ_BASE_URL}/message/sms/send",
            headers={"Authorization": f"Bearer {token}"},
            data={
                "mobile_phone": to,
                "message": body,
                "from": settings.ESKIZ_SENDER,
                "callback_url": "",
            },
        )

    response.raise_for_status()
    data = response.json()

    return {
        "status": data.get("status"),
        "sid": data.get("id") or data.get("data", {}).get("id"),
    }


def get_sms_status(sms_id: str) -> dict:
    """
    Yuborilgan SMS ning statusini tekshirish.
    sms_id — send_sms() dan qaytgan "sid" qiymati.

    Qaytadigan statuslar:
      DELIVERED  — yetkazildi
      REJECTED   — rad etildi
      WAITING    — kutilmoqda
    """
    token = _get_eskiz_token()
    response = httpx.get(
        f"{ESKIZ_BASE_URL}/message/sms/status_by_id/{sms_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    response.raise_for_status()
    data = response.json()
    return {
        "sms_id": sms_id,
        "status": data.get("data", {}).get("status"),
        "sent_at": data.get("data", {}).get("sent_at"),
    }


async def send_bulk_sms(recipients: List[str], body: str) -> List[dict]:
    import asyncio
    results = []
    for phone in recipients:
        try:
            result = await asyncio.to_thread(send_sms, phone, body)
            results.append({"phone": phone, **result, "error": None})
        except Exception as e:
            results.append({"phone": phone, "status": "failed", "error": str(e)})
    return results
