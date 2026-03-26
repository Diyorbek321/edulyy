import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Phone, Briefcase, Calendar, DollarSign,
  Clock, Users, Star, BookOpen, Award, TrendingUp,
  Edit2, Trash2, CheckCircle2, User, Lock, MapPin, RefreshCw
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Modal } from '@/src/components/Modal';
import { api } from '@/src/lib/api';
import { Teacher } from '@/src/types';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Group {
  id: string;
  name: string;
  course_id: string;
  max_students: number;
  is_active: boolean;
}

interface Course {
  id: string;
  name: string;
  price_per_month: number;
}

interface ScheduleSession {
  id: string;
  group_id: string;
  room_id: string | null;
  title: string | null;
  start_time: string;
  end_time: string;
  is_recurring: boolean;
  recurrence_days: string | null;
  is_canceled: boolean;
}

interface Room {
  id: string;
  name: string;
}

interface Salary {
  id: string;
  month: number;
  year: number;
  hours_worked: number;
  hourly_rate_snapshot: number;
  base_salary_snapshot: number;
  bonus: number;
  deductions: number;
  total_amount: number;
  status: string;
  notes: string | null;
  paid_at: string | null;
}

interface UserData {
  id: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface StudentCount {
  groupId: string;
  count: number;
}

const MONTHS = ['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr'];
const DAYS_UZ: Record<string, string> = {
  MON: 'Dush', TUE: 'Sesh', WED: 'Chor', THU: 'Pay', FRI: 'Juma', SAT: 'Shan', SUN: 'Yak'
};

export const TeacherProfile = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [salaries, setSalaries] = useState<Salary[]>([]);
  const [studentCounts, setStudentCounts] = useState<StudentCount[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Guruhlar');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [editForm, setEditForm] = useState({
    name: '', phone: '', specialty: '',
    base_salary: 0, hourly_rate: 0, notes: '',
  });

  // ── Fetch all data ──────────────────────────────────────────────────────────
  const fetchAll = async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      // 1. Teacher
      const teacherRes = await api.get(`/teachers/${id}`);
      const t: Teacher = teacherRes.data;
      setTeacher(t);
      setEditForm({
        name: t.name || '',
        phone: t.phone || '',
        specialty: t.specialty || '',
        base_salary: t.base_salary || 0,
        hourly_rate: t.hourly_rate || 0,
        notes: t.notes || '',
      });

      // 2. Teacher's user account (for email/login info)
      if (t.user_id) {
        const usersRes = await api.get('/auth/me').catch(() => ({ data: null }));
        // Get all users to find this teacher's user
        const allTeachersRes = await api.get('/teachers');
        const myTeacher = allTeachersRes.data.find((tt: any) => tt.id === id);
        if (myTeacher?.user_id) {
          // We can't get individual user by ID from standard endpoints
          // but we know email from teacher creation
          setUserData({ id: myTeacher.user_id, email: '', role: 'TEACHER', is_active: true });
        }
      }

      // 3. Groups for this teacher
      const groupsRes = await api.get('/groups', { params: { teacher_id: id } });
      const teacherGroups: Group[] = groupsRes.data;
      setGroups(teacherGroups);

      // 4. Courses
      const coursesRes = await api.get('/courses');
      setCourses(coursesRes.data);

      // 5. Rooms
      const roomsRes = await api.get('/rooms');
      setRooms(roomsRes.data);

      // 6. Schedule for this teacher
      const scheduleRes = await api.get('/schedule', { params: { teacher_id: id } });
      setSessions(scheduleRes.data);

      // 7. Salaries for this teacher
      const salariesRes = await api.get('/salaries', { params: { teacher_id: id } });
      setSalaries(salariesRes.data);

      // 8. Student counts per group
      const counts: StudentCount[] = [];
      for (const g of teacherGroups) {
        const studentsRes = await api.get(`/groups/${g.id}/students`).catch(() => ({ data: [] }));
        counts.push({ groupId: g.id, count: studentsRes.data.length });
      }
      setStudentCounts(counts);

    } catch (err) {
      console.error('Yuklashda xatolik:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, [id]);

  // ── Helpers ─────────────────────────────────────────────────────────────────
  const getCourseName = (courseId: string) =>
    courses.find(c => c.id === courseId)?.name || '—';

  const getRoomName = (roomId: string | null) =>
    roomId ? (rooms.find(r => r.id === roomId)?.name || '—') : '—';

  const getGroupName = (groupId: string) =>
    groups.find(g => g.id === groupId)?.name || '—';

  const getStudentCount = (groupId: string) =>
    studentCounts.find(s => s.groupId === groupId)?.count || 0;

  const totalStudents = studentCounts.reduce((s, c) => s + c.count, 0);

  const monthlyHours = (() => {
    const now = new Date();
    return sessions
      .filter(s => {
        const d = new Date(s.start_time);
        return !s.is_canceled && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((sum, s) => {
        return sum + (new Date(s.end_time).getTime() - new Date(s.start_time).getTime()) / 3600000;
      }, 0);
  })();

  // ── Edit save ────────────────────────────────────────────────────────────────
  const handleSaveEdit = async () => {
    if (!id) return;
    try {
      const res = await api.put(`/teachers/${id}`, editForm);
      setTeacher(res.data);
      setIsEditModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Saqlashda xatolik');
    }
  };

  // ── Delete ───────────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!id) return;
    try {
      await api.delete(`/teachers/${id}`);
      navigate('/teachers');
    } catch (err: any) {
      alert(err.response?.data?.detail || "O'chirishda xatolik");
    }
  };

  // ── Tab content ──────────────────────────────────────────────────────────────
  const renderTabContent = () => {
    switch (activeTab) {

      // ── Guruhlar ──────────────────────────────────────────────────────────
      case 'Guruhlar':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-black text-slate-900">
              Biriktirilgan guruhlar ({groups.length} ta)
            </h3>
            {groups.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <BookOpen size={40} className="mx-auto mb-3 opacity-20" />
                <p className="font-bold">Guruhlar topilmadi</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groups.map(group => (
                  <div key={group.id}
                    className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 flex items-center justify-between hover:border-[#ec5b13]/20 transition-all">
                    <div className="flex items-center gap-4">
                      <div className="size-12 bg-white rounded-xl flex items-center justify-center text-[#ec5b13] shadow-sm">
                        <BookOpen size={24} />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">{group.name}</h4>
                        <p className="text-xs text-slate-400 font-bold mt-0.5">
                          {getCourseName(group.course_id)}
                        </p>
                        <span className={cn(
                          "text-[10px] font-black px-2 py-0.5 rounded-md uppercase",
                          group.is_active ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-400"
                        )}>
                          {group.is_active ? 'Faol' : 'Nofaol'}
                        </span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-black text-slate-900">{getStudentCount(group.id)} ta</p>
                      <p className="text-[10px] text-slate-400 font-bold uppercase">O'quvchi</p>
                      <p className="text-[10px] text-slate-400 font-bold">Max: {group.max_students}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      // ── Dars jadvali ──────────────────────────────────────────────────────
      case 'Dars jadvali':
        const activeSessions = sessions.filter(s => !s.is_canceled);
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-black text-slate-900">
              Dars jadvali ({activeSessions.length} ta session)
            </h3>
            {activeSessions.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <Clock size={40} className="mx-auto mb-3 opacity-20" />
                <p className="font-bold">Dars jadvali topilmadi</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeSessions
                  .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
                  .map(session => {
                    const start = new Date(session.start_time);
                    const end = new Date(session.end_time);
                    return (
                      <div key={session.id}
                        className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50/50">
                        <div className="flex items-center gap-4">
                          <div className="size-10 rounded-xl bg-white flex items-center justify-center text-[#ec5b13] shadow-sm flex-shrink-0">
                            <Clock size={18} />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {session.title || getGroupName(session.group_id)}
                            </p>
                            <p className="text-xs text-slate-500 font-medium">
                              {start.toLocaleDateString('uz-UZ')} •{' '}
                              {start.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} —{' '}
                              {end.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                            </p>
                            {session.is_recurring && session.recurrence_days && (
                              <p className="text-[10px] text-[#ec5b13] font-black mt-0.5">
                                🔄 {session.recurrence_days.split(',').map(d => DAYS_UZ[d] || d).join(' • ')}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0 space-y-1">
                          <span className="block text-xs font-black text-slate-600 bg-white px-3 py-1 rounded-lg border border-slate-100">
                            {getGroupName(session.group_id)}
                          </span>
                          {session.room_id && (
                            <span className="flex items-center gap-1 text-[10px] text-slate-400 font-bold justify-end">
                              <MapPin size={10} />
                              {getRoomName(session.room_id)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        );

      // ── To'lovlar (Salaries) ──────────────────────────────────────────────
      case "To'lovlar":
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-black text-slate-900">
              Ish haqi tarixi ({salaries.length} ta yozuv)
            </h3>
            {salaries.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <DollarSign size={40} className="mx-auto mb-3 opacity-20" />
                <p className="font-bold">Maosh ma'lumotlari topilmadi</p>
              </div>
            ) : (
              <div className="space-y-3">
                {salaries
                  .sort((a, b) => {
                    if (b.year !== a.year) return b.year - a.year;
                    return b.month - a.month;
                  })
                  .map(salary => (
                    <div key={salary.id}
                      className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50/50">
                      <div className="flex items-center gap-4">
                        <div className={cn(
                          "size-10 rounded-xl flex items-center justify-center shadow-sm flex-shrink-0",
                          salary.status === 'CONFIRMED' ? "bg-emerald-50 text-emerald-500" : "bg-amber-50 text-amber-500"
                        )}>
                          <DollarSign size={18} />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {salary.total_amount.toLocaleString()} so'm
                          </p>
                          <p className="text-xs text-slate-400 font-medium">
                            {MONTHS[salary.month - 1]}, {salary.year}
                            {salary.hours_worked > 0 && ` • ${Math.round(salary.hours_worked)} soat`}
                          </p>
                          {(salary.bonus > 0 || salary.deductions > 0) && (
                            <p className="text-[10px] text-slate-400 font-medium">
                              {salary.bonus > 0 && <span className="text-emerald-500">+{salary.bonus.toLocaleString()} bonus </span>}
                              {salary.deductions > 0 && <span className="text-rose-500">-{salary.deductions.toLocaleString()} chegirma</span>}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className={cn(
                          "text-xs font-black px-3 py-1 rounded-lg uppercase tracking-wider",
                          salary.status === 'CONFIRMED'
                            ? "text-emerald-500 bg-emerald-50"
                            : "text-amber-600 bg-amber-50"
                        )}>
                          {salary.status === 'CONFIRMED' ? "To'langan" : "Qoralama"}
                        </span>
                        {salary.paid_at && (
                          <p className="text-[10px] text-slate-400 mt-1">
                            {new Date(salary.paid_at).toLocaleDateString('uz-UZ')}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        );

      // ── Yutuqlar ──────────────────────────────────────────────────────────
      case 'Yutuqlar':
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-black text-slate-900">Statistika va yutuqlar</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                <div className="flex items-center gap-3 mb-2">
                  <Users size={20} className="text-blue-600" />
                  <p className="font-black text-slate-900">Jami o'quvchilar</p>
                </div>
                <p className="text-3xl font-black text-blue-600">{totalStudents} ta</p>
              </div>
              <div className="p-4 bg-purple-50 rounded-2xl border border-purple-100">
                <div className="flex items-center gap-3 mb-2">
                  <BookOpen size={20} className="text-purple-600" />
                  <p className="font-black text-slate-900">Faol guruhlar</p>
                </div>
                <p className="text-3xl font-black text-purple-600">{groups.filter(g => g.is_active).length} ta</p>
              </div>
              <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100">
                <div className="flex items-center gap-3 mb-2">
                  <Clock size={20} className="text-[#ec5b13]" />
                  <p className="font-black text-slate-900">Bu oylik soatlar</p>
                </div>
                <p className="text-3xl font-black text-[#ec5b13]">{Math.round(monthlyHours)} soat</p>
              </div>
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                <div className="flex items-center gap-3 mb-2">
                  <Calendar size={20} className="text-emerald-600" />
                  <p className="font-black text-slate-900">Jami darslar</p>
                </div>
                <p className="text-3xl font-black text-emerald-600">{sessions.filter(s => !s.is_canceled).length} ta</p>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#ec5b13]"></div>
        </main>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <p className="text-rose-500 font-bold">O'qituvchi topilmadi</p>
        </main>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />

      <main className="flex-1 overflow-y-auto p-8 space-y-8 max-w-[1440px] mx-auto w-full">
        {/* Top actions */}
        <div className="flex items-center justify-between">
          <button onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-slate-500 hover:text-[#ec5b13] font-bold transition-colors group">
            <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
            Orqaga qaytish
          </button>
          <div className="flex items-center gap-3">
            <button onClick={fetchAll}
              className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-50">
              <RefreshCw size={18} />
            </button>
            <button onClick={() => setIsEditModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-bold text-slate-600 text-sm">
              <Edit2 size={18} />
              Tahrirlash
            </button>
            <button onClick={() => setIsDeleteModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-bold text-sm">
              <Trash2 size={18} />
              O'chirish
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left column */}
          <div className="lg:col-span-1 space-y-6">
            {/* Profile card */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="h-32 bg-gradient-to-r from-blue-400 to-indigo-600"></div>
              <div className="px-6 pb-6 -mt-12">
                <div className="relative inline-block">
                  <div className="size-24 rounded-3xl bg-white p-1 shadow-xl">
                    {teacher.avatar_url ? (
                      <img src={teacher.avatar_url} alt={teacher.name}
                        className="w-full h-full rounded-2xl object-cover" />
                    ) : (
                      <div className="w-full h-full rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 font-black text-2xl">
                        {teacher.name.split(' ').map((n: string) => n[0]).join('')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <h2 className="text-2xl font-black text-slate-900">{teacher.name}</h2>
                  {teacher.specialty && (
                    <p className="text-sm font-bold text-[#ec5b13] bg-orange-50 inline-block px-2 py-0.5 rounded-lg mt-1">
                      {teacher.specialty}
                    </p>
                  )}
                  <span className={cn(
                    "ml-2 text-xs font-black px-2 py-0.5 rounded-lg",
                    teacher.teacher_type === 'MAIN' ? "bg-blue-50 text-blue-600" : "bg-purple-50 text-purple-600"
                  )}>
                    {teacher.teacher_type === 'MAIN' ? 'Asosiy' : 'Support'}
                  </span>
                </div>

                <div className="mt-6 space-y-3">
                  {teacher.phone && (
                    <div className="flex items-center gap-3 text-sm">
                      <div className="size-9 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                        <Phone size={16} />
                      </div>
                      <span className="font-bold text-slate-700">{teacher.phone}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-sm">
                    <div className="size-9 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                      <Calendar size={16} />
                    </div>
                    <span className="font-bold text-slate-700">
                      {new Date(teacher.created_at).toLocaleDateString('uz-UZ', { year: 'numeric', month: 'long', day: 'numeric' })}
                    </span>
                  </div>
                  {teacher.notes && (
                    <div className="pt-4 border-t border-slate-100">
                      <p className="text-xs text-slate-400 font-black uppercase mb-1">Izoh</p>
                      <p className="text-sm text-slate-600 leading-relaxed">{teacher.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Salary info */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-black text-slate-400 uppercase tracking-wider">Maosh ma'lumotlari</h3>
                <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
                  <DollarSign size={18} />
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase">Asosiy maosh</p>
                  <p className="text-xl font-black text-slate-900">
                    {(teacher.base_salary || 0).toLocaleString()} <span className="text-xs font-normal text-slate-400">so'm</span>
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase">Soatbay stavka</p>
                  <p className="text-lg font-black text-slate-700">
                    {(teacher.hourly_rate || 0).toLocaleString()} <span className="text-xs font-normal text-slate-400">so'm/soat</span>
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-[10px] font-black text-slate-400 uppercase">Bu oy taxminiy</p>
                  <p className="text-xl font-black text-[#ec5b13]">
                    {((teacher.base_salary || 0) + (teacher.hourly_rate || 0) * monthlyHours).toLocaleString()} <span className="text-xs font-normal text-slate-400">so'm</span>
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">{Math.round(monthlyHours)} soat × {(teacher.hourly_rate || 0).toLocaleString()} + baza</p>
                </div>
              </div>
            </div>

            {/* Login info */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <h3 className="text-sm font-black text-slate-400 uppercase tracking-wider mb-4">Tizim hisobi</h3>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="size-9 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                    <User size={16} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase">User ID</p>
                    <p className="text-xs font-bold text-slate-600 truncate max-w-[180px]">
                      {teacher.user_id || 'Bog\'liq emas'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="size-9 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                    <Lock size={16} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase">Rol</p>
                    <p className="text-sm font-bold text-slate-900">TEACHER</p>
                  </div>
                </div>
                {teacher.user_id && (
                  <div className="p-3 bg-blue-50 rounded-xl">
                    <p className="text-xs text-blue-700 font-bold">
                      💡 Login/parolni ko'rish uchun admin panelidagi <strong>O'qituvchilar</strong> bo'limida teacher ni tahrirlang.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right column */}
          <div className="lg:col-span-2 space-y-8">
            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 bg-blue-100 text-blue-600 rounded-xl"><Users size={20} /></div>
                  <span className="text-xs font-black text-slate-400 uppercase">O'quvchilar</span>
                </div>
                <h4 className="text-2xl font-black text-slate-900">{totalStudents} <span className="text-xs font-normal text-slate-400">ta</span></h4>
              </div>
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 bg-purple-100 text-purple-600 rounded-xl"><Clock size={20} /></div>
                  <span className="text-xs font-black text-slate-400 uppercase">Bu oy soat</span>
                </div>
                <h4 className="text-2xl font-black text-slate-900">{Math.round(monthlyHours)} <span className="text-xs font-normal text-slate-400">soat</span></h4>
              </div>
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 bg-amber-100 text-amber-600 rounded-xl"><BookOpen size={20} /></div>
                  <span className="text-xs font-black text-slate-400 uppercase">Guruhlar</span>
                </div>
                <h4 className="text-2xl font-black text-slate-900">{groups.length} <span className="text-xs font-normal text-slate-400">ta</span></h4>
              </div>
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex border-b border-slate-100 bg-slate-50/50 p-1">
                {['Guruhlar', 'Dars jadvali', "To'lovlar", 'Yutuqlar'].map(tab => (
                  <button key={tab} onClick={() => setActiveTab(tab)}
                    className={cn(
                      "flex-1 py-3 text-sm font-bold rounded-2xl transition-all",
                      activeTab === tab ? "bg-white text-[#ec5b13] shadow-sm" : "text-slate-500 hover:bg-white/50"
                    )}>
                    {tab}
                  </button>
                ))}
              </div>
              <div className="p-6">
                {renderTabContent()}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Edit Modal */}
      <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)}
        title="O'qituvchi ma'lumotlarini tahrirlash"
        footer={
          <>
            <button onClick={() => setIsEditModalOpen(false)}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">
              Bekor qilish
            </button>
            <button onClick={handleSaveEdit}
              className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">
              Saqlash
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Ismi sharifi</label>
            <input type="text" value={editForm.name}
              onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Telefon</label>
            <input type="text" value={editForm.phone}
              onChange={e => setEditForm(p => ({ ...p, phone: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Mutaxassislik</label>
            <input type="text" value={editForm.specialty}
              onChange={e => setEditForm(p => ({ ...p, specialty: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Asosiy maosh (so'm)</label>
            <input type="number" value={editForm.base_salary}
              onChange={e => setEditForm(p => ({ ...p, base_salary: Number(e.target.value) }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20" min={0} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Soatbay stavka (so'm)</label>
            <input type="number" value={editForm.hourly_rate}
              onChange={e => setEditForm(p => ({ ...p, hourly_rate: Number(e.target.value) }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20" min={0} />
          </div>
          <div className="space-y-1 md:col-span-2">
            <label className="text-xs font-black text-slate-400 uppercase">Izoh</label>
            <textarea value={editForm.notes}
              onChange={e => setEditForm(p => ({ ...p, notes: e.target.value }))}
              rows={3}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm resize-none focus:ring-2 focus:ring-orange-500/20" />
          </div>
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => setIsDeleteModalOpen(false)}
        title="O'qituvchini o'chirish"
        footer={
          <>
            <button onClick={() => setIsDeleteModalOpen(false)}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">
              Bekor qilish
            </button>
            <button onClick={handleDelete}
              className="flex-1 py-3 bg-rose-600 text-white rounded-2xl text-sm font-bold">
              Ha, o'chirilsin
            </button>
          </>
        }
      >
        <div className="text-center space-y-4 py-4">
          <div className="size-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
            <Trash2 size={32} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900">Ishonchingiz komilmi?</h3>
            <p className="text-sm text-slate-500 mt-1">
              <span className="font-bold text-slate-900">{teacher.name}</span> ni tizimdan o'chirmoqchisiz.
            </p>
            <p className="text-xs text-rose-500 font-bold mt-2">Bu amalni ortga qaytarib bo'lmaydi!</p>
          </div>
        </div>
      </Modal>
    </div>
  );
};