import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Phone, Calendar, CreditCard, Clock,
  BookOpen, User, AlertCircle, CheckCircle2, XCircle, Lock, Plus, Trash2
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { api } from '@/src/lib/api';
import { Student, Payment, Group, AttendanceLog as AttendanceLog, RewardPurchase, PAYMENT_STATUS_LABELS, ATTENDANCE_LABELS } from '@/src/types';
import { Modal } from '@/src/components/Modal';

export const StudentProfile = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState('Umumiy');

  const [student, setStudent] = useState<Student | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendances, setAttendances] = useState<AttendanceLog[]>([]);
  const [purchases, setPurchases] = useState<RewardPurchase[]>([]);
  const [allGroups, setAllGroups] = useState<Group[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState('');

  useEffect(() => {
    if (!id) return;
    const fetchAll = async () => {
      setIsLoading(true);
      try {
        const [studentRes, paymentsRes, attendanceRes, allGroupsRes] = await Promise.all([
          api.get(`/students/${id}`),
          api.get('/payments', { params: { student_id: id } }),
          api.get(`/attendance/student/${id}`),
          api.get('/groups'),
        ]);
        setStudent(studentRes.data);
        setPayments(paymentsRes.data);
        setAttendances(attendanceRes.data);
        setAllGroups(allGroupsRes.data);

        // Find groups this student belongs to
        const studentGroups = allGroupsRes.data.filter((g: Group) =>
          g.id // we'll find via enrollment check
        );
        // Get student's groups
        const enrolledRes = await Promise.all(
          allGroupsRes.data.map((g: Group) =>
            api.get(`/groups/${g.id}/students`)
              .then(r => r.data.some((s: Student) => s.id === id) ? g : null)
              .catch(() => null)
          )
        );
        setGroups(enrolledRes.filter(Boolean) as Group[]);
      } catch (err) {
        setError("O'quvchi ma'lumotlarini yuklashda xatolik yuz berdi.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchAll();
  }, [id]);

  const handleEnroll = async () => {
    if (!selectedGroupId || !id) return;
    try {
      await api.post(`/groups/${selectedGroupId}/enroll`, { student_id: id });
      // Refresh
      const res = await api.get(`/groups/${selectedGroupId}`);
      setGroups(prev => [...prev, res.data]);
      setIsEnrollModalOpen(false);
      alert("O'quvchi guruhga muvaffaqiyatli qo'shildi!");
    } catch (err: any) {
      alert(err.response?.data?.detail || "Guruhga qo'shishda xatolik");
    }
  };

  const handleUnenroll = async (groupId: string) => {
    if (!id) return;
    if (!confirm("O'quvchini guruhdan chiqarmoqchimisiz?")) return;
    try {
      await api.delete(`/groups/${groupId}/enroll/${id}`);
      setGroups(prev => prev.filter(g => g.id !== groupId));
    } catch (err: any) {
      alert(err.response?.data?.detail || "Guruhdan chiqarishda xatolik");
    }
  };

  const tabs = ['Umumiy', 'Davomat', "To'lovlar", 'Guruhlar'];

  const getAttendanceColor = (status: string) => {
    switch (status) {
      case 'PRESENT': return { text: 'text-emerald-500', bg: 'bg-emerald-50' };
      case 'ABSENT': return { text: 'text-rose-500', bg: 'bg-rose-50' };
      case 'LATE': return { text: 'text-amber-500', bg: 'bg-amber-50' };
      case 'EXCUSED': return { text: 'text-blue-500', bg: 'bg-blue-50' };
      default: return { text: 'text-slate-500', bg: 'bg-slate-50' };
    }
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'Davomat':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-black text-slate-900">Davomat tarixi</h3>
            {attendances.length === 0 ? (
              <p className="text-slate-400 text-sm">Davomat ma'lumotlari topilmadi</p>
            ) : (
              <div className="space-y-3">
                {attendances.slice(0, 20).map((att) => {
                  const colors = getAttendanceColor(att.status);
                  return (
                    <div key={att.id} className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50/50">
                      <div className="flex items-center gap-4">
                        <div className="size-10 rounded-xl bg-white flex items-center justify-center text-slate-400 shadow-sm">
                          <Calendar size={20} />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {new Date(att.created_at).toLocaleDateString('uz-UZ')}
                          </p>
                          <p className="text-xs text-slate-400">{att.comment || '—'}</p>
                        </div>
                      </div>
                      <span className={cn("text-xs font-black px-3 py-1 rounded-lg uppercase", colors.bg, colors.text)}>
                        {ATTENDANCE_LABELS[att.status as keyof typeof ATTENDANCE_LABELS] || att.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case "To'lovlar":
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-black text-slate-900">To'lovlar tarixi</h3>
            {payments.length === 0 ? (
              <p className="text-slate-400 text-sm">To'lovlar topilmadi</p>
            ) : (
              <div className="space-y-3">
                {payments.map((pay) => (
                  <div key={pay.id} className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50/50">
                    <div className="flex items-center gap-4">
                      <div className="size-10 rounded-xl bg-white flex items-center justify-center text-emerald-500 shadow-sm">
                        <CreditCard size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{pay.amount.toLocaleString()} so'm</p>
                        <p className="text-xs text-slate-400">
                          {new Date(pay.payment_date).toLocaleDateString('uz-UZ')}
                          {pay.description ? ` • ${pay.description}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className={cn(
                      "text-xs font-black px-3 py-1 rounded-lg uppercase",
                      pay.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-600' :
                      pay.status === 'PENDING' ? 'bg-amber-50 text-amber-600' :
                      'bg-rose-50 text-rose-600'
                    )}>
                      {PAYMENT_STATUS_LABELS[pay.status]}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'Guruhlar':
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">A'zo bo'lgan guruhlar</h3>
              <button
                onClick={() => setIsEnrollModalOpen(true)}
                className="flex items-center gap-2 bg-[#ec5b13] text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-orange-600"
              >
                <Plus size={16} />
                Guruhga qo'shish
              </button>
            </div>
            {groups.length === 0 ? (
              <p className="text-slate-400 text-sm">Hech qanday guruhga a'zo emas</p>
            ) : (
              <div className="space-y-3">
                {groups.map((group) => (
                  <div key={group.id} className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 bg-slate-50/50">
                    <div className="flex items-center gap-4">
                      <div className="size-10 rounded-xl bg-white flex items-center justify-center text-[#ec5b13] shadow-sm">
                        <BookOpen size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{group.name}</p>
                        <p className="text-xs text-slate-400">Max: {group.max_students} o'quvchi</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleUnenroll(group.id)}
                      className="p-2 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      default: // Umumiy
        return (
          <div className="space-y-8">
            <div>
              <h3 className="text-lg font-black text-slate-900 mb-4">Umumiy ma'lumot</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-xs font-black text-slate-400 uppercase mb-1">Tug'ilgan sana</p>
                  <p className="text-sm font-bold text-slate-900">
                    {student?.date_of_birth
                      ? new Date(student.date_of_birth).toLocaleDateString('uz-UZ')
                      : 'Kiritilmagan'}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-xs font-black text-slate-400 uppercase mb-1">Holati</p>
                  <span className={cn("text-sm font-bold",
                    student?.is_active ? 'text-emerald-600' : 'text-slate-400')}>
                    {student?.is_active ? 'Faol' : 'Nofaol'}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-xs font-black text-slate-400 uppercase mb-1">Koinlar</p>
                  <p className="text-sm font-bold text-amber-600">🪙 {student?.coins || 0}</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-xs font-black text-slate-400 uppercase mb-1">Balans</p>
                  <p className="text-sm font-bold text-emerald-600">
                    {(student?.balance || 0).toLocaleString()} so'm
                  </p>
                </div>
                {student?.notes && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 md:col-span-2">
                    <p className="text-xs font-black text-slate-400 uppercase mb-1">Izoh</p>
                    <p className="text-sm text-slate-700">{student.notes}</p>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-lg font-black text-slate-900 mb-4">So'nggi to'lovlar</h3>
              {payments.slice(0, 3).map((pay) => (
                <div key={pay.id} className="flex items-center gap-4 p-3 rounded-xl border border-slate-100 mb-2">
                  <div className="size-9 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500">
                    <CreditCard size={16} />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-slate-900">{pay.amount.toLocaleString()} so'm</p>
                    <p className="text-xs text-slate-400">{new Date(pay.payment_date).toLocaleDateString('uz-UZ')}</p>
                  </div>
                  <span className={cn("text-xs font-bold",
                    pay.status === 'SUCCESS' ? 'text-emerald-600' : 'text-amber-600')}>
                    {PAYMENT_STATUS_LABELS[pay.status]}
                  </span>
                </div>
              ))}
              {payments.length === 0 && <p className="text-sm text-slate-400">To'lovlar yo'q</p>}
            </div>
          </div>
        );
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-slate-400 font-bold">Yuklanmoqda...</div>
        </main>
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-rose-500 font-bold">{error || "O'quvchi topilmadi"}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-8 max-w-[1440px] mx-auto w-full">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-500 hover:text-[#ec5b13] font-bold transition-colors group">
          <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
          Orqaga qaytish
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left: Profile Card */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="h-32 bg-gradient-to-r from-orange-400 to-[#ec5b13]"></div>
              <div className="px-6 pb-6 -mt-12">
                <div className="size-24 rounded-3xl bg-white p-1 shadow-xl">
                  {student.avatar_url ? (
                    <img src={student.avatar_url} alt={student.name} className="w-full h-full rounded-2xl object-cover" />
                  ) : (
                    <div className="w-full h-full rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 font-black text-2xl">
                      {student.name.split(' ').map(n => n[0]).join('')}
                    </div>
                  )}
                </div>
                <div className="mt-4">
                  <h2 className="text-2xl font-black text-slate-900">{student.name}</h2>
                  <p className="text-sm font-bold text-slate-400">ID: #{student.id.substring(0, 8).toUpperCase()}</p>
                </div>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm">
                    <div className="size-9 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                      <Phone size={18} />
                    </div>
                    <span className="font-bold text-slate-700">{student.phone || 'Telefon kiritilmagan'}</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <div className="size-9 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400">
                      <Calendar size={18} />
                    </div>
                    <span className="font-bold text-slate-700">
                      {student.date_of_birth
                        ? new Date(student.date_of_birth).toLocaleDateString('uz-UZ')
                        : "Tug'ilgan sana kiritilmagan"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-sm font-black text-slate-400 uppercase">Moliyaviy holat</h3>
              <div className="flex justify-between">
                <span className="text-sm text-slate-500">Qarzdorlik</span>
                <span className="font-black text-rose-500">{(student.debt || 0).toLocaleString()} so'm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-slate-500">Balans</span>
                <span className="font-black text-emerald-600">{(student.balance || 0).toLocaleString()} so'm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-slate-500">Koinlar</span>
                <span className="font-black text-amber-600">🪙 {student.coins}</span>
              </div>
            </div>
          </div>

          {/* Right: Tabs */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex border-b border-slate-100 bg-slate-50/50 p-1 overflow-x-auto">
                {tabs.map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      "flex-1 py-3 text-sm font-bold rounded-2xl transition-all whitespace-nowrap px-3",
                      activeTab === tab ? "bg-white text-[#ec5b13] shadow-sm" : "text-slate-500 hover:bg-white/50"
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="p-8">{renderTabContent()}</div>
            </div>
          </div>
        </div>
      </main>

      {/* Enroll to Group Modal */}
      <Modal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        title="Guruhga qo'shish"
        footer={
          <>
            <button onClick={() => setIsEnrollModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleEnroll} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600">Qo'shish</button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-500">O'quvchini qaysi guruhga qo'shmoqchisiz?</p>
          <select
            value={selectedGroupId}
            onChange={e => setSelectedGroupId(e.target.value)}
            className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer"
          >
            <option value="">Guruhni tanlang</option>
            {allGroups
              .filter(g => !groups.find(eg => eg.id === g.id))
              .map(g => <option key={g.id} value={g.id}>{g.name}</option>)
            }
          </select>
        </div>
      </Modal>
    </div>
  );
};
