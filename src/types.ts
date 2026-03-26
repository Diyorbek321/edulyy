// ============================================================
// BACKEND-MATCHED TYPES
// These match exactly what the backend API returns
// ============================================================

export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  name?: string; // added from teacher/student profile
}

// ─── Teacher ────────────────────────────────────────────────
export interface Teacher {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  specialty: string | null;
  teacher_type: 'MAIN' | 'SUPPORT';
  base_salary: number | null;
  hourly_rate: number | null;
  avatar_url: string | null;
  notes: string | null;
  created_at: string;
  // UI-only computed fields (not from backend, set manually)
  groupsCount?: number;
  studentsCount?: number;
  hours?: number;
  rating?: number;
  status?: 'Faol' | 'Nofaol';
}

export interface TeacherCreate {
  email: string;
  password: string;
  name: string;
  phone?: string;
  specialty?: string;
  teacher_type?: 'MAIN' | 'SUPPORT';
  base_salary?: number;
  hourly_rate?: number;
  notes?: string;
}

export interface TeacherUpdate {
  name?: string;
  phone?: string;
  specialty?: string;
  teacher_type?: 'MAIN' | 'SUPPORT';
  base_salary?: number;
  hourly_rate?: number;
  notes?: string;
}

// ─── Student ─────────────────────────────────────────────────
export interface Student {
  id: string;
  user_id: string | null;
  name: string;
  phone: string | null;
  date_of_birth: string | null;
  balance: number | null;
  coins: number;
  avatar_url: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  // computed by backend
  debt?: number;
}

export interface StudentCreate {
  name: string;
  phone?: string;
  date_of_birth?: string;
  notes?: string;
  email?: string;
  password?: string;
}

export interface StudentUpdate {
  name?: string;
  phone?: string;
  date_of_birth?: string;
  notes?: string;
  is_active?: boolean;
}

// ─── Course ──────────────────────────────────────────────────
export interface Course {
  id: string;
  name: string;
  description: string | null;
  price_per_month: number;
  duration_months: number | null;
  created_at: string;
}

export interface CourseCreate {
  name: string;
  description?: string;
  price_per_month?: number;
  duration_months?: number;
}

export interface CourseUpdate {
  name?: string;
  description?: string;
  price_per_month?: number;
  duration_months?: number;
}

// ─── Group ───────────────────────────────────────────────────
export interface Group {
  id: string;
  name: string;
  course_id: string;
  teacher_id: string;
  room_id: string | null;
  max_students: number;
  is_active: boolean;
  created_at: string;
  // UI helpers (populated manually after fetch)
  course?: Course;
  teacher?: Teacher;
}

export interface GroupCreate {
  name: string;
  course_id: string;
  teacher_id: string;
  room_id?: string;
  max_students?: number;
}

export interface GroupUpdate {
  name?: string;
  course_id?: string;
  teacher_id?: string;
  room_id?: string;
  max_students?: number;
  is_active?: boolean;
}

// ─── Room ────────────────────────────────────────────────────
export interface Room {
  id: string;
  name: string;
  capacity: number | null;
  description: string | null;
}

export interface RoomCreate {
  name: string;
  capacity?: number;
  description?: string;
}

// ─── Schedule ────────────────────────────────────────────────
export interface ScheduleSession {
  id: string;
  group_id: string;
  room_id: string | null;
  teacher_id: string;
  title: string | null;
  start_time: string;
  end_time: string;
  is_recurring: boolean;
  recurrence_days: string | null;
  is_canceled: boolean;
}

export interface ScheduleCreate {
  group_id: string;
  room_id?: string;
  teacher_id: string;
  title?: string;
  start_time: string;
  end_time: string;
  is_recurring?: boolean;
  recurrence_days?: string;
  recurrence_end_date?: string;
}

// ─── Attendance ──────────────────────────────────────────────
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface AttendanceLog {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  comment: string | null;
  created_at: string;
}

export interface AttendanceRecord {
  student_id: string;
  status: AttendanceStatus;
  comment?: string;
}

export interface AttendanceBatch {
  session_id: string;
  records: AttendanceRecord[];
}

// ─── Payment ─────────────────────────────────────────────────
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'VOIDED';

export interface Payment {
  id: string;
  student_id: string;
  group_id: string | null;
  amount: number;
  status: PaymentStatus;
  description: string | null;
  payment_date: string;
  created_at: string;
}

export interface PaymentCreate {
  student_id: string;
  group_id?: string;
  amount: number;
  description?: string;
  payment_date?: string;
}

export interface PaymentUpdate {
  status: PaymentStatus;
  description?: string;
}

// ─── Salary ──────────────────────────────────────────────────
export type SalaryStatus = 'DRAFT' | 'CONFIRMED';

export interface Salary {
  id: string;
  teacher_id: string;
  month: number;
  year: number;
  hours_worked: number;
  hourly_rate_snapshot: number;
  base_salary_snapshot: number;
  bonus: number;
  deductions: number;
  total_amount: number;
  status: SalaryStatus;
  notes: string | null;
  paid_at: string | null;
}

export interface SalaryCreate {
  teacher_id: string;
  month: number;
  year: number;
  hours_worked?: number;
  bonus?: number;
  deductions?: number;
  notes?: string;
}

// ─── Reward / Gamification ───────────────────────────────────
export interface Reward {
  id: string;
  name: string;
  description: string | null;
  cost_coins: number;
  stock: number;
  image_url: string | null;
  is_active: boolean;
}

export interface RewardCreate {
  name: string;
  description?: string;
  cost_coins: number;
  stock: number;
}

export interface RewardPurchase {
  id: string;
  student_id: string;
  reward_id: string;
  coins_spent: number;
  redeemed_at: string;
}

export interface CoinTransaction {
  id: string;
  student_id: string;
  amount: number;
  reason: string | null;
  created_at: string;
}

// ─── Chat ────────────────────────────────────────────────────
export interface Chat {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

export interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  text: string;
  is_edited: boolean;
  created_at: string;
}

// ─── SMS ─────────────────────────────────────────────────────
export interface SmsTemplate {
  id: string;
  name: string;
  body: string;
  created_at: string;
}

export interface SmsLog {
  id: string;
  recipient: string;
  body: string;
  status: string;
  sent_at: string;
}

// ─── Support Booking ─────────────────────────────────────────
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELED';

export interface SupportBooking {
  id: string;
  student_id: string;
  support_teacher_id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: BookingStatus;
  notes: string | null;
  created_at: string;
}

// ─── UI Helper: Status label maps ────────────────────────────
export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'Keldi',
  ABSENT: 'Kelmadi',
  LATE: 'Kechikdi',
  EXCUSED: 'Sababli',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: 'Kutilmoqda',
  SUCCESS: 'Muvaffaqiyatli',
  FAILED: 'Rad etildi',
  VOIDED: 'Bekor qilindi',
};

export const SALARY_STATUS_LABELS: Record<SalaryStatus, string> = {
  DRAFT: 'Qoralama',
  CONFIRMED: 'Tasdiqlangan',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Kutilmoqda',
  CONFIRMED: 'Tasdiqlangan',
  COMPLETED: 'Yakunlangan',
  CANCELED: 'Bekor qilindi',
};
