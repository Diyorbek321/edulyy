import React, { useState, useEffect } from 'react';
import { Search, Save, CalendarCheck } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import type { Group, ScheduleSession, Student, AttendanceLog as AttendanceRecord, AttendanceStatus } from '@/src/types';
import { api } from '@/src/lib/api';

export const Attendance = () => {
  const [groups, setGroups] = useState<Group[]>([]);
  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [existingAttendance, setExistingAttendance] = useState<AttendanceRecord[]>([]);

  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // attendance map: student_id -> status
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceStatus>>({});

  const statusOptions: { value: AttendanceStatus; label: string; color: string }[] = [
    { value: 'PRESENT', label: 'Keldi', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { value: 'ABSENT', label: 'Kelmadi', color: 'bg-rose-50 text-rose-700 border-rose-200' },
    { value: 'LATE', label: 'Kechikdi', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    { value: 'EXCUSED', label: 'Sababli', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  ];

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const res = await api.get('/groups');
        setGroups(res.data);
      } catch (err) {
        console.error('Guruhlarni yuklashda xatolik');
      }
    };
    fetchGroups();
  }, []);

  // When group selected, fetch its sessions
  useEffect(() => {
    if (!selectedGroupId) {
      setSessions([]);
      setSelectedSessionId('');
      return;
    }
    const fetchSessions = async () => {
      try {
        const res = await api.get('/schedule', { params: { group_id: selectedGroupId } });
        setSessions(res.data);
      } catch (err) {
        console.error('Darslarni yuklashda xatolik');
      }
    };
    fetchSessions();
  }, [selectedGroupId]);

  // When session selected, fetch students + existing attendance
  useEffect(() => {
    if (!selectedSessionId || !selectedGroupId) return;
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [studentsRes, attendanceRes] = await Promise.all([
          api.get(`/groups/${selectedGroupId}/students`),
          api.get('/attendance', { params: { session_id: selectedSessionId } }),
        ]);
        const studentList: Student[] = studentsRes.data;
        const attendanceList: AttendanceRecord[] = attendanceRes.data;

        setStudents(studentList);
        setExistingAttendance(attendanceList);

        // Build attendance map — default to PRESENT for new students
        const map: Record<string, AttendanceStatus> = {};
        studentList.forEach(s => {
          const existing = attendanceList.find(a => a.student_id === s.id);
          map[s.id] = existing ? existing.status : 'PRESENT';
        });
        setAttendanceMap(map);
      } catch (err) {
        console.error('Yuklashda xatolik');
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [selectedSessionId]);

  const handleSave = async () => {
    if (!selectedSessionId) return;
    setIsSaving(true);
    try {
      const records = students.map(s => ({
        student_id: s.id,
        status: attendanceMap[s.id] || 'PRESENT',
      }));
      await api.post('/attendance/batch', {
        session_id: selectedSessionId,
        records,
      });
      alert("Davomat muvaffaqiyatli saqlandi!");
    } catch (err: any) {
      alert(err.response?.data?.detail || "Saqlashda xatolik");
    } finally {
      setIsSaving(false);
    }
  };

  const getSessionLabel = (session: ScheduleSession) => {
    const start = new Date(session.start_time);
    return `${start.toLocaleDateString('uz-UZ')} ${start.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} — ${session.title || 'Dars'}`;
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-slate-900">Davomat</h2>
          <p className="text-sm text-slate-500 mt-1">Guruh davomatini belgilash</p>
        </div>

        {/* Step 1: Select Group */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-black text-slate-900">1. Guruh va darsni tanlang</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Guruh</label>
              <select
                value={selectedGroupId}
                onChange={e => setSelectedGroupId(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer"
              >
                <option value="">Guruhni tanlang</option>
                {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Dars</label>
              <select
                value={selectedSessionId}
                onChange={e => setSelectedSessionId(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer"
                disabled={!selectedGroupId}
              >
                <option value="">Darsni tanlang</option>
                {sessions.map(s => <option key={s.id} value={s.id}>{getSessionLabel(s)}</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* Step 2: Mark Attendance */}
        {selectedSessionId && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-black text-slate-900">2. Davomatni belgilang</h3>
              <div className="flex gap-3 text-xs font-bold text-slate-500">
                <span className="text-emerald-600">{Object.values(attendanceMap).filter(s => s === 'PRESENT').length} keldi</span>
                <span className="text-rose-600">{Object.values(attendanceMap).filter(s => s === 'ABSENT').length} kelmadi</span>
                <span className="text-amber-600">{Object.values(attendanceMap).filter(s => s === 'LATE').length} kechikdi</span>
              </div>
            </div>

            {isLoading ? (
              <div className="text-center py-12 text-slate-400">Yuklanmoqda...</div>
            ) : students.length === 0 ? (
              <div className="text-center py-12 text-slate-400">Bu guruhda o'quvchilar topilmadi</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {students.map((student, index) => (
                  <div key={student.id} className="flex items-center justify-between px-6 py-4 hover:bg-slate-50">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-slate-400 w-6">{index + 1}</span>
                      <div className="size-10 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center">
                        {student.avatar_url ? (
                          <img src={student.avatar_url} alt={student.name} className="w-full h-full object-cover" />
                        ) : (
                          <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${student.name}`} alt={student.name} className="w-full h-full" />
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{student.name}</p>
                        <p className="text-xs text-slate-400">{student.phone || '—'}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {statusOptions.map(opt => (
                        <button
                          key={opt.value}
                          onClick={() => setAttendanceMap(prev => ({ ...prev, [student.id]: opt.value }))}
                          className={cn(
                            "px-3 py-1.5 rounded-xl text-xs font-bold border transition-all",
                            attendanceMap[student.id] === opt.value
                              ? opt.color + " border-current"
                              : "bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300"
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-6 bg-slate-50 flex justify-end">
              <button
                onClick={handleSave}
                disabled={isSaving || students.length === 0}
                className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-8 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200 disabled:opacity-50"
              >
                <Save size={18} />
                {isSaving ? 'Saqlanmoqda...' : 'Davomatni saqlash'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
