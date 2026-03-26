from fastapi import APIRouter

from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.teachers import router as teachers_router
from app.api.v1.endpoints.students import router as students_router
from app.api.v1.endpoints.courses_groups import courses_router, groups_router
from app.api.v1.endpoints.schedule import rooms_router, schedule_router
from app.api.v1.endpoints.attendance import router as attendance_router
from app.api.v1.endpoints.payments import router as payments_router
from app.api.v1.endpoints.salaries import router as salaries_router
from app.api.v1.endpoints.gamification import rewards_router, gamification_router
from app.api.v1.endpoints.chats import router as chats_router
from app.api.v1.endpoints.sms import router as sms_router
from app.api.v1.endpoints.support import support_teachers_router, support_bookings_router

api_router = APIRouter()

api_router.include_router(auth_router,              prefix="/auth",             tags=["Authentication"])
api_router.include_router(teachers_router,          prefix="/teachers",         tags=["Teachers"])
api_router.include_router(support_teachers_router,  prefix="/support-teachers", tags=["Support Teachers"])
api_router.include_router(support_bookings_router,  prefix="/support-bookings", tags=["Support Bookings"])
api_router.include_router(students_router,          prefix="/students",         tags=["Students"])
api_router.include_router(courses_router,           prefix="/courses",          tags=["Courses"])
api_router.include_router(groups_router,            prefix="/groups",           tags=["Groups"])
api_router.include_router(rooms_router,             prefix="/rooms",            tags=["Rooms"])
api_router.include_router(schedule_router,          prefix="/schedule",         tags=["Schedule"])
api_router.include_router(attendance_router,        prefix="/attendance",       tags=["Attendance"])
api_router.include_router(payments_router,          prefix="/payments",         tags=["Payments"])
api_router.include_router(salaries_router,          prefix="/salaries",         tags=["Salary"])
api_router.include_router(rewards_router,           prefix="/rewards",          tags=["Rewards"])
api_router.include_router(gamification_router,      prefix="/gamification",     tags=["Gamification"])
api_router.include_router(chats_router,             prefix="/chats",            tags=["Chat"])
api_router.include_router(sms_router,               prefix="/sms",              tags=["SMS"])
