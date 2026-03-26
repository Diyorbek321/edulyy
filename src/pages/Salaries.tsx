import React, { useState, useEffect } from 'react';
import { Plus, Calculator, Check, Edit2, Trash2 } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Salary, Teacher, SALARY_STATUS_LABELS } from '@/src/types';
import { Modal } from '@/src/components/Modal';
import { Pagination } from '@/src/components/Pagination';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/contexts/AuthContext';

const PAGE_SIZE = 10;

export const Salaries = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [allSalaries, setAllSalaries] = useState<Salary[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  const [isCalculateModalOpen, setIsCalculateModalOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingSalary, setEditingSalary] = useState<Salary | null>(null);
  const [deletingSalary, setDeletingSalary] = useState<Salary | null>(null);

  const currentDate = new Date();
  const [filterMonth, setFilterMonth] = useState(currentDate.getMonth() + 1);
  const [filterYear, setFilterYear] = useState(currentDate.getFullYear());

  const [calcForm, setCalcForm] = useState({
    teacher_id: '', month: currentDate.getMonth() + 1, year: currentDate.getFullYear(),
  });
  const [confirmForm, setConfirmForm] = useState({
    teacher_id: '', month: currentDate.getMonth() + 1, year: currentDate.getFullYear(),
    hours_worked: 0, bonus: 0, deductions: 0, notes: '',
  });
  const [editForm, setEditForm] = useState({
    hours_worked: 0, bonus: 0, deductions: 0, notes: '', status: 'DRAFT',
  });

  const months = ['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr'];

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [salariesRes, teachersRes] = await Promise.all([
        api.get('/salaries', { params: { month: filterMonth, year: filterYear } }),
        api.get('/teachers'),
      ]);
      setAllSalaries(salariesRes.data);
      setTeachers(teachersRes.data);
      setCurrentPage(1);
    } catch (err) {
      console.error('Yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, [filterMonth, filterYear]);

  const getTeacherName = (id: string) => teachers.find(t => t.id === id)?.name || '—';

  // Frontend pagination (salary oz bo'ladi, filter bilan ishlash qulay)
  const totalItems = allSalaries.length;
  const totalPages = Math.ceil(totalItems / PAGE_SIZE);
  const paginatedSalaries = allSalaries.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCalculate = async () => {
    if (!calcForm.teacher_id) { alert("O'qituvchini tanlang!"); return; }
    try {
      const res = await api.post('/salaries/calculate', calcForm);
      alert(`Hisoblandi! Jami: ${res.data.total_amount.toLocaleString()} so'm`);
      fetchAll();
      setIsCalculateModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Hisoblashda xatolik');
    }
  };

  const handleConfirmSalary = async () => {
    if (!confirmForm.teacher_id) { alert("O'qituvchini tanlang!"); return; }
    try {
      await api.post('/salaries', confirmForm);
      fetchAll();
      setIsConfirmModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Saqlashda xatolik');
    }
  };

  const handleConfirmDraft = async (salary: Salary) => {
    try {
      await api.put(`/salaries/${salary.id}`, { status: 'CONFIRMED' });
      fetchAll();
    } catch (err) { console.error('Tasdiqlashda xatolik'); }
  };

  const openEdit = (salary: Salary) => {
    setEditingSalary(salary);
    setEditForm({
      hours_worked: salary.hours_worked, bonus: salary.bonus,
      deductions: salary.deductions || 0, notes: salary.notes || '', status: salary.status,
    });
    setIsEditModalOpen(true);
  };

  const handleEdit = async () => {
    if (!editingSalary) return;
    try {
      await api.put(`/salaries/${editingSalary.id}`, editForm);
      fetchAll();
      setIsEditModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Tahrirlashda xatolik');
    }
  };

  const handleDelete = async () => {
    if (!deletingSalary) return;
    try {
      await api.delete(`/salaries/${deletingSalary.id}`);
      setAllSalaries(prev => prev.filter(s => s.id !== deletingSalary.id));
      setIsDeleteModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || "O'chirishda xatolik");
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Ish haqi</h2>
            <p className="text-sm text-slate-500 mt-1">
              {months[filterMonth - 1]} {filterYear} — {totalItems} ta yozuv
            </p>
          </div>
          {isAdmin && (
            <div className="flex gap-3">
              <button onClick={() => setIsCalculateModalOpen(true)}
                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-6 py-3 rounded-2xl font-bold transition-all">
                <Calculator size={20} />Hisoblash
              </button>
              <button onClick={() => setIsConfirmModalOpen(true)}
                className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200">
                <Plus size={20} />To'lov qo'shish
              </button>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex gap-4 flex-wrap items-center">
          <select value={filterMonth} onChange={e => setFilterMonth(Number(e.target.value))}
            className="px-4 py-2 bg-slate-50 border-none rounded-xl font-bold text-sm outline-none cursor-pointer">
            {months.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
          </select>
          <select value={filterYear} onChange={e => setFilterYear(Number(e.target.value))}
            className="px-4 py-2 bg-slate-50 border-none rounded-xl font-bold text-sm outline-none cursor-pointer">
            {[2023, 2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <span className="text-sm text-slate-400 font-medium">
            {totalItems} ta natija
          </span>
        </div>

        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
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
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">O'qituvchi</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Oy/Yil</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Soat</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Soatbay</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Bonus</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Chegirma</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Jami</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Status</th>
                    {isAdmin && <th className="px-6 py-4 text-right text-xs font-black text-slate-400 uppercase">Amallar</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedSalaries.length === 0 ? (
                    <tr><td colSpan={10} className="text-center py-12 text-slate-400">
                      Bu oy uchun maosh ma'lumotlari topilmadi
                    </td></tr>
                  ) : paginatedSalaries.map((s, idx) => (
                    <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-400 font-bold">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="px-6 py-4 font-bold text-sm text-slate-900">{getTeacherName(s.teacher_id)}</td>
                      <td className="px-6 py-4 text-sm text-slate-600">{months[s.month - 1]} {s.year}</td>
                      <td className="px-6 py-4 text-sm text-slate-600">{s.hours_worked} soat</td>
                      <td className="px-6 py-4 text-sm text-slate-600">{s.hourly_rate_snapshot?.toLocaleString() || '—'} so'm</td>
                      <td className="px-6 py-4 text-sm text-emerald-600 font-medium">{s.bonus.toLocaleString()} so'm</td>
                      <td className="px-6 py-4 text-sm text-rose-500 font-medium">{(s.deductions || 0).toLocaleString()} so'm</td>
                      <td className="px-6 py-4 font-bold text-sm text-slate-900">{s.total_amount.toLocaleString()} so'm</td>
                      <td className="px-6 py-4">
                        <span className={cn("px-2 py-1 rounded-lg text-xs font-bold",
                          s.status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>
                          {SALARY_STATUS_LABELS[s.status]}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-1">
                            {s.status === 'DRAFT' && (
                              <button onClick={() => handleConfirmDraft(s)}
                                className="flex items-center gap-1 px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold hover:bg-emerald-100">
                                <Check size={12} />Tasdiqlash
                              </button>
                            )}
                            <button onClick={() => openEdit(s)}
                              className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl">
                              <Edit2 size={15} />
                            </button>
                            <button onClick={() => { setDeletingSalary(s); setIsDeleteModalOpen(true); }}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl">
                              <Trash2 size={15} />
                            </button>
                          </div>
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

      {/* Calculate Modal */}
      <Modal isOpen={isCalculateModalOpen} onClose={() => setIsCalculateModalOpen(false)}
        title="Maoshni avtomatik hisoblash"
        footer={
          <>
            <button onClick={() => setIsCalculateModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleCalculate} className="flex-1 py-3 bg-slate-800 text-white rounded-2xl text-sm font-bold">Hisoblash</button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Tizim o'qituvchining darslarini hisoblab, qoralama yaratadi.</p>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'qituvchi *</label>
            <select value={calcForm.teacher_id} onChange={e => setCalcForm(p => ({ ...p, teacher_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Tanlang</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Oy</label>
              <select value={calcForm.month} onChange={e => setCalcForm(p => ({ ...p, month: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
                {months.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Yil</label>
              <select value={calcForm.year} onChange={e => setCalcForm(p => ({ ...p, year: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
                {[2023,2024,2025,2026].map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </div>
        </div>
      </Modal>

      {/* Confirm Modal */}
      <Modal isOpen={isConfirmModalOpen} onClose={() => setIsConfirmModalOpen(false)}
        title="Maosh to'lovini qo'shish"
        footer={
          <>
            <button onClick={() => setIsConfirmModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleConfirmSalary} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'qituvchi *</label>
            <select value={confirmForm.teacher_id} onChange={e => setConfirmForm(p => ({ ...p, teacher_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Tanlang</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: 'Oy', field: 'month', type: 'select', options: months.map((m,i)=>({v:i+1,l:m})) },
              { label: 'Yil', field: 'year', type: 'select', options: [2023,2024,2025,2026].map(y=>({v:y,l:String(y)})) },
            ].map(f => (
              <div key={f.field} className="space-y-1">
                <label className="text-xs font-black text-slate-400 uppercase">{f.label}</label>
                <select value={(confirmForm as any)[f.field]}
                  onChange={e => setConfirmForm(p => ({ ...p, [f.field]: Number(e.target.value) }))}
                  className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
                  {f.options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                </select>
              </div>
            ))}
            {[
              { label: 'Ishlagan soat', field: 'hours_worked' },
              { label: 'Bonus (so\'m)', field: 'bonus' },
              { label: 'Chegirmalar (so\'m)', field: 'deductions' },
            ].map(f => (
              <div key={f.field} className="space-y-1">
                <label className="text-xs font-black text-slate-400 uppercase">{f.label}</label>
                <input type="number" value={(confirmForm as any)[f.field]}
                  onChange={e => setConfirmForm(p => ({ ...p, [f.field]: Number(e.target.value) }))}
                  className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
              </div>
            ))}
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Izoh</label>
              <input type="text" value={confirmForm.notes} onChange={e => setConfirmForm(p => ({ ...p, notes: e.target.value }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" placeholder="Ixtiyoriy" />
            </div>
          </div>
        </div>
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)}
        title="Maoshni tahrirlash"
        footer={
          <>
            <button onClick={() => setIsEditModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleEdit} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          {editingSalary && (
            <div className="p-3 bg-slate-50 rounded-xl text-sm font-bold text-slate-600">
              {getTeacherName(editingSalary.teacher_id)} — {months[editingSalary.month - 1]} {editingSalary.year}
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Ishlagan soat</label>
              <input type="number" value={editForm.hours_worked} onChange={e => setEditForm(p => ({ ...p, hours_worked: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Bonus</label>
              <input type="number" value={editForm.bonus} onChange={e => setEditForm(p => ({ ...p, bonus: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Chegirmalar</label>
              <input type="number" value={editForm.deductions} onChange={e => setEditForm(p => ({ ...p, deductions: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Status</label>
              <select value={editForm.status} onChange={e => setEditForm(p => ({ ...p, status: e.target.value }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
                <option value="DRAFT">Qoralama</option>
                <option value="CONFIRMED">Tasdiqlangan</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Izoh</label>
            <input type="text" value={editForm.notes} onChange={e => setEditForm(p => ({ ...p, notes: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
          </div>
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => setIsDeleteModalOpen(false)}
        title="Maoshni o'chirish"
        footer={
          <>
            <button onClick={() => setIsDeleteModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleDelete} className="flex-1 py-3 bg-rose-600 text-white rounded-2xl text-sm font-bold">Ha, o'chirilsin</button>
          </>
        }
      >
        <div className="text-center py-4 space-y-2">
          <p className="text-slate-600">
            <span className="font-bold">{deletingSalary ? getTeacherName(deletingSalary.teacher_id) : ''}</span> ning{' '}
            <span className="font-bold">{deletingSalary ? `${months[deletingSalary.month - 1]} ${deletingSalary.year}` : ''}</span> maoshini o'chirmoqchisiz.
          </p>
          <p className="text-rose-500 text-sm font-bold">Bu amalni ortga qaytarib bo'lmaydi!</p>
        </div>
      </Modal>
    </div>
  );
};
