import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Clock, Play, RefreshCw, MapPin } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import { Modal } from '../components/Modal';

interface Teacher { id: string; user_id: string; name: string; }
interface Group { id: string; name: string; }
interface Room { id: string; name: string; }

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
  recurrence_end_date?: string | null;
}

interface Student { id: string; name: string; avatar_url: string | null; }
type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'Keldi', ABSENT: 'Kelmadi', LATE: 'Kechikdi', EXCUSED: 'Sababli',
};
const STATUS_COLORS: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-100 text-emerald-700',
  ABSENT: 'bg-rose-100 text-rose-700',
  LATE: 'bg-amber-100 text-amber-700',
  EXCUSED: 'bg-blue-100 text-blue-700',
};

const DAYS_UZ = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

// Backend recurrence_days format: "MON,WED,FRI"
// JS getDay(): 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
const DAY_MAP: Record<string, number> = {
  MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 0,
};

/**
 * Check if a session should appear on a given date.
 * Handles both one-time and recurring sessions.
 */
function sessionOccursOnDate(session: ScheduleSession, date: Date): boolean {
  if (session.is_canceled) return false;

  const sessionStart = new Date(session.start_time);

  if (!session.is_recurring || !session.recurrence_days) {
    // One-time session — check if same calendar date
    return (
      sessionStart.getFullYear() === date.getFullYear() &&
      sessionStart.getMonth() === date.getMonth() &&
      sessionStart.getDate() === date.getDate()
    );
  }

  // Recurring session
  // 1. Must not be before the session start date
  const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const startOnly = new Date(sessionStart.getFullYear(), sessionStart.getMonth(), sessionStart.getDate());
  if (dateOnly < startOnly) return false;

  // 2. Must not be after recurrence_end_date (if set)
  if (session.recurrence_end_date) {
    const endDate = new Date(session.recurrence_end_date);
    const endOnly = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    if (dateOnly > endOnly) return false;
  }

  // 3. Check if the day of week matches recurrence_days
  const days = session.recurrence_days.split(',').map(d => d.trim().toUpperCase());
  const dateJsDay = date.getDay(); // 0=Sun ... 6=Sat
  return days.some(d => DAY_MAP[d] === dateJsDay);
}

/**
 * Build a "virtual" session for display on a specific date.
 * Keeps the same id/group/room but adjusts the times to the target date.
 */
function buildSessionForDate(session: ScheduleSession, date: Date): ScheduleSession {
  const original = new Date(session.start_time);
  const originalEnd = new Date(session.end_time);
  const duration = originalEnd.getTime() - original.getTime();

  const newStart = new Date(
    date.getFullYear(), date.getMonth(), date.getDate(),
    original.getHours(), original.getMinutes(), 0
  );
  const newEnd = new Date(newStart.getTime() + duration);

  return {
    ...session,
    start_time: newStart.toISOString(),
    end_time: newEnd.toISOString(),
    // Use composite id so recurring instances are unique per day
    id: `${session.id}_${date.toISOString().split('T')[0]}`,
  };
}

export function TeacherSchedule() {
  const { user } = useAuth();
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);

  // Attendance modal
  const [isAttendanceOpen, setIsAttendanceOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<ScheduleSession | null>(null);
  const [sessionStudents, setSessionStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    fetchData();
  }, [user?.id]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const teachersRes = await api.get('/teachers');
      const myTeacher: Teacher = teachersRes.data.find((t: Teacher) => t.user_id === user?.id);
      if (!myTeacher) { setLoading(false); return; }
      setTeacher(myTeacher);

      const [scheduleRes, groupsRes, roomsRes] = await Promise.all([
        api.get('/schedule', { params: { teacher_id: myTeacher.id } }),
        api.get('/groups', { params: { teacher_id: myTeacher.id } }),
        api.get('/rooms'),
      ]);

      setSessions(scheduleRes.data);
      setGroups(groupsRes.data);
      setRooms(roomsRes.data);
    } catch (err) {
      console.error('Jadval yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  };

  const getGroupName = (id: string) => groups.find(g => g.id === id)?.name || '—';
  const getRoomName = (id: string | null) => id ? (rooms.find(r => r.id === id)?.name || '—') : '—';

  // Get week dates
  const getWeekDates = () => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  };

  const weekDates = getWeekDates();

  // ─── KEY FIX: Get sessions for a day, including recurring ones ───────────
  const getSessionsForDay = (date: Date): ScheduleSession[] => {
    const result: ScheduleSession[] = [];
    for (const session of sessions) {
      if (sessionOccursOnDate(session, date)) {
        result.push(buildSessionForDate(session, date));
      }
    }
    return result.sort(
      (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
    );
  };

  // Get the real session id (strip date suffix for recurring)
  const getRealSessionId = (session: ScheduleSession): string => {
    // Remove the _YYYY-MM-DD suffix if present
    return session.id.includes('_') && session.id.split('_')[0].length === 36
      ? session.id.split('_')[0]
      : session.id;
  };

  const handleOpenAttendance = async (session: ScheduleSession) => {
    setSelectedSession(session);
    setIsAttendanceOpen(true);
    try {
      const res = await api.get(`/groups/${session.group_id}/students`);
      setSessionStudents(res.data);
      const init: Record<string, AttendanceStatus> = {};
      res.data.forEach((s: Student) => { init[s.id] = 'PRESENT'; });
      setAttendance(init);
    } catch (err) {
      console.error("O'quvchilarni yuklashda xatolik:", err);
    }
  };

  const handleSaveAttendance = async () => {
    if (!selectedSession) return;
    setIsSaving(true);
    try {
      // Use the real session id (not the virtual composite one)
      const realId = getRealSessionId(selectedSession);
      await api.post('/attendance/batch', {
        session_id: realId,
        records: Object.entries(attendance).map(([student_id, status]) => ({
          student_id, status,
        })),
      });
      setIsAttendanceOpen(false);
      alert('✅ Davomat saqlandi!');
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Xatolik yuz berdi');
    } finally {
      setIsSaving(false);
    }
  };

  // Count this week's sessions
  const thisWeekCount = weekDates.reduce(
    (sum, date) => sum + getSessionsForDay(date).length, 0
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#ec5b13]"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900">Dars jadvali</h1>
          <p className="text-slate-500 mt-1">
            Haftalik darslar • Bu hafta: {thisWeekCount} ta dars
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={fetchData} className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-50">
            <RefreshCw size={18} />
          </button>
          <div className="flex items-center bg-white rounded-xl border border-slate-200 shadow-sm">
            <button onClick={() => setWeekOffset(p => p - 1)} className="p-2.5 hover:bg-slate-50 rounded-l-xl">
              <ChevronLeft size={20} className="text-slate-600" />
            </button>
            <span className="px-4 font-bold text-slate-900 text-sm min-w-[160px] text-center">
              {weekDates[0].toLocaleDateString('uz-UZ', { month: 'short', day: 'numeric' })} —{' '}
              {weekDates[6].toLocaleDateString('uz-UZ', { month: 'short', day: 'numeric' })}
            </span>
            <button onClick={() => setWeekOffset(p => p + 1)} className="p-2.5 hover:bg-slate-50 rounded-r-xl">
              <ChevronRight size={20} className="text-slate-600" />
            </button>
          </div>
          <button onClick={() => setWeekOffset(0)}
            className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50">
            Bu hafta
          </button>
        </div>
      </div>

      {/* Week Grid */}
      <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
        {weekDates.map((date, idx) => {
          const isToday = date.toDateString() === new Date().toDateString();
          const daySessions = getSessionsForDay(date);

          return (
            <div key={idx} className={cn(
              "bg-white rounded-2xl border overflow-hidden",
              isToday ? "border-[#ec5b13] ring-1 ring-[#ec5b13]/20" : "border-slate-200"
            )}>
              {/* Day header */}
              <div className={cn(
                "p-3 text-center border-b",
                isToday ? "bg-[#ec5b13] border-[#ec5b13]" : "bg-slate-50 border-slate-200"
              )}>
                <p className={cn("text-xs font-black uppercase tracking-wider",
                  isToday ? "text-white/80" : "text-slate-400")}>
                  {DAYS_UZ[idx].substring(0, 3)}
                </p>
                <p className={cn("text-xl font-black mt-0.5",
                  isToday ? "text-white" : "text-slate-900")}>
                  {date.getDate()}
                </p>
                {daySessions.length > 0 && (
                  <p className={cn("text-[10px] font-black mt-0.5",
                    isToday ? "text-white/70" : "text-[#ec5b13]")}>
                    {daySessions.length} ta dars
                  </p>
                )}
              </div>

              {/* Sessions */}
              <div className="p-2 space-y-2 min-h-[100px]">
                {daySessions.length === 0 ? (
                  <div className="text-center py-4 text-slate-300 text-xs font-bold">Dars yo'q</div>
                ) : (
                  daySessions.map(session => {
                    const now = new Date();
                    const start = new Date(session.start_time);
                    const end = new Date(session.end_time);
                    const isOngoing = now >= start && now <= end;
                    const isPast = now > end;

                    return (
                      <div
                        key={session.id}
                        className={cn(
                          "rounded-xl p-2.5 border-l-4 cursor-pointer hover:opacity-90 transition-all",
                          isOngoing ? "bg-orange-50 border-[#ec5b13]" :
                          isPast ? "bg-slate-50 border-slate-300 opacity-60" :
                          "bg-blue-50 border-blue-400"
                        )}
                        onClick={() => !isPast && handleOpenAttendance(session)}
                        title={isPast ? 'Tugagan' : 'Davomat olish uchun bosing'}
                      >
                        <p className={cn("text-xs font-black truncate",
                          isOngoing ? "text-[#ec5b13]" : isPast ? "text-slate-400" : "text-blue-800")}>
                          {session.title || getGroupName(session.group_id)}
                        </p>
                        <p className={cn("text-[10px] font-bold mt-0.5",
                          isOngoing ? "text-orange-400" : isPast ? "text-slate-400" : "text-blue-600")}>
                          {start.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} —{' '}
                          {end.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                        {getRoomName(session.room_id) !== '—' && (
                          <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin size={8} />
                            {getRoomName(session.room_id)}
                          </p>
                        )}
                        {session.is_recurring && (
                          <p className="text-[9px] text-slate-400 mt-0.5">🔄 Takroriy</p>
                        )}
                        {isOngoing && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 bg-[#ec5b13] text-white text-[9px] font-black rounded-md animate-pulse">
                            JONLI
                          </span>
                        )}
                        {!isPast && (
                          <button
                            onClick={e => { e.stopPropagation(); handleOpenAttendance(session); }}
                            className="mt-2 w-full flex items-center justify-center gap-1 py-1 bg-white/70 hover:bg-white rounded-lg text-[10px] font-bold text-slate-600"
                          >
                            <Play size={10} />
                            Davomat
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* List view */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-black text-slate-900">
            Bu hafta jami: {thisWeekCount} ta dars
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {thisWeekCount === 0 ? (
            <p className="text-center py-8 text-slate-400">Bu hafta darslar topilmadi</p>
          ) : (
            weekDates.flatMap(date =>
              getSessionsForDay(date).map(session => ({ session, date }))
            ).map(({ session, date }) => {
              const isPast = new Date() > new Date(session.end_time);
              return (
                <div key={session.id} className="flex items-center justify-between px-6 py-4 hover:bg-slate-50">
                  <div className="flex items-center gap-4">
                    <div className="text-center w-12 flex-shrink-0">
                      <p className="text-xs font-black text-slate-400 uppercase">
                        {DAYS_UZ[date.getDay() === 0 ? 6 : date.getDay() - 1].substring(0, 3)}
                      </p>
                      <p className="text-lg font-black text-slate-900">{date.getDate()}</p>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-slate-900">
                          {session.title || getGroupName(session.group_id)}
                        </p>
                        {session.is_recurring && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded font-bold">
                            🔄 Takroriy
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-500">
                        {new Date(session.start_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} —{' '}
                        {new Date(session.end_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                        {getRoomName(session.room_id) !== '—' && ` • ${getRoomName(session.room_id)}`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleOpenAttendance(session)}
                    disabled={isPast}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all flex-shrink-0",
                      isPast
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                        : "bg-[#ec5b13] text-white hover:bg-orange-600"
                    )}
                  >
                    <Play size={14} />
                    Davomat
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Attendance Modal */}
      <Modal
        isOpen={isAttendanceOpen}
        onClose={() => setIsAttendanceOpen(false)}
        title={selectedSession ? `${getGroupName(selectedSession.group_id)} — Davomat` : 'Davomat'}
        footer={
          <>
            <button onClick={() => setIsAttendanceOpen(false)}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">
              Bekor qilish
            </button>
            <button onClick={handleSaveAttendance} disabled={isSaving}
              className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600 disabled:opacity-50">
              {isSaving ? 'Saqlanmoqda...' : 'Saqlash'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {selectedSession && (
            <div className="bg-orange-50 p-3 rounded-xl flex justify-between text-sm font-bold text-[#ec5b13]">
              <span>
                {new Date(selectedSession.start_time).toLocaleDateString('uz-UZ')} —{' '}
                {new Date(selectedSession.start_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
              </span>
              <span>{sessionStudents.length} ta o'quvchi</span>
            </div>
          )}
          <div className="flex gap-2 mb-2">
            <button
              onClick={() => { const a: Record<string, AttendanceStatus> = {}; sessionStudents.forEach(s => { a[s.id] = 'PRESENT'; }); setAttendance(a); }}
              className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold">
              Hammasi keldi
            </button>
            <button
              onClick={() => { const a: Record<string, AttendanceStatus> = {}; sessionStudents.forEach(s => { a[s.id] = 'ABSENT'; }); setAttendance(a); }}
              className="px-3 py-1.5 bg-rose-50 text-rose-700 rounded-xl text-xs font-bold">
              Hammasi kelmadi
            </button>
          </div>
          {sessionStudents.length === 0 ? (
            <p className="text-center text-slate-400 py-6">O'quvchilar topilmadi</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {sessionStudents.map(student => (
                <div key={student.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                  <div className="flex items-center gap-3">
                    <img
                      src={student.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${student.name}`}
                      alt={student.name}
                      className="size-9 rounded-lg object-cover"
                    />
                    <span className="font-bold text-sm text-slate-900">{student.name}</span>
                  </div>
                  <div className="flex gap-1">
                    {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as AttendanceStatus[]).map(s => (
                      <button key={s}
                        onClick={() => setAttendance(p => ({ ...p, [student.id]: s }))}
                        className={cn(
                          "px-2 py-1 rounded-lg text-xs font-bold border transition-all",
                          attendance[student.id] === s
                            ? STATUS_COLORS[s] + ' border-current'
                            : 'bg-white text-slate-400 border-slate-200'
                        )}>
                        {STATUS_LABELS[s]}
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