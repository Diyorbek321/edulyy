import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { User, Mail, Phone, Wallet, BookOpen, Calendar, Clock, GraduationCap, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';

interface Teacher {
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
}

interface UserData {
  id: string;
  email: string;
  role: string;
}

export function TeacherProfile() {
  const { user } = useAuth();

  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [totalStudents, setTotalStudents] = useState(0);
  const [totalSessions, setTotalSessions] = useState(0);
  const [monthlyHours, setMonthlyHours] = useState(0);
  const [groupCount, setGroupCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    fetchProfile();
  }, [user?.id]);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      // 1. Find teacher record by user_id
      const teachersRes = await api.get('/teachers');
      const myTeacher: Teacher = teachersRes.data.find(
        (t: Teacher) => t.user_id === user?.id
      );
      if (!myTeacher) { setLoading(false); return; }
      setTeacher(myTeacher);

      // 2. Get current user data (email)
      const meRes = await api.get('/auth/me').catch(() => ({ data: null }));
      setUserData(meRes.data);

      // 3. Get groups
      const groupsRes = await api.get('/groups', {
        params: { teacher_id: myTeacher.id },
      });
      const groups = groupsRes.data;
      setGroupCount(groups.length);

      // 4. Count total students
      let studentCount = 0;
      for (const g of groups) {
        const res = await api.get(`/groups/${g.id}/students`).catch(() => ({ data: [] }));
        studentCount += res.data.length;
      }
      setTotalStudents(studentCount);

      // 5. Get schedule — total and monthly hours
      const scheduleRes = await api.get('/schedule', {
        params: { teacher_id: myTeacher.id },
      });
      const sessions = scheduleRes.data.filter((s: any) => !s.is_canceled);
      setTotalSessions(sessions.length);

      const now = new Date();
      const monthlySessions = sessions.filter((s: any) => {
        const d = new Date(s.start_time);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const hours = monthlySessions.reduce((sum: number, s: any) => {
        return sum + (new Date(s.end_time).getTime() - new Date(s.start_time).getTime()) / 3600000;
      }, 0);
      setMonthlyHours(Math.round(hours));

    } catch (err) {
      console.error('Profil yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#ec5b13]"></div>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="text-center py-20 text-slate-400">
        <User size={48} className="mx-auto mb-4 opacity-20" />
        <p className="font-bold">O'qituvchi profili topilmadi</p>
        <p className="text-sm mt-1">Admin siz uchun o'qituvchi profili yaratishi kerak</p>
      </div>
    );
  }

  const joinedDate = new Date(teacher.created_at).toLocaleDateString('uz-UZ', {
    year: 'numeric', month: 'long', day: 'numeric'
  });

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black text-gray-900">Mening profilim</h1>
          <p className="text-gray-500 mt-1">Shaxsiy ma'lumotlar va statistika</p>
        </div>
        <button
          onClick={fetchProfile}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Yangilash
        </button>
      </div>

      {/* Profile Card */}
      <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-gray-100">
        {/* Banner */}
        <div className="h-32 bg-gradient-to-r from-orange-400 to-[#ec5b13]"></div>

        <div className="px-8 pb-8 -mt-16">
          <div className="flex flex-col md:flex-row gap-6 items-start md:items-end">
            {/* Avatar */}
            <div className="size-32 rounded-3xl bg-white p-1.5 shadow-xl flex-shrink-0">
              {teacher.avatar_url ? (
                <img
                  src={teacher.avatar_url}
                  alt={teacher.name}
                  className="w-full h-full rounded-2xl object-cover"
                />
              ) : (
                <div className="w-full h-full rounded-2xl bg-orange-100 flex items-center justify-center">
                  <span className="text-5xl font-black text-[#ec5b13]">
                    {teacher.name.charAt(0)}
                  </span>
                </div>
              )}
            </div>

            {/* Name & Role */}
            <div className="flex-1 pb-2">
              <h2 className="text-2xl font-black text-gray-900">{teacher.name}</h2>
              <div className="flex items-center gap-3 mt-1 flex-wrap">
                <span className="px-3 py-1 bg-orange-100 text-[#ec5b13] text-sm font-bold rounded-lg">
                  {teacher.teacher_type === 'MAIN' ? 'Asosiy O\'qituvchi' : 'Support O\'qituvchi'}
                </span>
                {teacher.specialty && (
                  <span className="px-3 py-1 bg-blue-50 text-blue-700 text-sm font-bold rounded-lg">
                    {teacher.specialty}
                  </span>
                )}
              </div>
              <p className="text-gray-400 text-sm mt-2">
                Qo'shilgan: {joinedDate}
              </p>
            </div>
          </div>

          {/* Contact Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-8 pt-6 border-t border-gray-100">
            <div className="flex items-center gap-4">
              <div className="size-12 rounded-2xl bg-gray-50 flex items-center justify-center flex-shrink-0">
                <Mail className="w-5 h-5 text-gray-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Email</p>
                <p className="font-bold text-gray-900 truncate">
                  {userData?.email || user?.email || '—'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="size-12 rounded-2xl bg-gray-50 flex items-center justify-center flex-shrink-0">
                <Phone className="w-5 h-5 text-gray-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Telefon</p>
                <p className="font-bold text-gray-900 truncate">
                  {teacher.phone || 'Kiritilmagan'}
                </p>
              </div>
            </div>

            {teacher.specialty && (
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-2xl bg-gray-50 flex items-center justify-center flex-shrink-0">
                  <GraduationCap className="w-5 h-5 text-gray-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Mutaxassislik</p>
                  <p className="font-bold text-gray-900 truncate">{teacher.specialty}</p>
                </div>
              </div>
            )}

            {teacher.notes && (
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-2xl bg-gray-50 flex items-center justify-center flex-shrink-0">
                  <User className="w-5 h-5 text-gray-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Izoh</p>
                  <p className="font-bold text-gray-900 truncate">{teacher.notes}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="size-14 rounded-2xl bg-emerald-50 flex items-center justify-center mb-4">
            <Wallet className="w-7 h-7 text-emerald-600" />
          </div>
          <p className="text-sm text-gray-500 font-bold mb-1">Oylik maosh</p>
          <h3 className="text-xl font-black text-gray-900">
            {teacher.base_salary
              ? `${teacher.base_salary.toLocaleString()} so'm`
              : 'Belgilanmagan'}
          </h3>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="size-14 rounded-2xl bg-blue-50 flex items-center justify-center mb-4">
            <BookOpen className="w-7 h-7 text-blue-600" />
          </div>
          <p className="text-sm text-gray-500 font-bold mb-1">Jami o'quvchilar</p>
          <h3 className="text-2xl font-black text-gray-900">{totalStudents} ta</h3>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="size-14 rounded-2xl bg-purple-50 flex items-center justify-center mb-4">
            <Calendar className="w-7 h-7 text-purple-600" />
          </div>
          <p className="text-sm text-gray-500 font-bold mb-1">Jami darslar</p>
          <h3 className="text-2xl font-black text-gray-900">{totalSessions} ta</h3>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="size-14 rounded-2xl bg-orange-50 flex items-center justify-center mb-4">
            <Clock className="w-7 h-7 text-[#ec5b13]" />
          </div>
          <p className="text-sm text-gray-500 font-bold mb-1">Bu oylik soatlar</p>
          <h3 className="text-2xl font-black text-gray-900">{monthlyHours} soat</h3>
        </div>
      </div>

      {/* Salary Details */}
      {(teacher.base_salary || teacher.hourly_rate) && (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-black text-gray-900 mb-4">Maosh tafsilotlari</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-4 bg-slate-50 rounded-2xl">
              <p className="text-xs font-black text-slate-400 uppercase mb-1">Oylik bazaviy maosh</p>
              <p className="text-xl font-black text-slate-900">
                {teacher.base_salary
                  ? `${teacher.base_salary.toLocaleString()} so'm`
                  : '—'}
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-2xl">
              <p className="text-xs font-black text-slate-400 uppercase mb-1">Soatbay stavka</p>
              <p className="text-xl font-black text-slate-900">
                {teacher.hourly_rate
                  ? `${teacher.hourly_rate.toLocaleString()} so'm`
                  : '—'}
              </p>
            </div>
            <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100">
              <p className="text-xs font-black text-orange-400 uppercase mb-1">Bu oy taxminiy maosh</p>
              <p className="text-xl font-black text-[#ec5b13]">
                {((teacher.base_salary || 0) + (teacher.hourly_rate || 0) * monthlyHours).toLocaleString()} so'm
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Groups count */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-black text-gray-900 mb-4">Qo'shimcha ma'lumot</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-4 bg-slate-50 rounded-2xl">
            <p className="text-3xl font-black text-[#ec5b13]">{groupCount}</p>
            <p className="text-sm text-slate-500 font-medium mt-1">Guruhlar</p>
          </div>
          <div className="text-center p-4 bg-slate-50 rounded-2xl">
            <p className="text-3xl font-black text-blue-600">{totalStudents}</p>
            <p className="text-sm text-slate-500 font-medium mt-1">O'quvchilar</p>
          </div>
          <div className="text-center p-4 bg-slate-50 rounded-2xl">
            <p className="text-3xl font-black text-purple-600">{totalSessions}</p>
            <p className="text-sm text-slate-500 font-medium mt-1">Darslar</p>
          </div>
          <div className="text-center p-4 bg-slate-50 rounded-2xl">
            <p className="text-3xl font-black text-emerald-600">{monthlyHours}h</p>
            <p className="text-sm text-slate-500 font-medium mt-1">Bu oy</p>
          </div>
        </div>
      </div>
    </div>
  );
}