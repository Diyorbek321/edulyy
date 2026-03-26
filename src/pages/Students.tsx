import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, Search, Eye, User, Phone, Edit2,
  Trash2, Camera, Lock, Mail, FileText
} from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Student, StudentCreate, StudentUpdate } from '@/src/types';
import { Modal } from '@/src/components/Modal';
import { Pagination } from '@/src/components/Pagination';
import { useNavigate } from 'react-router-dom';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/contexts/AuthContext';

const PAGE_SIZE = 10;

export const Students = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [studentList, setStudentList] = useState<Student[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const totalPages = Math.ceil(totalItems / PAGE_SIZE);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);

  const [formData, setFormData] = useState({
    name: '', phone: '', date_of_birth: '', notes: '', email: '', password: '',
  });

  const fetchStudents = useCallback(async (page: number, search: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const params: Record<string, any> = {
        skip: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      };
      if (search) params.search = search;

      const response = await api.get('/students', { params });
      setStudentList(response.data);

      // X-Total-Count headerdan total olish
      const total = response.headers['x-total-count'];
      setTotalItems(total ? Number(total) : response.data.length);
    } catch (err) {
      setError("O'quvchilarni yuklashda xatolik yuz berdi.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Qidiruv o'zgarganda 1-sahifaga qayt
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1);
      fetchStudents(1, searchQuery);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    fetchStudents(page, searchQuery);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingStudent) return;
    const uploadData = new FormData();
    uploadData.append('file', file);
    try {
      await api.post(`/students/${editingStudent.id}/avatar`, uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      fetchStudents(currentPage, searchQuery);
    } catch (err) {
      console.error('Rasm yuklashda xatolik');
    }
  };

  const handleAddClick = () => {
    setEditingStudent(null);
    setFormData({ name: '', phone: '', date_of_birth: '', notes: '', email: '', password: '' });
    setIsModalOpen(true);
  };

  const handleEditClick = (student: Student) => {
    setEditingStudent(student);
    setFormData({
      name: student.name,
      phone: student.phone || '',
      date_of_birth: student.date_of_birth ? student.date_of_birth.split('T')[0] : '',
      notes: student.notes || '',
      email: '', password: '',
    });
    setIsModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!studentToDelete) return;
    try {
      await api.delete(`/students/${studentToDelete.id}`);
      setIsDeleteModalOpen(false);
      fetchStudents(currentPage, searchQuery);
    } catch (err) {
      console.error("O'chirishda xatolik");
    }
  };

  const handleSave = async () => {
    try {
      if (editingStudent) {
        const payload: StudentUpdate = {
          name: formData.name,
          phone: formData.phone || undefined,
          date_of_birth: formData.date_of_birth || undefined,
          notes: formData.notes || undefined,
        };
        await api.put(`/students/${editingStudent.id}`, payload);
      } else {
        if (!formData.name) { alert("Ism majburiy!"); return; }
        const payload: StudentCreate = {
          name: formData.name,
          phone: formData.phone || undefined,
          date_of_birth: formData.date_of_birth || undefined,
          notes: formData.notes || undefined,
          email: formData.email || undefined,
          password: formData.password || undefined,
        };
        await api.post('/students', payload);
      }
      setIsModalOpen(false);
      fetchStudents(currentPage, searchQuery);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Saqlashda xatolik");
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">O'quvchilar</h2>
            <p className="text-sm text-slate-500 mt-1">Jami {totalItems} ta o'quvchi</p>
          </div>
          {isAdmin && (
            <button onClick={handleAddClick}
              className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200 active:scale-95">
              <Plus size={20} />
              O'quvchi qo'shish
            </button>
          )}
        </div>

        {/* Search */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="Ism yoki telefon bo'yicha qidirish"
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 text-sm outline-none" />
          </div>
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
            {Array.from({ length: PAGE_SIZE }).map((_, i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-20 text-rose-500 font-bold">{error}</div>
        ) : studentList.length === 0 ? (
          <div className="text-center py-20 text-slate-400 font-bold">O'quvchilar topilmadi</div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">#</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">O'quvchi</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Telefon</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Balans</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Koinlar</th>
                    <th className="px-6 py-4 text-left text-xs font-black text-slate-400 uppercase">Status</th>
                    <th className="px-6 py-4 text-right text-xs font-black text-slate-400 uppercase">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentList.map((student, idx) => (
                    <tr key={student.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-400 font-bold">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="size-10 rounded-xl bg-slate-100 overflow-hidden flex-shrink-0">
                            <img
                              src={student.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${student.name}`}
                              alt={student.name} className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-sm">{student.name}</p>
                            <p className="text-xs text-slate-400">
                              {student.date_of_birth ? new Date(student.date_of_birth).toLocaleDateString('uz-UZ') : '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600 font-medium">{student.phone || '—'}</td>
                      <td className="px-6 py-4">
                        <span className={cn("text-sm font-bold",
                          (student.balance || 0) >= 0 ? "text-emerald-600" : "text-rose-600")}>
                          {(student.balance || 0).toLocaleString()} so'm
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1 px-2 py-1 bg-amber-50 text-amber-700 rounded-lg text-xs font-bold">
                          🪙 {student.coins}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn("px-2 py-1 rounded-lg text-xs font-bold",
                          student.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                          {student.is_active ? 'Faol' : 'Nofaol'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => navigate(`/students/${student.id}`)}
                            className="p-2 text-slate-400 hover:text-[#ec5b13] hover:bg-orange-50 rounded-xl transition-all" title="Ko'rish">
                            <Eye size={16} />
                          </button>
                          {isAdmin && (
                            <>
                              <button onClick={() => handleEditClick(student)}
                                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all" title="Tahrirlash">
                                <Edit2 size={16} />
                              </button>
                              <button onClick={() => { setStudentToDelete(student); setIsDeleteModalOpen(true); }}
                                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all" title="O'chirish">
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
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

      {/* Add/Edit Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}
        title={editingStudent ? "O'quvchi ma'lumotlarini tahrirlash" : "O'quvchi qo'shish"}
        footer={
          <>
            <button onClick={() => setIsModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSave} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">Saqlash</button>
          </>
        }
      >
        {editingStudent && (
          <div className="flex flex-col items-center mb-6">
            <div className="relative group cursor-pointer">
              <div className="size-24 rounded-2xl bg-slate-100 border-4 border-white shadow-lg overflow-hidden flex items-center justify-center">
                {editingStudent.avatar_url
                  ? <img src={editingStudent.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                  : <User size={32} className="text-slate-300" />}
              </div>
              <label className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity rounded-2xl cursor-pointer">
                <Camera size={24} />
                <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              </label>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1 md:col-span-2">
            <label className="text-xs font-black text-slate-400 uppercase">Ismi sharifi *</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
              <input type="text" value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20"
                placeholder="Aziz Karimov" />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Telefon</label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
              <input type="text" value={formData.phone} onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20"
                placeholder="+998 90 123 45 67" />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Tug'ilgan sana</label>
            <input type="date" value={formData.date_of_birth} onChange={e => setFormData(p => ({ ...p, date_of_birth: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20" />
          </div>
          <div className="space-y-1 md:col-span-2">
            <label className="text-xs font-black text-slate-400 uppercase">Izoh</label>
            <div className="relative">
              <FileText className="absolute left-3 top-3 text-slate-300" size={18} />
              <textarea value={formData.notes} onChange={e => setFormData(p => ({ ...p, notes: e.target.value }))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm resize-none h-20 focus:ring-2 focus:ring-orange-500/20"
                placeholder="Qo'shimcha ma'lumot..." />
            </div>
          </div>
          {!editingStudent && (
            <>
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-400 uppercase">Email (ixtiyoriy)</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                  <input type="email" value={formData.email} onChange={e => setFormData(p => ({ ...p, email: e.target.value }))}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20"
                    placeholder="student@example.com" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-400 uppercase">Parol (ixtiyoriy)</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                  <input type="password" value={formData.password} onChange={e => setFormData(p => ({ ...p, password: e.target.value }))}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm focus:ring-2 focus:ring-orange-500/20"
                    placeholder="Kamida 6 ta belgi" />
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => setIsDeleteModalOpen(false)}
        title="O'quvchini o'chirish"
        footer={
          <>
            <button onClick={() => setIsDeleteModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={confirmDelete} className="flex-1 py-3 bg-rose-600 text-white rounded-2xl text-sm font-bold">Ha, o'chirilsin</button>
          </>
        }
      >
        <div className="text-center space-y-4">
          <div className="size-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
            <Trash2 size={32} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900">Ishonchingiz komilmi?</h3>
            <p className="text-sm text-slate-500 mt-1">
              <span className="font-bold text-slate-900">{studentToDelete?.name}</span> arxivga o'tkaziladi.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
};
