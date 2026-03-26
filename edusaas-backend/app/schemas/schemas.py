from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional, List
from datetime import datetime
from uuid import UUID
from app.models.models import (
    UserRole, TeacherType, BookingStatus, AttendanceStatus,
    PaymentStatus, SalaryStatus
)


# ─── Auth Schemas ────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    role: UserRole = UserRole.STUDENT


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    email: str
    role: UserRole
    is_active: bool
    created_at: datetime


# ─── Teacher Schemas ─────────────────────────────────────────────────────────

class TeacherCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str
    phone: Optional[str] = None
    specialty: Optional[str] = None
    teacher_type: TeacherType = TeacherType.MAIN
    base_salary: float = 0
    hourly_rate: float = 0
    notes: Optional[str] = None


class TeacherUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    specialty: Optional[str] = None
    teacher_type: Optional[TeacherType] = None
    base_salary: Optional[float] = None
    hourly_rate: Optional[float] = None
    notes: Optional[str] = None


class TeacherOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    user_id: UUID
    name: str
    phone: Optional[str]
    specialty: Optional[str]
    teacher_type: TeacherType
    base_salary: Optional[float]
    hourly_rate: Optional[float]
    avatar_url: Optional[str]
    notes: Optional[str]
    created_at: datetime


# ─── Student Schemas ─────────────────────────────────────────────────────────

class StudentCreate(BaseModel):
    name: str
    phone: Optional[str] = None
    date_of_birth: Optional[datetime] = None
    notes: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=6)


class StudentUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    date_of_birth: Optional[datetime] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None


class StudentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    phone: Optional[str]
    date_of_birth: Optional[datetime]
    balance: Optional[float]
    coins: int
    avatar_url: Optional[str]
    notes: Optional[str]
    is_active: bool
    created_at: datetime


class StudentDetail(StudentOut):
    debt: float = 0


# ─── Course Schemas ──────────────────────────────────────────────────────────

class CourseCreate(BaseModel):
    name: str
    description: Optional[str] = None
    price_per_month: float = 0
    duration_months: Optional[int] = None


class CourseUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price_per_month: Optional[float] = None
    duration_months: Optional[int] = None


class CourseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    description: Optional[str]
    price_per_month: float
    duration_months: Optional[int]
    created_at: datetime


# ─── Group Schemas ───────────────────────────────────────────────────────────

class GroupCreate(BaseModel):
    name: str
    course_id: UUID
    teacher_id: UUID
    room_id: Optional[UUID] = None
    max_students: int = 20


class GroupUpdate(BaseModel):
    name: Optional[str] = None
    course_id: Optional[UUID] = None
    teacher_id: Optional[UUID] = None
    room_id: Optional[UUID] = None
    max_students: Optional[int] = None
    is_active: Optional[bool] = None


class GroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    course_id: UUID
    teacher_id: UUID
    room_id: Optional[UUID]
    max_students: int
    is_active: bool
    created_at: datetime


class EnrollStudentRequest(BaseModel):
    student_id: UUID


# ─── Room Schemas ────────────────────────────────────────────────────────────

class RoomCreate(BaseModel):
    name: str
    capacity: Optional[int] = None
    description: Optional[str] = None


class RoomUpdate(BaseModel):
    name: Optional[str] = None
    capacity: Optional[int] = None
    description: Optional[str] = None


class RoomOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    capacity: Optional[int]
    description: Optional[str]


# ─── Schedule Schemas ─────────────────────────────────────────────────────────

class ScheduleCreate(BaseModel):
    group_id: UUID
    room_id: Optional[UUID] = None
    teacher_id: UUID
    title: Optional[str] = None
    start_time: datetime
    end_time: datetime
    is_recurring: bool = False
    recurrence_days: Optional[str] = None
    recurrence_end_date: Optional[datetime] = None


class ScheduleUpdate(BaseModel):
    room_id: Optional[UUID] = None
    title: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    is_canceled: Optional[bool] = None


class ScheduleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    group_id: UUID
    room_id: Optional[UUID]
    teacher_id: UUID
    title: Optional[str]
    start_time: datetime
    end_time: datetime
    is_recurring: bool
    recurrence_days: Optional[str]
    is_canceled: bool


# ─── Attendance Schemas ───────────────────────────────────────────────────────

class AttendanceRecord(BaseModel):
    student_id: UUID
    status: AttendanceStatus
    comment: Optional[str] = None


class AttendanceBatch(BaseModel):
    session_id: UUID
    records: List[AttendanceRecord]


class AttendanceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    session_id: UUID
    student_id: UUID
    status: AttendanceStatus
    comment: Optional[str]
    created_at: datetime


# ─── Payment Schemas ──────────────────────────────────────────────────────────

class PaymentCreate(BaseModel):
    student_id: UUID
    group_id: Optional[UUID] = None
    amount: float
    description: Optional[str] = None
    payment_date: Optional[datetime] = None


class PaymentUpdate(BaseModel):
    status: PaymentStatus
    description: Optional[str] = None


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    student_id: UUID
    group_id: Optional[UUID]
    amount: float
    status: PaymentStatus
    description: Optional[str]
    payment_date: datetime
    created_at: datetime


# ─── Salary Schemas ───────────────────────────────────────────────────────────

class SalaryCalculateRequest(BaseModel):
    teacher_id: UUID
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2020)


class SalaryCreate(BaseModel):
    teacher_id: UUID
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2020)
    hours_worked: float = 0
    bonus: float = 0
    deductions: float = 0
    notes: Optional[str] = None


class SalaryUpdate(BaseModel):
    hours_worked: Optional[float] = None
    bonus: Optional[float] = None
    deductions: Optional[float] = None
    notes: Optional[str] = None
    status: Optional[SalaryStatus] = None


class SalaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    teacher_id: UUID
    month: int
    year: int
    hours_worked: float
    hourly_rate_snapshot: float
    base_salary_snapshot: float
    bonus: float
    deductions: float
    total_amount: float
    status: SalaryStatus
    notes: Optional[str]
    paid_at: Optional[datetime]


# ─── Reward Schemas ───────────────────────────────────────────────────────────

class RewardCreate(BaseModel):
    name: str
    description: Optional[str] = None
    cost_coins: int = Field(ge=0)
    stock: int = Field(ge=0)


class RewardUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    cost_coins: Optional[int] = None
    stock: Optional[int] = None
    is_active: Optional[bool] = None


class RewardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    description: Optional[str]
    cost_coins: int
    stock: int
    image_url: Optional[str]
    is_active: bool


class CoinTransactionCreate(BaseModel):
    student_id: UUID
    amount: int
    reason: Optional[str] = None


class CoinTransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    student_id: UUID
    amount: int
    reason: Optional[str]
    created_at: datetime


class RewardRedeemRequest(BaseModel):
    student_id: UUID
    reward_id: UUID


class RewardPurchaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    student_id: UUID
    reward_id: UUID
    coins_spent: int
    redeemed_at: datetime


# ─── Chat Schemas ─────────────────────────────────────────────────────────────

class ChatCreate(BaseModel):
    name: str
    member_ids: Optional[List[UUID]] = []


class ChatUpdate(BaseModel):
    name: str


class ChatOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    created_by: UUID
    created_at: datetime


class AddMemberRequest(BaseModel):
    user_id: UUID


class MessageCreate(BaseModel):
    text: str


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    chat_id: UUID
    sender_id: UUID
    text: str
    is_edited: bool
    created_at: datetime


# ─── SMS Schemas ──────────────────────────────────────────────────────────────

class SmsSendRequest(BaseModel):
    recipients: List[str]
    body: str
    template_id: Optional[UUID] = None


class SmsTemplateCreate(BaseModel):
    name: str
    body: str


class SmsTemplateUpdate(BaseModel):
    name: Optional[str] = None
    body: Optional[str] = None


class SmsTemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    body: str
    created_at: datetime


class SmsLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    recipient: str
    body: str
    status: str
    sent_at: datetime


# ─── Support Booking Schemas ─────────────────────────────────────────────────

class SupportBookingCreate(BaseModel):
    student_id: UUID
    support_teacher_id: UUID
    scheduled_at: datetime
    duration_minutes: int = 30
    notes: Optional[str] = None


class SupportBookingStatusUpdate(BaseModel):
    status: BookingStatus


class SupportBookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    student_id: UUID
    support_teacher_id: UUID
    scheduled_at: datetime
    duration_minutes: int
    status: BookingStatus
    notes: Optional[str]
    created_at: datetime


# ─── Pagination ───────────────────────────────────────────────────────────────

class PaginatedResponse(BaseModel):
    total: int
    page: int
    size: int
    items: list
