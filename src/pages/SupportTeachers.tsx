import React, { useState, useEffect } from 'react';
import {
  Plus, Search, Calendar, Clock, User, BookOpen,
  Edit2, Trash2, CheckCircle2, XCircle, Phone, Lock
} from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Modal } from '@/src/components/Modal';
import { api } from '@/src/lib/api';
import type { Teacher, SupportBooking, Student, BookingStatus } from '@/src/types';
import { BOOKING_STATUS_LABELS } from '@/src/types';

export const SupportTeachers = () => {
  const [activeTab, setActiveTab] = useState("O'qituvchilar");
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [bookings, setBookings] = useState<SupportBooking[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isTeacherModalOpen, setIsTeacherModalOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);

  // Teacher form — matches backend POST /support-teachers
  const [teacherForm, setTeacherForm] = useState({
    email: '',
    password: '',
    name: '',
    specialty: '',
    phone: '',
    base_salary: 0,
    hourly_rate: 0,
  });

  // Booking form — matches backend POST /support-bookings
  const [bookingForm, setBookingForm] = useState({
    student_id: '',
    support_teacher_id: '',
    scheduled_at: '',
    scheduled_time: '',
    duration_minutes: 30,
    notes: '',
  });

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [teachersRes, bookingsRes, studentsRes] = await Promise.all([
        api.get('/support-teachers'),
        api.get('/support-bookings'),
        api.get('/students'),
      ]);
      setTeachers(teachersRes.data);
      setBookings(bookingsRes.data);
      setStudents(studentsRes.data);
    } catch (err) {
      console.error('Yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const getStudentName = (id: string) => students.find(s => s.id === id)?.name || '—';
  const getTeacherName = (id: string) => teachers.find(t => t.id === id)?.name || '—';

  const handleAddTeacher = () => {
    setEditingTeacher(null);
    setTeacherForm({ email: '', password: '', name: '', specialty: '', phone: '', base_salary: 0, hourly_rate: 0 });
    setIsTeacherModalOpen(true);
  };

  const handleEditTeacher = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setTeacherForm({
      email: '', password: '',
      name: teacher.name,
      specialty: teacher.specialty || '',
      phone: teacher.phone || '',
      base_salary: teacher.base_salary || 0,
      hourly_rate: teacher.hourly_rate || 0,
    });
    setIsTeacherModalOpen(true);
  };

  const handleSaveTeacher = async () => {
    if (!teacherForm.name) { alert("Ism majburiy!"); return; }
    try {
      if (editingTeacher) {
        // PUT /support-teachers/:id
        const res = await api.put(`/support-teachers/${editingTeacher.id}`, {
          name: teacherForm.name,
          specialty: teacherForm.specialty || undefined,
          phone: teacherForm.phone || undefined,
          base_salary: teacherForm.base_salary,
          hourly_rate: teacherForm.hourly_rate,
        });
        setTeachers(prev => prev.map(t => t.id === editingTeacher.id ? res.data : t));
      } else {
        // POST /support-teachers — requires email + password
        if (!teacherForm.email || !teacherForm.password) {
          alert("Email va parol majburiy!");
          return;
        }
        const res = await api.post('/support-teachers', {
          email: teacherForm.email,
          password: teacherForm.password,
          name: teacherForm.name,
          specialty: teacherForm.specialty || undefined,
          phone: teacherForm.phone || undefined,
          teacher_type: 'SUPPORT',
          base_salary: teacherForm.base_salary,
          hourly_rate: teacherForm.hourly_rate,
        });
        setTeachers(prev => [...prev, res.data]);
      }
      setIsTeacherModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Saqlashda xatolik");
    }
  };

  const handleDeleteTeacher = async (id: string) => {
    if (!confirm("O'qituvchini o'chirmoqchimisiz?")) return;
    try {
      await api.delete(`/support-teachers/${id}`);
      setTeachers(prev => prev.filter(t => t.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.detail || "O'chirishda xatolik");
    }
  };

  const handleSaveBooking = async () => {
    if (!bookingForm.student_id || !bookingForm.support_teacher_id || !bookingForm.scheduled_at) {
      alert("O'quvchi, o'qituvchi va sana majburiy!");
      return;
    }
    try {
      // Combine date and time into ISO string
      const scheduledAt = bookingForm.scheduled_time
        ? `${bookingForm.scheduled_at}T${bookingForm.scheduled_time}:00`
        : `${bookingForm.scheduled_at}T09:00:00`;

      const res = await api.post('/support-bookings', {
        student_id: bookingForm.student_id,
        support_teacher_id: bookingForm.support_teacher_id,
        scheduled_at: scheduledAt,
        duration_minutes: bookingForm.duration_minutes,
        notes: bookingForm.notes || undefined,
      });
      setBookings(prev => [res.data, ...prev]);
      setIsBookingModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Bandlov yaratishda xatolik");
    }
  };

  const updateBookingStatus = async (id: string, status: BookingStatus) => {
    try {
      const res = await api.put(`/support-bookings/${id}/status`, { status });
      setBookings(prev => prev.map(b => b.id === id ? res.data : b));
    } catch (err: any) {
      alert(err.response?.data?.detail || "Statusni yangilashda xatolik");
    }
  };

  const getStatusColor = (status: BookingStatus) => {
    switch (status) {
      case 'CONFIRMED': return 'bg-emerald-100 text-emerald-700';
      case 'PENDING': return 'bg-amber-100 text-amber-700';
      case 'CANCELED': return 'bg-rose-100 text-rose-700';
      case 'COMPLETED': return 'bg-blue-100 text-blue-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Support O'qituvchilar</h2>
            <p className="text-sm text-slate-500 mt-1">Qo'shimcha yordam darslari va bandlovlarni boshqarish</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex bg-slate-100 p-1 rounded-2xl">
              <button
                onClick={() => setActiveTab("O'qituvchilar")}
                className={cn("px-6 py-2.5 rounded-xl text-sm font-bold transition-all",
                  activeTab === "O'qituvchilar" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500")}
              >
                O'qituvchilar
              </button>
              <button
                onClick={() => setActiveTab('Bandlovlar')}
                className={cn("px-6 py-2.5 rounded-xl text-sm font-bold transition-all",
                  activeTab === 'Bandlovlar' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500")}
              >
                Bandlovlar
              </button>
            </div>
            {activeTab === "O'qituvchilar" ? (
              <button onClick={handleAddTeacher}
                className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-orange-200 text-sm">
                <Plus size={18} />
                O'qituvchi qo'shish
              </button>
            ) : (
              <button onClick={() => {
                setBookingForm({ student_id: '', support_teacher_id: '', scheduled_at: '', scheduled_time: '', duration_minutes: 30, notes: '' });
                setIsBookingModalOpen(true);
              }}
                className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-orange-200 text-sm">
                <Plus size={18} />
                Bandlov yaratish
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-20 text-slate-400">Yuklanmoqda...</div>
        ) : activeTab === "O'qituvchilar" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {teachers.length === 0 ? (
              <div className="col-span-3 text-center py-20 text-slate-400">Support o'qituvchilar yo'q</div>
            ) : teachers.map((teacher) => (
              <div key={teacher.id} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl transition-all group">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-4">
                    <div className="size-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 font-black text-xl">
                      {teacher.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-slate-900">{teacher.name}</h3>
                      <p className="text-sm font-bold text-[#ec5b13] bg-orange-50 inline-block px-2 py-0.5 rounded-lg mt-1">
                        {teacher.specialty || 'Mutaxassislik kiritilmagan'}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => handleEditTeacher(teacher)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl">
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => handleDeleteTeacher(teacher.id)} className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="space-y-3 pt-4 border-t border-slate-100">
                  {teacher.phone && (
                    <div className="flex items-center gap-3 text-sm">
                      <div className="size-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400">
                        <Phone size={14} />
                      </div>
                      <span className="font-bold text-slate-700">{teacher.phone}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-sm">
                    <div className="size-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400">
                      <Clock size={14} />
                    </div>
                    <span className="font-bold text-slate-700">
                      Soatbay: {teacher.hourly_rate?.toLocaleString() || 0} so'm
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">O'quvchi</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">O'qituvchi</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Sana va Vaqt</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Izoh</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Status</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase text-right">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {bookings.length === 0 ? (
                    <tr><td colSpan={6} className="text-center py-12 text-slate-400">Bandlovlar topilmadi</td></tr>
                  ) : bookings.map((booking) => (
                    <tr key={booking.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 font-bold text-sm text-slate-900">{getStudentName(booking.student_id)}</td>
                      <td className="px-6 py-4 font-bold text-sm text-slate-700">{getTeacherName(booking.support_teacher_id)}</td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {new Date(booking.scheduled_at).toLocaleDateString('uz-UZ')} —{' '}
                        {new Date(booking.scheduled_at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500">{booking.notes || '—'}</td>
                      <td className="px-6 py-4">
                        <span className={cn("px-3 py-1 rounded-full text-[10px] font-black uppercase", getStatusColor(booking.status))}>
                          {BOOKING_STATUS_LABELS[booking.status]}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {booking.status === 'PENDING' && (
                          <div className="flex items-center justify-end gap-2">
                            <button onClick={() => updateBookingStatus(booking.id, 'CONFIRMED')}
                              className="p-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white rounded-xl transition-all">
                              <CheckCircle2 size={16} />
                            </button>
                            <button onClick={() => updateBookingStatus(booking.id, 'CANCELED')}
                              className="p-2 bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white rounded-xl transition-all">
                              <XCircle size={16} />
                            </button>
                          </div>
                        )}
                        {booking.status === 'CONFIRMED' && (
                          <button onClick={() => updateBookingStatus(booking.id, 'COMPLETED')}
                            className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-500 hover:text-white rounded-xl text-xs font-bold transition-all">
                            Yakunlash
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Teacher Modal */}
      <Modal isOpen={isTeacherModalOpen} onClose={() => setIsTeacherModalOpen(false)}
        title={editingTeacher ? "Support o'qituvchini tahrirlash" : "Yangi support o'qituvchi"}
        footer={
          <>
            <button onClick={() => setIsTeacherModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSaveTeacher} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          {!editingTeacher && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-400 uppercase">Email *</label>
                <input type="email" value={teacherForm.email}
                  onChange={e => setTeacherForm(p => ({ ...p, email: e.target.value }))}
                  className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                  placeholder="support@example.com" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-400 uppercase">Parol *</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                  <input type="password" value={teacherForm.password}
                    onChange={e => setTeacherForm(p => ({ ...p, password: e.target.value }))}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                    placeholder="Kamida 6 ta belgi" />
                </div>
              </div>
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Ismi sharifi *</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
              <input type="text" value={teacherForm.name}
                onChange={e => setTeacherForm(p => ({ ...p, name: e.target.value }))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                placeholder="Masalan: Sardor Qodirov" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Mutaxassisligi</label>
              <div className="relative">
                <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                <input type="text" value={teacherForm.specialty}
                  onChange={e => setTeacherForm(p => ({ ...p, specialty: e.target.value }))}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                  placeholder="Matematika" />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Telefon</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                <input type="text" value={teacherForm.phone}
                  onChange={e => setTeacherForm(p => ({ ...p, phone: e.target.value }))}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                  placeholder="+998 90 111 22 33" />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Oylik (so'm)</label>
              <input type="number" value={teacherForm.base_salary}
                onChange={e => setTeacherForm(p => ({ ...p, base_salary: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Soatbay (so'm)</label>
              <input type="number" value={teacherForm.hourly_rate}
                onChange={e => setTeacherForm(p => ({ ...p, hourly_rate: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
          </div>
        </div>
      </Modal>

      {/* Booking Modal */}
      <Modal isOpen={isBookingModalOpen} onClose={() => setIsBookingModalOpen(false)}
        title="Yangi bandlov yaratish"
        footer={
          <>
            <button onClick={() => setIsBookingModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSaveBooking} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600">Band qilish</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'quvchi *</label>
            <select value={bookingForm.student_id}
              onChange={e => setBookingForm(p => ({ ...p, student_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">O'quvchini tanlang</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Support O'qituvchi *</label>
            <select value={bookingForm.support_teacher_id}
              onChange={e => setBookingForm(p => ({ ...p, support_teacher_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">O'qituvchini tanlang</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.name} ({t.specialty || '—'})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Sana *</label>
              <input type="date" value={bookingForm.scheduled_at}
                onChange={e => setBookingForm(p => ({ ...p, scheduled_at: e.target.value }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Vaqt</label>
              <input type="time" value={bookingForm.scheduled_time}
                onChange={e => setBookingForm(p => ({ ...p, scheduled_time: e.target.value }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Davomiyligi (daqiqa)</label>
            <input type="number" value={bookingForm.duration_minutes}
              onChange={e => setBookingForm(p => ({ ...p, duration_minutes: Number(e.target.value) }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={15} step={15} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Mavzu / Izoh</label>
            <textarea value={bookingForm.notes}
              onChange={e => setBookingForm(p => ({ ...p, notes: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm resize-none h-24"
              placeholder="Qaysi mavzuda yordam kerakligini yozing..." />
          </div>
        </div>
      </Modal>
    </div>
  );
};
