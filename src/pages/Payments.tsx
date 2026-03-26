import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Search, DollarSign, Trash2 } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Payment, PaymentCreate, PaymentStatus, Student, Group, PAYMENT_STATUS_LABELS } from '@/src/types';
import { Modal } from '@/src/components/Modal';
import { Pagination } from '@/src/components/Pagination';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/contexts/AuthContext';

const PAGE_SIZE = 10;

export const Payments = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [payments, setPayments] = useState<Payment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const totalPages = Math.ceil(totalItems / PAGE_SIZE);

  const [formData, setFormData] = useState({
    student_id: '', group_id: '', amount: 0, description: '',
  });

  const statusColors: Record<PaymentStatus, string> = {
    PENDING: 'bg-amber-50 text-amber-700',
    SUCCESS: 'bg-emerald-50 text-emerald-700',
    FAILED: 'bg-rose-50 text-rose-700',
    VOIDED: 'bg-slate-100 text-slate-500',
  };

  const getStudentName = (id: string) => students.find(s => s.id === id)?.name || '—';
  const getGroupName = (id: string | null) => id ? (groups.find(g => g.id === id)?.name || '—') : '—';

  const fetchPayments = useCallback(async (page: number) => {
    setIsLoading(true);
    try {
      const response = await api.get('/payments', {
        params: { skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE },
      });
      setPayments(response.data);
      const total = response.headers['x-total-count'];
      setTotalItems(total ? Number(total) : response.data.length);
    } catch (err) {
      console.error('To\'lovlarni yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Students va groups bir marta yuklanadi (modal uchun)
  useEffect(() => {
    api.get('/students').then(r => setStudents(r.data)).catch(() => {});
    api.get('/groups').then(r => setGroups(r.data)).catch(() => {});
    fetchPayments(1);
  }, []);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    fetchPayments(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Frontend search (student nomi bo'yicha)
  const filteredPayments = searchQuery
    ? payments.filter(p => getStudentName(p.student_id).toLowerCase().includes(searchQuery.toLowerCase()))
    : payments;

  const handleSave = async () => {
    if (!formData.student_id || formData.amount <= 0) {
      alert("O'quvchi va summa majburiy!"); return;
    }
    try {
      const res = await api.post('/payments', {
        student_id: formData.student_id,
        group_id: formData.group_id || undefined,
        amount: formData.amount,
        description: formData.description || undefined,
      } as PaymentCreate);
      await api.put(`/payments/${res.data.id}`, { status: 'SUCCESS' });
      setIsModalOpen(false);
      setCurrentPage(1);
      fetchPayments(1);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Saqlashda xatolik");
    }
  };

  const handleVoid = async (id: string) => {
    if (!confirm("Bu to'lovni bekor qilmoqchimisiz?")) return;
    try {
      await api.delete(`/payments/${id}`);
      fetchPayments(currentPage);
    } catch (err) {
      console.error("Bekor qilishda xatolik");
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">To'lovlar</h2>
            <p className="text-sm text-slate-500 mt-1">Jami {totalItems} ta to'lov</p>
          </div>
          {isAdmin && (
            <button onClick={() => { setFormData({ student_id: '', group_id: '', amount: 0, description: '' }); setIsModalOpen(true); }}
              className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200 active:scale-95">
              <Plus size={20} />
              To'lov qo'shish
            </button>
          )}
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="O'quvchi nomi bo'yicha qidirish"
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 text-sm outline-none" />
          </div>
        </div>

        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
            {Array.from({ length: PAGE_SIZE }).map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">#</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">O'quvchi</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Guruh</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Summa</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Status</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Tavsif</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Sana</th>
                    {isAdmin && <th className="px-6 py-4 text-right text-xs font-black text-slate-400 uppercase">Amallar</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.length === 0 ? (
                    <tr><td colSpan={8} className="text-center py-12 text-slate-400 font-bold">To'lovlar topilmadi</td></tr>
                  ) : filteredPayments.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-400 font-bold">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="px-6 py-4 font-bold text-sm text-slate-900">{getStudentName(p.student_id)}</td>
                      <td className="px-6 py-4 text-sm text-slate-600">{getGroupName(p.group_id)}</td>
                      <td className="px-6 py-4 font-bold text-sm text-emerald-600">{p.amount.toLocaleString()} so'm</td>
                      <td className="px-6 py-4">
                        <span className={cn("px-2 py-1 rounded-lg text-xs font-bold", statusColors[p.status])}>
                          {PAYMENT_STATUS_LABELS[p.status]}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500">{p.description || '—'}</td>
                      <td className="px-6 py-4 text-sm text-slate-500">{new Date(p.payment_date).toLocaleDateString('uz-UZ')}</td>
                      {isAdmin && (
                        <td className="px-6 py-4 text-right">
                          {p.status !== 'VOIDED' && (
                            <button onClick={() => handleVoid(p.id)}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl">
                              <Trash2 size={16} />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              pageSize={PAGE_SIZE}
              onPageChange={handlePageChange}
            />
          </div>
        )}
      </main>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="To'lov qo'shish"
        footer={
          <>
            <button onClick={() => setIsModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSave} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'quvchi *</label>
            <select value={formData.student_id} onChange={e => setFormData(p => ({ ...p, student_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">O'quvchini tanlang</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Guruh (ixtiyoriy)</label>
            <select value={formData.group_id} onChange={e => setFormData(p => ({ ...p, group_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Guruhni tanlang</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Summa (so'm) *</label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
              <input type="number" value={formData.amount} onChange={e => setFormData(p => ({ ...p, amount: Number(e.target.value) }))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Tavsif</label>
            <input type="text" value={formData.description} onChange={e => setFormData(p => ({ ...p, description: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
              placeholder="Yanvar oyi uchun to'lov" />
          </div>
        </div>
      </Modal>
    </div>
  );
};
