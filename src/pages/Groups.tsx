import React, { useState, useEffect } from 'react';
import { Plus, Search, Eye, Edit2, Trash2, Users, BookOpen } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Group, GroupCreate, GroupUpdate, Course, Teacher, Room } from '@/src/types';
import { Modal } from '@/src/components/Modal';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/contexts/AuthContext';

export const Groups = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [groups, setGroups] = useState<Group[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<Group | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    course_id: '',
    teacher_id: '',
    room_id: '',
    max_students: 20,
  });

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [groupsRes, coursesRes, teachersRes, roomsRes] = await Promise.all([
        api.get('/groups'),
        api.get('/courses'),
        api.get('/teachers'),
        api.get('/rooms'),
      ]);
      setGroups(groupsRes.data);
      setCourses(coursesRes.data);
      setTeachers(teachersRes.data);
      setRooms(roomsRes.data);
    } catch (err) {
      console.error('Yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const filteredGroups = groups.filter(g =>
    g.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Helper: get course/teacher name by id
  const getCourseName = (id: string) => courses.find(c => c.id === id)?.name || '—';
  const getTeacherName = (id: string) => teachers.find(t => t.id === id)?.name || '—';
  const getRoomName = (id: string | null) => id ? (rooms.find(r => r.id === id)?.name || '—') : '—';

  const handleAddClick = () => {
    setEditingGroup(null);
    setFormData({ name: '', course_id: '', teacher_id: '', room_id: '', max_students: 20 });
    setIsModalOpen(true);
  };

  const handleEditClick = (group: Group) => {
    setEditingGroup(group);
    setFormData({
      name: group.name,
      course_id: group.course_id,
      teacher_id: group.teacher_id,
      room_id: group.room_id || '',
      max_students: group.max_students,
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    try {
      if (!formData.name || !formData.course_id || !formData.teacher_id) {
        alert("Guruh nomi, kurs va o'qituvchi majburiy!");
        return;
      }

      const payload = {
        name: formData.name,
        course_id: formData.course_id,
        teacher_id: formData.teacher_id,
        room_id: formData.room_id || undefined,
        max_students: formData.max_students,
      };

      if (editingGroup) {
        const res = await api.put(`/groups/${editingGroup.id}`, payload);
        setGroups(prev => prev.map(g => g.id === editingGroup.id ? res.data : g));
      } else {
        const res = await api.post('/groups', payload);
        setGroups(prev => [...prev, res.data]);
      }
      setIsModalOpen(false);
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Saqlashda xatolik';
      alert(msg);
    }
  };

  const confirmDelete = async () => {
    if (!groupToDelete) return;
    try {
      await api.delete(`/groups/${groupToDelete.id}`);
      setGroups(prev => prev.filter(g => g.id !== groupToDelete.id));
      setIsDeleteModalOpen(false);
    } catch (err) {
      console.error("O'chirishda xatolik");
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Guruhlar</h2>
            <p className="text-sm text-slate-500 mt-1">Barcha o'quv guruhlari</p>
          </div>
          {isAdmin && (
            <button onClick={handleAddClick} className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200 active:scale-95">
              <Plus size={20} />
              Guruh qo'shish
            </button>
          )}
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="relative group max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Guruh nomi bo'yicha qidirish"
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 text-sm outline-none"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-20 text-slate-400">Yuklanmoqda...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredGroups.map(group => (
              <div key={group.id} className="bg-white rounded-2xl border border-slate-200 p-6 hover:shadow-xl transition-all">
                <div className="flex justify-between items-start mb-4">
                  <div className="size-12 bg-orange-50 text-[#ec5b13] rounded-2xl flex items-center justify-center">
                    <Users size={24} />
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1">
                      <button onClick={() => handleEditClick(group)} className="p-2 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => { setGroupToDelete(group); setIsDeleteModalOpen(true); }} className="p-2 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="text-lg font-black text-slate-900 mb-1">{group.name}</h3>
                <p className="text-sm text-[#ec5b13] font-bold mb-4">{getCourseName(group.course_id)}</p>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">O'qituvchi</span>
                    <span className="font-bold text-slate-700">{getTeacherName(group.teacher_id)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">Xona</span>
                    <span className="font-bold text-slate-700">{getRoomName(group.room_id)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">Max o'quvchi</span>
                    <span className="font-bold text-slate-700">{group.max_students} ta</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-medium">Status</span>
                    <span className={cn("px-2 py-0.5 rounded-lg text-xs font-bold", group.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                      {group.is_active ? 'Faol' : 'Nofaol'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingGroup ? 'Guruhni tahrirlash' : "Guruh qo'shish"}
        footer={
          <>
            <button onClick={() => setIsModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSave} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600">Saqlash</button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-1 md:col-span-2">
            <label className="text-xs font-black text-slate-400 uppercase">Guruh nomi *</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm"
              placeholder="Masalan: Math Group Alpha"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Kurs *</label>
            <select
              value={formData.course_id}
              onChange={e => setFormData(p => ({ ...p, course_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm cursor-pointer"
            >
              <option value="">Kursni tanlang</option>
              {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'qituvchi *</label>
            <select
              value={formData.teacher_id}
              onChange={e => setFormData(p => ({ ...p, teacher_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm cursor-pointer"
            >
              <option value="">O'qituvchini tanlang</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Xona (ixtiyoriy)</label>
            <select
              value={formData.room_id}
              onChange={e => setFormData(p => ({ ...p, room_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm cursor-pointer"
            >
              <option value="">Xonani tanlang</option>
              {rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Max o'quvchi soni</label>
            <input
              type="number"
              value={formData.max_students}
              onChange={e => setFormData(p => ({ ...p, max_students: Number(e.target.value) }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-orange-500/20 outline-none font-bold text-sm"
              min={1}
              max={100}
            />
          </div>
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Guruhni o'chirish"
        footer={
          <>
            <button onClick={() => setIsDeleteModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={confirmDelete} className="flex-1 py-3 bg-rose-600 text-white rounded-2xl text-sm font-bold hover:bg-rose-700">Ha, o'chirilsin</button>
          </>
        }
      >
        <div className="text-center space-y-4">
          <div className="size-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
            <Trash2 size={32} />
          </div>
          <p className="text-sm text-slate-500">
            <span className="font-bold text-slate-900">{groupToDelete?.name}</span> guruhini o'chirmoqchisiz.
          </p>
        </div>
      </Modal>
    </div>
  );
};
