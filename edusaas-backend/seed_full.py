"""
To'liq test data seed script v2.
Run: python seed_full_v2.py
"""
import asyncio
import sys
import os
from datetime import datetime, timezone, timedelta

sys.path.insert(0, os.path.dirname(__file__))

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy import select
from app.core.config import settings
from app.core.security import get_password_hash
from app.models.models import (
    User, UserRole, Teacher, TeacherType,
    Student, Course, Group, Room,
    GroupEnrollment, ScheduleSession,
    Payment, PaymentStatus,
    Salary, SalaryStatus,
    Reward,
)

MONTHS = ['Yanvar','Fevral','Mart','Aprel','May','Iyun',
          'Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr']

TEACHERS = [
    {"email": "alisher@edusaas.com", "password": "Teacher1234!", "name": "Alisher Karimov",
     "phone": "+998901234561", "specialty": "Ingliz tili (IELTS)",
     "teacher_type": TeacherType.MAIN, "base_salary": 3_000_000, "hourly_rate": 50_000},
    {"email": "malika@edusaas.com", "password": "Teacher1234!", "name": "Malika Yusupova",
     "phone": "+998901234562", "specialty": "Matematika",
     "teacher_type": TeacherType.MAIN, "base_salary": 2_800_000, "hourly_rate": 45_000},
    {"email": "jasur@edusaas.com", "password": "Teacher1234!", "name": "Jasur Toshmatov",
     "phone": "+998901234563", "specialty": "Web Dasturlash",
     "teacher_type": TeacherType.MAIN, "base_salary": 3_500_000, "hourly_rate": 60_000},
    {"email": "nodira@edusaas.com", "password": "Teacher1234!", "name": "Nodira Rahimova",
     "phone": "+998901234564", "specialty": "Rus tili",
     "teacher_type": TeacherType.SUPPORT, "base_salary": 2_000_000, "hourly_rate": 35_000},
]

COURSES = [
    {"name": "IELTS Academic", "description": "Xalqaro ingliz tili imtihoniga tayyorgarlik",
     "price_per_month": 800_000, "duration_months": 6},
    {"name": "Matematika (SAT)", "description": "SAT va olimpiada matematikasi",
     "price_per_month": 700_000, "duration_months": 8},
    {"name": "Web Dasturlash", "description": "HTML, CSS, JavaScript, React",
     "price_per_month": 1_000_000, "duration_months": 12},
    {"name": "Rus tili (A1-B2)", "description": "Rus tilini noldan o'rganish",
     "price_per_month": 600_000, "duration_months": 6},
]

ROOMS = [
    {"name": "101-Xona", "capacity": 20, "description": "Asosiy sinf xonasi"},
    {"name": "202-Xona", "capacity": 18, "description": "IT laboratoriya"},
    {"name": "303-Xona", "capacity": 25, "description": "Katta auditoriya"},
    {"name": "404-Xona", "capacity": 15, "description": "Kichik guruh xonasi"},
]

GROUPS_CONFIG = [
    {"name": "IELTS Intensive #1", "course_idx": 0, "teacher_idx": 0, "room_idx": 0},
    {"name": "IELTS Intensive #2", "course_idx": 0, "teacher_idx": 0, "room_idx": 3},
    {"name": "Matematika #1",      "course_idx": 1, "teacher_idx": 1, "room_idx": 1},
    {"name": "Matematika #2",      "course_idx": 1, "teacher_idx": 1, "room_idx": 2},
    {"name": "Web Dev Pro #1",     "course_idx": 2, "teacher_idx": 2, "room_idx": 1},
    {"name": "Rus tili #1",        "course_idx": 3, "teacher_idx": 3, "room_idx": 3},
]

SCHEDULE_CONFIG = [
    {"group_idx": 0, "days": "MON,WED,FRI", "start": "09:00", "end": "10:30"},
    {"group_idx": 1, "days": "TUE,THU,SAT", "start": "09:00", "end": "10:30"},
    {"group_idx": 2, "days": "MON,WED,FRI", "start": "11:00", "end": "12:30"},
    {"group_idx": 3, "days": "TUE,THU,SAT", "start": "11:00", "end": "12:30"},
    {"group_idx": 4, "days": "MON,WED,FRI", "start": "14:00", "end": "16:00"},
    {"group_idx": 5, "days": "TUE,THU,SAT", "start": "15:00", "end": "16:30"},
]

MALE_NAMES = [
    "Azizbek","Sardor","Jasur","Bekzod","Sherzod","Ulugbek","Dilshod","Otabek","Bobur","Ibrohim",
    "Nodir","Sanjar","Ravshan","Eldor","Firdavs","Umid","Tohir","Komil","Anvar","Mirzo",
    "Zafar","Lochinbek","Hamza","Saidakbar","Farrux","Alisher","Mansur","Bahodir","Muzaffar","Doniyor",
]
FEMALE_NAMES = [
    "Malika","Zulfiya","Nilufar","Mohira","Shahnoza","Feruza","Dilorom","Munira","Sarvinoz","Gulnora",
    "Nargiza","Dildora","Kamola","Barno","Aziza","Hulkar","Nozima","Yulduz","Maftuna","Lobar",
    "Sabohat","Nafisa","Dilnoza","Iroda","Nasiba","Gulsanam","Manzura","Zuhra","Hilola","Robiya",
]
SURNAMES = [
    "Karimov","Rahimov","Hasanov","Toshmatov","Yusupov","Umarov","Mirzayev","Nazarov","Xolmatov","Qodirov",
    "Sultonov","Abdullayev","Mahmudov","Ergashev","Ismoilov","Normatov","Sobirov","Baxtiyorov","Haydarov","Ochilov",
]


async def get_or_create_user(db, email, password, role):
    """Email bo'yicha user oladi yoki yangisini yaratadi."""
    res = await db.execute(select(User).where(User.email == email))
    existing = res.scalar_one_or_none()
    if existing:
        print(f"  ⏭  {email} allaqachon mavjud, o'tkazib yuborildi")
        return existing, False
    user = User(
        email=email,
        password_hash=get_password_hash(password),
        role=role,
        is_active=True,
    )
    db.add(user)
    await db.flush()
    return user, True


async def seed():
    engine = create_async_engine(settings.DATABASE_URL, echo=False)
    Session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with Session() as db:

        # ── 1. Admin ─────────────────────────────────────────────────────────
        admin, created = await get_or_create_user(db, "admin@edusaas.com", "Admin1234!", UserRole.ADMIN)
        if created:
            print("✅ Admin: admin@edusaas.com / Admin1234!")

        # ── 2. O'qituvchilar ─────────────────────────────────────────────────
        teacher_objects = []
        for t_data in TEACHERS:
            u, created = await get_or_create_user(db, t_data["email"], t_data["password"], UserRole.TEACHER)

            # Teacher record bormi?
            t_res = await db.execute(select(Teacher).where(Teacher.user_id == u.id))
            t = t_res.scalar_one_or_none()
            if not t:
                t = Teacher(
                    user_id=u.id,
                    name=t_data["name"],
                    phone=t_data["phone"],
                    specialty=t_data["specialty"],
                    teacher_type=t_data["teacher_type"],
                    base_salary=t_data["base_salary"],
                    hourly_rate=t_data["hourly_rate"],
                )
                db.add(t)
                await db.flush()
                if created:
                    print(f"✅ O'qituvchi: {t_data['email']} / {t_data['password']}  [{t_data['name']}]")
            teacher_objects.append(t)

        # ── 3. Kurslar ───────────────────────────────────────────────────────
        course_objects = []
        for c_data in COURSES:
            res = await db.execute(select(Course).where(Course.name == c_data["name"]))
            c = res.scalar_one_or_none()
            if not c:
                c = Course(**c_data)
                db.add(c)
                await db.flush()
            course_objects.append(c)
        print(f"✅ {len(course_objects)} ta kurs")

        # ── 4. Xonalar ───────────────────────────────────────────────────────
        room_objects = []
        for r_data in ROOMS:
            res = await db.execute(select(Room).where(Room.name == r_data["name"]))
            r = res.scalar_one_or_none()
            if not r:
                r = Room(**r_data)
                db.add(r)
                await db.flush()
            room_objects.append(r)
        print(f"✅ {len(room_objects)} ta xona")

        # ── 5. Guruhlar ──────────────────────────────────────────────────────
        group_objects = []
        for g_data in GROUPS_CONFIG:
            res = await db.execute(select(Group).where(Group.name == g_data["name"]))
            g = res.scalar_one_or_none()
            if not g:
                g = Group(
                    name=g_data["name"],
                    course_id=course_objects[g_data["course_idx"]].id,
                    teacher_id=teacher_objects[g_data["teacher_idx"]].id,
                    room_id=room_objects[g_data["room_idx"]].id,
                    max_students=20,
                    is_active=True,
                )
                db.add(g)
                await db.flush()
            group_objects.append(g)
        print(f"✅ {len(group_objects)} ta guruh")

        # ── 6. O'quvchilar (har guruhda 15 ta) ──────────────────────────────
        # Qancha student allaqachon bor?
        existing_count_res = await db.execute(select(User).where(User.role == UserRole.STUDENT))
        existing_students = len(existing_count_res.scalars().all())
        start_idx = existing_students  # yangi studentlar shu indeksdan boshlanadi

        total_new_students = 0
        student_idx = start_idx

        for g_idx, group in enumerate(group_objects):
            # Bu guruhda nechta o'quvchi bor?
            enr_res = await db.execute(
                select(GroupEnrollment).where(GroupEnrollment.group_id == group.id)
            )
            existing_enrollments = len(enr_res.scalars().all())
            needed = 15 - existing_enrollments

            if needed <= 0:
                print(f"  ⏭  {group.name}: allaqachon {existing_enrollments} ta o'quvchi bor")
                continue

            for s_num in range(needed):
                is_female = (student_idx % 2 == 0)
                fname = FEMALE_NAMES[student_idx % len(FEMALE_NAMES)] if is_female else MALE_NAMES[student_idx % len(MALE_NAMES)]
                surname = SURNAMES[student_idx % len(SURNAMES)]
                full_name = f"{fname} {surname}"
                email = f"student{student_idx + 1}@edusaas.com"
                phone = f"+998901{str(student_idx + 100000).zfill(6)}"

                s_user, _ = await get_or_create_user(db, email, "Student1234!", UserRole.STUDENT)

                # Student record
                s_res = await db.execute(select(Student).where(Student.user_id == s_user.id))
                student = s_res.scalar_one_or_none()
                if not student:
                    student = Student(
                        user_id=s_user.id,
                        name=full_name,
                        phone=phone,
                        coins=50 * (s_num % 5 + 1),
                        is_active=True,
                        balance=0,
                    )
                    db.add(student)
                    await db.flush()

                # Enrollment
                enr_check = await db.execute(
                    select(GroupEnrollment).where(
                        GroupEnrollment.group_id == group.id,
                        GroupEnrollment.student_id == student.id,
                    )
                )
                if not enr_check.scalar_one_or_none():
                    enr = GroupEnrollment(group_id=group.id, student_id=student.id)
                    db.add(enr)
                    await db.flush()

                student_idx += 1
                total_new_students += 1

            print(f"  ✅ {group.name}: {needed} ta yangi o'quvchi qo'shildi (jami 15)")

        print(f"✅ Jami {total_new_students} ta yangi o'quvchi yaratildi")

        # ── 7. Dars jadvali ──────────────────────────────────────────────────
        now = datetime.now(timezone.utc)
        days_since_monday = now.weekday()
        this_monday = now - timedelta(days=days_since_monday)
        this_monday = this_monday.replace(hour=0, minute=0, second=0, microsecond=0)

        new_sessions = 0
        for s_conf in SCHEDULE_CONFIG:
            group = group_objects[s_conf["group_idx"]]
            teacher = teacher_objects[GROUPS_CONFIG[s_conf["group_idx"]]["teacher_idx"]]
            room = room_objects[GROUPS_CONFIG[s_conf["group_idx"]]["room_idx"]]

            # Bu guruh uchun session bormi?
            sess_res = await db.execute(
                select(ScheduleSession).where(
                    ScheduleSession.group_id == group.id,
                    ScheduleSession.is_recurring == True,
                )
            )
            if sess_res.scalar_one_or_none():
                continue

            start_h, start_m = map(int, s_conf["start"].split(":"))
            end_h, end_m = map(int, s_conf["end"].split(":"))
            start_time = this_monday.replace(hour=start_h, minute=start_m)
            end_time = this_monday.replace(hour=end_h, minute=end_m)
            recurrence_end = this_monday + timedelta(days=180)

            session = ScheduleSession(
                group_id=group.id,
                room_id=room.id,
                teacher_id=teacher.id,
                title=group.name,
                start_time=start_time,
                end_time=end_time,
                is_recurring=True,
                recurrence_days=s_conf["days"],
                recurrence_end_date=recurrence_end,
                is_canceled=False,
            )
            db.add(session)
            await db.flush()
            new_sessions += 1

        print(f"✅ {new_sessions} ta yangi dars sessiyasi yaratildi")

        # ── 8. To'lovlar ─────────────────────────────────────────────────────
        payment_count = 0
        for g_idx, group in enumerate(group_objects):
            course = course_objects[GROUPS_CONFIG[g_idx]["course_idx"]]
            amount = float(course.price_per_month)

            enr_res = await db.execute(
                select(GroupEnrollment).where(GroupEnrollment.group_id == group.id)
            )
            enrollments = enr_res.scalars().all()

            for i, enr in enumerate(enrollments):
                # Avval to'lov bor-yo'qligini tekshir
                pay_res = await db.execute(
                    select(Payment).where(
                        Payment.student_id == enr.student_id,
                        Payment.group_id == group.id,
                    )
                )
                if pay_res.scalars().first():
                    continue  # allaqachon bor

                if i % 5 != 0:  # 80% to'lagan
                    for month, day in [(2, 5), (3, 5)]:
                        p = Payment(
                            student_id=enr.student_id,
                            group_id=group.id,
                            amount=amount,
                            status=PaymentStatus.SUCCESS,
                            description=f"{MONTHS[month-1]} 2026 - {group.name}",
                            payment_date=datetime(2026, month, day, 10, 0, tzinfo=timezone.utc),
                        )
                        db.add(p)
                        payment_count += 1
                else:  # 20% pending
                    p = Payment(
                        student_id=enr.student_id,
                        group_id=group.id,
                        amount=amount,
                        status=PaymentStatus.PENDING,
                        description=f"Mart 2026 - {group.name}",
                        payment_date=datetime(2026, 3, 1, 10, 0, tzinfo=timezone.utc),
                    )
                    db.add(p)
                    payment_count += 1

        await db.flush()
        print(f"✅ {payment_count} ta to'lov yaratildi")

        # ── 9. Maoshlar ──────────────────────────────────────────────────────
        salary_count = 0
        for i, teacher in enumerate(teacher_objects):
            for month, year in [(1, 2026), (2, 2026)]:
                sal_res = await db.execute(
                    select(Salary).where(
                        Salary.teacher_id == teacher.id,
                        Salary.month == month,
                        Salary.year == year,
                    )
                )
                if sal_res.scalar_one_or_none():
                    continue

                hours = 48.0 + i * 4
                hourly = float(teacher.hourly_rate or 0)
                base = float(teacher.base_salary or 0)
                bonus = 200_000 if i % 2 == 0 else 0
                total = base + hours * hourly + bonus

                salary = Salary(
                    teacher_id=teacher.id,
                    month=month,
                    year=year,
                    hours_worked=hours,
                    hourly_rate_snapshot=hourly,
                    base_salary_snapshot=base,
                    bonus=bonus,
                    deductions=0,
                    total_amount=total,
                    status=SalaryStatus.CONFIRMED,
                    notes=f"{MONTHS[month-1]} {year} maoshi",
                    paid_at=datetime(year, month, 5, tzinfo=timezone.utc),
                )
                db.add(salary)
                salary_count += 1

        await db.flush()
        print(f"✅ {salary_count} ta maosh yaratildi")

        # ── 10. Mukofotlar ───────────────────────────────────────────────────
        rewards_data = [
            {"name": "Oltin yulduz 🌟", "cost_coins": 50, "stock": 100},
            {"name": "Kitob sovg'asi 📚", "cost_coins": 200, "stock": 30},
            {"name": "Kino chiptasi 🎬", "cost_coins": 500, "stock": 10},
            {"name": "Kurs chegirmasi (10%)", "cost_coins": 1000, "stock": 5},
        ]
        for r_data in rewards_data:
            res = await db.execute(select(Reward).where(Reward.name == r_data["name"]))
            if not res.scalar_one_or_none():
                db.add(Reward(name=r_data["name"], cost_coins=r_data["cost_coins"],
                              stock=r_data["stock"], is_active=True))
        await db.flush()

        await db.commit()

        print("\n" + "="*60)
        print("🎉  SEED MUVAFFAQIYATLI YAKUNLANDI!")
        print("="*60)
        print("\n📋  Login ma'lumotlari:")
        print("  Admin:        admin@edusaas.com      / Admin1234!")
        print("  O'qituvchi 1: alisher@edusaas.com   / Teacher1234!")
        print("  O'qituvchi 2: malika@edusaas.com    / Teacher1234!")
        print("  O'qituvchi 3: jasur@edusaas.com     / Teacher1234!")
        print("  O'qituvchi 4: nodira@edusaas.com    / Teacher1234!")
        print("  O'quvchilar:  student1@edusaas.com  / Student1234!")
        print("                ...student90@edusaas.com")


if __name__ == "__main__":
    asyncio.run(seed())