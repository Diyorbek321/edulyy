import React, { useState, useEffect } from 'react';
import { Plus, Search, Edit2, Trash2, BookOpen, DollarSign, Clock } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { Course } from '@/src/types';
import { Modal } from '@/src/components/Modal';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/contexts/AuthContext';

export const Courses = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price_per_month: 0,
    duration_months: 0,
  });

  const fetchCourses = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/courses');
      setCourses(res.data);
    } catch (err) {
      console.error('Kurslarni yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchCourses(); }, []);

  const filtered = courses.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddClick = () => {
    setEditingCourse(null);
    setFormData({ name: '', description: '', price_per_month: 0, duration_months: 0 });
    setIsModalOpen(true);
  };

  const handleEditClick = (course: Course) => {
    setEditingCourse(course);
    setFormData({
      name: course.name,
      description: course.description || '',
      price_per_month: course.price_per_month,
      duration_months: course.duration_months || 0,
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name) { alert("Kurs nomi majburiy!"); return; }
    try {
      const payload = {
        name: formData.name,
        description: formData.description || undefined,
        price_per_month: formData.price_per_month,
        duration_months: formData.duration_months || undefined,
      };
      if (editingCourse) {
        const res = await api.put(`/courses/${editingCourse.id}`, payload);
        setCourses(prev => prev.map(c => c.id === editingCourse.id ? res.data : c));
      } else {
        const res = await api.post('/courses', payload);
        setCourses(prev => [...prev, res.data]);
      }
      setIsModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Saqlashda xatolik');
    }
  };

  // ── Delete fix: proper async/await + error handling ───────────────────────
  const confirmDelete = async () => {
    if (!courseToDelete) return;
    setIsDeleting(true);
    try {
      await api.delete(`/courses/${courseToDelete.id}`);
      setCourses(prev => prev.filter(c => c.id !== courseToDelete.id));
      setIsDeleteModalOpen(false);
      setCourseToDelete(null);
    } catch (err: any) {
      const msg = err.response?.data?.detail || "O'chirishda xatolik";
      alert(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Kurslar</h2>
            <p className="text-sm text-slate-500 mt-1">Barcha mavjud kurslar — {courses.length} ta</p>
          </div>
          {isAdmin && (
            <button onClick={handleAddClick}
              className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200">
              <Plus size={20} />
              Kurs qo'shish
            </button>
          )}
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Kurs nomi bo'yicha qidirish"
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 text-sm outline-none"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-20 text-slate-400">Yuklanmoqda...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-slate-400">
            <BookOpen size={48} className="mx-auto mb-4 opacity-20" />
            <p className="font-bold">Kurslar topilmadi</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filtered.map(course => (
              <div key={course.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 hover:shadow-xl transition-all group">
                <div className="flex justify-between items-start mb-4">
                  <div className="size-12 bg-orange-50 text-[#ec5b13] rounded-2xl flex items-center justify-center">
                    <BookOpen size={24} />
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEditClick(course)}
                        className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                        title="Tahrirlash">
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => { setCourseToDelete(course); setIsDeleteModalOpen(true); }}
                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                        title="O'chirish">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>
                <h3 className="text-lg font-black text-slate-900 mb-2">{course.name}</h3>
                {course.description && (
                  <p className="text-sm text-slate-500 mb-4 line-clamp-2">{course.description}</p>
                )}
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400 flex items-center gap-1">
                      <DollarSign size={14} /> Oylik to'lov
                    </span>
                    <span className="font-bold text-slate-900">{course.price_per_month.toLocaleString()} so'm</span>
                  </div>
                  {course.duration_months && (
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Clock size={14} /> Davomiyligi
                      </span>
                      <span className="font-bold text-slate-900">{course.duration_months} oy</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Add/Edit Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}
        title={editingCourse ? 'Kursni tahrirlash' : "Kurs qo'shish"}
        footer={
          <>
            <button onClick={() => setIsModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSave} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Kurs nomi *</label>
            <input type="text" value={formData.name}
              onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm"
              placeholder="Masalan: Advanced Mathematics" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Tavsif</label>
            <textarea value={formData.description}
              onChange={e => setFormData(p => ({ ...p, description: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm resize-none h-20"
              placeholder="Kurs haqida qisqacha..." />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Oylik narx (so'm)</label>
              <input type="number" value={formData.price_per_month}
                onChange={e => setFormData(p => ({ ...p, price_per_month: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm" min={0} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Davomiyligi (oy)</label>
              <input type="number" value={formData.duration_months}
                onChange={e => setFormData(p => ({ ...p, duration_months: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm" min={0} />
            </div>
          </div>
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => { setIsDeleteModalOpen(false); setCourseToDelete(null); }}
        title="Kursni o'chirish"
        footer={
          <>
            <button onClick={() => { setIsDeleteModalOpen(false); setCourseToDelete(null); }}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">
              Bekor qilish
            </button>
            <button onClick={confirmDelete} disabled={isDeleting}
              className="flex-1 py-3 bg-rose-600 text-white rounded-2xl text-sm font-bold disabled:opacity-50">
              {isDeleting ? 'O\'chirilmoqda...' : "Ha, o'chirilsin"}
            </button>
          </>
        }
      >
        <div className="text-center py-4 space-y-2">
          <p className="text-slate-600">
            <span className="font-bold text-slate-900">"{courseToDelete?.name}"</span> kursini o'chirmoqchisiz.
          </p>
          <p className="text-rose-500 text-sm font-bold">Bu amalni ortga qaytarib bo'lmaydi!</p>
        </div>
      </Modal>
    </div>
  );
};
