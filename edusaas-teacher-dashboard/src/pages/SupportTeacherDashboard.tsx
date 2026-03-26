import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import {
  CheckCircle, XCircle, Clock, Calendar as CalendarIcon,
  Users, CheckSquare, ArrowUpDown, ArrowUp, ArrowDown, RefreshCw
} from 'lucide-react';
import { cn } from '../lib/utils';

interface Teacher { id: string; user_id: string; name: string; teacher_type: string; }
interface Student { id: string; name: string; }

interface Booking {
  id: string;
  student_id: string;
  support_teacher_id: string;
  scheduled_at: string;
  duration_minutes: number;
  notes: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELED';
}

const STATUS_LABELS = {
  PENDING: 'Kutilmoqda',
  CONFIRMED: 'Tasdiqlangan',
  COMPLETED: 'Yakunlangan',
  CANCELED: 'Bekor qilindi',
};

const STATUS_COLORS = {
  PENDING: 'bg-amber-50 text-amber-700',
  CONFIRMED: 'bg-blue-50 text-blue-700',
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  CANCELED: 'bg-rose-50 text-rose-700',
};

type SortKey = 'scheduled_at' | 'status';

export function SupportTeacherDashboard() {
  const { user } = useAuth();
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [filter, setFilter] = useState<string>('ALL');
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: 'asc' | 'desc' } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    fetchAll();
  }, [user?.id]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      // 1. Find support teacher record
      const teachersRes = await api.get('/support-teachers');
      const myTeacher: Teacher = teachersRes.data.find((t: Teacher) => t.user_id === user?.id);

      if (!myTeacher) {
        // Try main teachers list too
        const allTeachersRes = await api.get('/teachers');
        const found = allTeachersRes.data.find((t: Teacher) => t.user_id === user?.id);
        if (!found) { setLoading(false); return; }
        setTeacher(found);

        // Fetch bookings for this teacher
        const bookingsRes = await api.get('/support-bookings', {
          params: { teacher_id: found.id },
        });
        setBookings(bookingsRes.data);
      } else {
        setTeacher(myTeacher);
        const bookingsRes = await api.get('/support-bookings', {
          params: { teacher_id: myTeacher.id },
        });
        setBookings(bookingsRes.data);
      }

      // 2. Load students for name lookup
      const studentsRes = await api.get('/students');
      setStudents(studentsRes.data);
    } catch (err) {
      console.error('Dashboard yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  };

  const getStudentName = (id: string) =>
    students.find(s => s.id === id)?.name || id.substring(0, 8) + '...';

  const updateStatus = async (id: string, status: string) => {
    try {
      const res = await api.put(`/support-bookings/${id}/status`, { status });
      setBookings(prev => prev.map(b => b.id === id ? res.data : b));
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Statusni yangilashda xatolik');
    }
  };

  const today = new Date().toISOString().split('T')[0];

  const stats = {
    total: bookings.length,
    today: bookings.filter(b => b.scheduled_at.startsWith(today)).length,
    confirmed: bookings.filter(b => b.status === 'CONFIRMED').length,
    completed: bookings.filter(b => b.status === 'COMPLETED').length,
  };

  const filteredBookings = bookings.filter(b =>
    filter === 'ALL' || b.status === filter
  );

  const sortedBookings = React.useMemo(() => {
    const items = [...filteredBookings];
    if (!sortConfig) return items.sort((a, b) =>
      new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime()
    );
    return items.sort((a, b) => {
      const valA = a[sortConfig.key];
      const valB = b[sortConfig.key];
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      return valA < valB ? -dir : valA > valB ? dir : 0;
    });
  }, [filteredBookings, sortConfig]);

  const requestSort = (key: SortKey) => {
    setSortConfig(prev =>
      prev?.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    );
  };

  const SortIcon = ({ key }: { key: SortKey }) => {
    if (!sortConfig || sortConfig.key !== key)
      return <ArrowUpDown size={14} className="ml-1 inline text-slate-400" />;
    return sortConfig.direction === 'asc'
      ? <ArrowUp size={14} className="ml-1 inline text-[#ec5b13]" />
      : <ArrowDown size={14} className="ml-1 inline text-[#ec5b13]" />;
  };

  const statCards = [
    { title: "Jami so'rovlar", value: stats.total, icon: Users, color: "bg-blue-50 text-blue-600" },
    { title: "Bugungi", value: stats.today, icon: CalendarIcon, color: "bg-orange-50 text-[#ec5b13]" },
    { title: "Tasdiqlangan", value: stats.confirmed, icon: CheckSquare, color: "bg-purple-50 text-purple-600" },
    { title: "Yakunlangan", value: stats.completed, icon: CheckCircle, color: "bg-emerald-50 text-emerald-600" },
  ];

  if (loading) {
    return <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#ec5b13]"></div>
    </div>;
  }

  if (!teacher) {
    return (
      <div className="text-center py-20 text-slate-400">
        <p className="font-bold">Support o'qituvchi profili topilmadi</p>
        <p className="text-sm mt-1">Admin sizni support teacher sifatida qo'shishi kerak</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black text-slate-900">Support Dashboard</h1>
          <p className="text-slate-500 mt-1">
            {teacher.name} — O'quvchilar bilan yakkama-yakka darslar
          </p>
        </div>
        <button onClick={fetchAll}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50">
          <RefreshCw size={16} />
          Yangilash
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, idx) => (
          <div key={idx} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex items-center gap-4">
            <div className={cn("size-14 rounded-2xl flex items-center justify-center flex-shrink-0", stat.color)}>
              <stat.icon size={28} />
            </div>
            <div>
              <p className="text-slate-500 text-sm font-medium">{stat.title}</p>
              <h3 className="text-2xl font-black text-slate-900">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      {/* Bookings Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">Bandlovlar ro'yxati</h2>
          <div className="flex items-center gap-2 overflow-x-auto">
            {['ALL', 'PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELED'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={cn(
                  "px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-colors",
                  filter === f ? "bg-[#ec5b13] text-white" : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                )}>
                {f === 'ALL' ? 'Barchasi' : STATUS_LABELS[f as keyof typeof STATUS_LABELS]}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-sm">
                <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-wider">O'quvchi</th>
                <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-wider cursor-pointer hover:bg-slate-100"
                  onClick={() => requestSort('scheduled_at')}>
                  Sana va Vaqt <SortIcon key="scheduled_at" />
                </th>
                <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-wider">Davomiyligi</th>
                <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-wider">Izoh</th>
                <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-wider cursor-pointer hover:bg-slate-100"
                  onClick={() => requestSort('status')}>
                  Status <SortIcon key="status" />
                </th>
                <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-wider text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedBookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-400">
                    <CalendarIcon size={32} className="mx-auto mb-2 opacity-30" />
                    <p className="font-bold">Bandlovlar topilmadi</p>
                  </td>
                </tr>
              ) : sortedBookings.map(booking => (
                <tr key={booking.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 font-bold text-slate-900">
                    {getStudentName(booking.student_id)}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-slate-600 text-sm">
                      <CalendarIcon size={14} className="text-slate-400" />
                      <span>{new Date(booking.scheduled_at).toLocaleDateString('uz-UZ')}</span>
                      <Clock size={14} className="text-slate-400 ml-1" />
                      <span>{new Date(booking.scheduled_at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600 text-sm font-medium">
                    {booking.duration_minutes} daqiqa
                  </td>
                  <td className="px-6 py-4 text-slate-500 text-sm max-w-xs truncate">
                    {booking.notes || '—'}
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn("px-3 py-1 rounded-lg text-xs font-bold", STATUS_COLORS[booking.status])}>
                      {STATUS_LABELS[booking.status]}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {booking.status === 'PENDING' && (
                        <>
                          <button onClick={() => updateStatus(booking.id, 'CONFIRMED')}
                            className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors" title="Tasdiqlash">
                            <CheckCircle size={18} />
                          </button>
                          <button onClick={() => updateStatus(booking.id, 'CANCELED')}
                            className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors" title="Rad etish">
                            <XCircle size={18} />
                          </button>
                        </>
                      )}
                      {booking.status === 'CONFIRMED' && (
                        <button onClick={() => updateStatus(booking.id, 'COMPLETED')}
                          className="px-4 py-2 bg-[#ec5b13] hover:bg-orange-600 text-white text-sm font-bold rounded-xl transition-colors">
                          Yakunlash
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
