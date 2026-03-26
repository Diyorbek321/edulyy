# test_sms.py
import httpx

ESKIZ_EMAIL = "dturgumboyev635@gmail.com"
ESKIZ_PASSWORD = "lPuZ3K3flbK35ORubVTyvKUagTzg79vxxlqV2ipf"  # o'zgartirilgan parol
ESKIZ_BASE_URL = "https://notify.eskiz.uz/api"

# 1-qadam: Token olish
def get_token():
    r = httpx.post(f"{ESKIZ_BASE_URL}/auth/login", data={
        "email": ESKIZ_EMAIL,
        "password": ESKIZ_PASSWORD,
    })
    print("Token response:", r.json())
    return r.json()["data"]["token"]

# 2-qadam: SMS yuborish
def test_send():
    token = get_token()
    r = httpx.post(
        f"{ESKIZ_BASE_URL}/message/sms/send",
        headers={"Authorization": f"Bearer {token}"},
        data={
            "mobile_phone": "+998931913308",  # o'z raqamingiz
            "message": "Test xabar Eskiz orqali!",
            "from": "4546",
        }
    )
    print("SMS response:", r.json())

test_send()