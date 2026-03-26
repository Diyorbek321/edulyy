import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import { Users, BookOpen, Calendar, Clock, Play, CheckCircle2, RefreshCw } from 'lucide-react';
import { Modal } from '../components/Modal';
import { cn } from '../lib/utils';

interface Teacher {
  id: string;
  user_id: string;
  name: string;
  specialty: string | null;
  hourly_rate: number | null;
  base_salary: number | null;
}

interface Group {
  id: string;
  name: string;
  course_id: string;
  teacher_id: string;
  room_id: string | null;
  max_students: number;
  is_active: boolean;
}

interface ScheduleSession {
  id: string;
  group_id: string;
  room_id: string | null;
  teacher_id: string;
  title: string | null;
  start_time: string;
  end_time: string;
  is_canceled: boolean;
  is_recurring: boolean;
  recurrence_days: string | null;
}

interface Student {
  id: string;
  name: string;
  avatar_url: string | null;
  phone: string | null;
}

type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'Keldi',
  ABSENT: 'Kelmadi',
  LATE: 'Kechikdi',
  EXCUSED: 'Sababli',
};

const STATUS_COLORS: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-100 text-emerald-700',
  ABSENT: 'bg-rose-100 text-rose-700',
  LATE: 'bg-amber-100 text-amber-700',
  EXCUSED: 'bg-blue-100 text-blue-700',
};

export function TeacherDashboard() {
  const { user } = useAuth();

  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [myGroups, setMyGroups] = useState<Group[]>([]);
  const [todaySessions, setTodaySessions] = useState<ScheduleSession[]>([]);
  const [allSessions, setAllSessions] = useState<ScheduleSession[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [monthlyHours, setMonthlyHours] = useState(0);
  const [loading, setLoading] = useState(true);

  // Attendance modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<ScheduleSession | null>(null);
  const [sessionStudents, setSessionStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Group name lookup
  const getGroupName = (groupId: string) =>
    myGroups.find(g => g.id === groupId)?.name || '—';

  useEffect(() => {
    if (!user?.id) return;
    fetchAll();
  }, [user?.id]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      // 1. Find teacher record by user_id
      const teachersRes = await api.get('/teachers');
      const myTeacher: Teacher = teachersRes.data.find(
        (t: Teacher) => t.user_id === user?.id
      );
      if (!myTeacher) {
        setLoading(false);
        return;
      }
      setTeacher(myTeacher);

      // 2. Get my groups
      const groupsRes = await api.get('/groups', {
        params: { teacher_id: myTeacher.id },
      });
      const groups: Group[] = groupsRes.data;
      setMyGroups(groups);

      // 3. Count total students across all groups
      let studentCount = 0;
      for (const g of groups) {
        const res = await api.get(`/groups/${g.id}/students`).catch(() => ({ data: [] }));
        studentCount += res.data.length;
      }
      setTotalStudents(studentCount);

      // 4. Get my schedule
      const scheduleRes = await api.get('/schedule', {
        params: { teacher_id: myTeacher.id },
      });
      const sessions: ScheduleSession[] = scheduleRes.data;
      setAllSessions(sessions);

      // 5. Filter today's sessions
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      const todays = sessions.filter(s => {
        const start = new Date(s.start_time);
        return !s.is_canceled && start >= todayStart && start <= todayEnd;
      });
      setTodaySessions(todays);

      // 6. Monthly hours calculation
      const thisMonth = now.getMonth();
      const thisYear = now.getFullYear();
      const monthSessions = sessions.filter(s => {
        const d = new Date(s.start_time);
        return d.getMonth() === thisMonth && d.getFullYear() === thisYear && !s.is_canceled;
      });
      const hours = monthSessions.reduce((sum, s) => {
        const diff = (new Date(s.end_time).getTime() - new Date(s.start_time).getTime()) / 3600000;
        return sum + diff;
      }, 0);
      setMonthlyHours(Math.round(hours));

    } catch (err) {
      console.error('Dashboard yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStartClass = async (session: ScheduleSession) => {
    setSelectedSession(session);
    setIsModalOpen(true);

    try {
      const res = await api.get(`/groups/${session.group_id}/students`);
      const students: Student[] = res.data;
      setSessionStudents(students);

      // Default: all PRESENT
      const init: Record<string, AttendanceStatus> = {};
      students.forEach(s => { init[s.id] = 'PRESENT'; });
      setAttendance(init);
    } catch (err) {
      console.error('O\'quvchilarni yuklashda xatolik:', err);
    }
  };

  const handleSaveAttendance = async () => {
    if (!selectedSession) return;
    setIsSaving(true);
    try {
      const records = Object.entries(attendance).map(([student_id, status]) => ({
        student_id,
        status,
      }));
      await api.post('/attendance/batch', {
        session_id: selectedSession.id,
        records,
      });
      setIsModalOpen(false);
      alert('✅ Davomat muvaffaqiyatli saqlandi!');
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Davomatni saqlashda xatolik');
    } finally {
      setIsSaving(false);
    }
  };

  // Weekly preview: next 7 days
  const getWeekSessions = () => {
    const now = new Date();
    const days = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      return d;
    });
    return days.map(day => {
      const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0);
      const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59);
      const sessions = allSessions.filter(s => {
        const start = new Date(s.start_time);
        return !s.is_canceled && start >= dayStart && start <= dayEnd;
      });
      return { day, sessions };
    });
  };

  const DAY_LABELS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
  const weekData = getWeekSessions();

  const statCards = [
    { title: "Mening guruhlarim", value: myGroups.length, icon: Users, color: "bg-blue-50 text-blue-600" },
    { title: "Jami o'quvchilarim", value: totalStudents, icon: BookOpen, color: "bg-emerald-50 text-emerald-600" },
    { title: "Bugungi darslar", value: todaySessions.length, icon: Calendar, color: "bg-orange-50 text-[#ec5b13]" },
    { title: "Bu oylik soatlar", value: `${monthlyHours}h`, icon: Clock, color: "bg-purple-50 text-purple-600" },
  ];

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
        <p className="font-bold">O'qituvchi profili topilmadi</p>
        <p className="text-sm mt-1">Admin siz uchun o'qituvchi profili yaratishi kerak</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black text-slate-900">
            Xush kelibsiz, {teacher.name}!
          </h1>
          <p className="text-slate-500 mt-1">
            {teacher.specialty || "O'qituvchi"} •{' '}
            Bugun: {new Date().toLocaleDateString('uz-UZ', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        <button
          onClick={fetchAll}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Yangilash
        </button>
      </div>

      {/* Analytics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, idx) => (
          <div key={idx} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex items-center gap-4">
            <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0", stat.color)}>
              <stat.icon size={28} />
            </div>
            <div>
              <p className="text-slate-500 text-sm font-medium">{stat.title}</p>
              <h3 className="text-2xl font-black text-slate-900">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Today's Classes */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Bugungi darslar</h2>
          {todaySessions.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
              <Calendar size={48} className="mx-auto mb-4 text-slate-200" />
              <p className="font-bold text-slate-500">Bugun dars yo'q</p>
            </div>
          ) : (
            todaySessions
              .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
              .map(session => {
                const startTime = new Date(session.start_time);
                const endTime = new Date(session.end_time);
                const now = new Date();
                const isOngoing = now >= startTime && now <= endTime;
                const isPast = now > endTime;

                return (
                  <div key={session.id}
                    className={cn(
                      "bg-white rounded-2xl p-6 shadow-sm border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4",
                      isOngoing ? "border-[#ec5b13] ring-1 ring-[#ec5b13]/20" : "border-slate-200"
                    )}>
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "w-16 h-16 rounded-2xl flex flex-col items-center justify-center flex-shrink-0",
                        isOngoing ? "bg-[#ec5b13] text-white" : "bg-orange-50 text-[#ec5b13]"
                      )}>
                        <span className="text-xs font-black">
                          {startTime.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-bold text-slate-900">
                            {session.title || getGroupName(session.group_id)}
                          </h3>
                          {isOngoing && (
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs font-black rounded-lg animate-pulse">
                              JONLI
                            </span>
                          )}
                          {isPast && (
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-xs font-bold rounded-lg">
                              Tugagan
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 text-sm text-slate-500 mt-1">
                          <span>{getGroupName(session.group_id)}</span>
                          <span>
                            {startTime.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} —{' '}
                            {endTime.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleStartClass(session)}
                      disabled={isPast}
                      className={cn(
                        "w-full sm:w-auto px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all",
                        isPast
                          ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                          : "bg-[#ec5b13] hover:bg-orange-600 text-white shadow-lg shadow-orange-200"
                      )}
                    >
                      <Play size={18} />
                      {isPast ? 'Tugagan' : 'Darsni boshlash'}
                    </button>
                  </div>
                );
              })
          )}
        </div>

        {/* Weekly Preview */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Haftalik jadval</h2>
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <div className="space-y-3">
              {weekData.map(({ day, sessions }, idx) => {
                const isToday = day.toDateString() === new Date().toDateString();
                const dayLabel = DAY_LABELS[day.getDay() === 0 ? 6 : day.getDay() - 1];
                return (
                  <div key={idx} className="flex items-start gap-3">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex flex-col items-center justify-center flex-shrink-0 text-xs font-black",
                      isToday ? "bg-[#ec5b13] text-white" : "bg-slate-100 text-slate-600"
                    )}>
                      <span>{dayLabel}</span>
                      <span className="text-[10px]">{day.getDate()}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      {sessions.length === 0 ? (
                        <span className="text-slate-400 text-sm">Dars yo'q</span>
                      ) : (
                        <div className="space-y-1">
                          {sessions.map(s => (
                            <div key={s.id} className="bg-orange-50 text-[#ec5b13] px-3 py-1.5 rounded-xl text-xs font-bold truncate">
                              {new Date(s.start_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} — {getGroupName(s.group_id)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Attendance Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`${selectedSession ? getGroupName(selectedSession.group_id) : ''} — Davomat`}
        footer={
          <>
            <button
              onClick={() => setIsModalOpen(false)}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600"
            >
              Bekor qilish
            </button>
            <button
              onClick={handleSaveAttendance}
              disabled={isSaving}
              className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 size={18} />
              {isSaving ? 'Saqlanmoqda...' : 'Davomatni saqlash'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {selectedSession && (
            <div className="bg-orange-50 p-4 rounded-2xl flex items-center justify-between text-[#ec5b13] font-bold">
              <span>
                {new Date(selectedSession.start_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} —{' '}
                {new Date(selectedSession.end_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
              </span>
              <span>{sessionStudents.length} ta o'quvchi</span>
            </div>
          )}

          {/* Quick actions */}
          <div className="flex gap-2">
            <button
              onClick={() => {
                const all: Record<string, AttendanceStatus> = {};
                sessionStudents.forEach(s => { all[s.id] = 'PRESENT'; });
                setAttendance(all);
              }}
              className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold hover:bg-emerald-100"
            >
              Hammasi keldi
            </button>
            <button
              onClick={() => {
                const all: Record<string, AttendanceStatus> = {};
                sessionStudents.forEach(s => { all[s.id] = 'ABSENT'; });
                setAttendance(all);
              }}
              className="px-3 py-1.5 bg-rose-50 text-rose-700 rounded-xl text-xs font-bold hover:bg-rose-100"
            >
              Hammasi kelmadi
            </button>
          </div>

          {sessionStudents.length === 0 ? (
            <p className="text-center text-slate-400 py-8">O'quvchilar topilmadi</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {sessionStudents.map(student => (
                <div key={student.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
                  <div className="flex items-center gap-3">
                    <div className="size-9 rounded-xl bg-slate-200 overflow-hidden flex-shrink-0">
                      <img
                        src={student.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${student.name}`}
                        alt={student.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="font-bold text-slate-900 text-sm">{student.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as AttendanceStatus[]).map(status => (
                      <button
                        key={status}
                        onClick={() => setAttendance(prev => ({ ...prev, [student.id]: status }))}
                        className={cn(
                          "px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all border",
                          attendance[student.id] === status
                            ? STATUS_COLORS[status] + ' border-current'
                            : 'bg-white text-slate-400 border-slate-200 hover:border-slate-300'
                        )}
                      >
                        {STATUS_LABELS[status]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
