import React, { useState, useEffect } from 'react';
import { Plus, MapPin, Users, Clock, User, Trash2, Edit2 } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Modal } from '@/src/components/Modal';
import { api } from '@/src/lib/api';
import type { ScheduleSession, Group, Teacher, Room } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';

export const Schedule = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeView, setActiveView] = useState<'jadval' | 'xonalar'>('jadval');

  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [isRoomDeleteModalOpen, setIsRoomDeleteModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<Room | null>(null);

  const [sessionForm, setSessionForm] = useState({
    group_id: '', teacher_id: '', room_id: '', title: '',
    start_date: '', start_time: '', end_time: '',
    is_recurring: false, recurrence_days: [] as string[], recurrence_end_date: '',
  });

  const [roomForm, setRoomForm] = useState({ name: '', capacity: 0, description: '' });

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [sessionsRes, groupsRes, teachersRes, roomsRes] = await Promise.all([
        api.get('/schedule'),
        api.get('/groups'),
        api.get('/teachers'),
        api.get('/rooms'),
      ]);
      setSessions(sessionsRes.data);
      setGroups(groupsRes.data);
      setTeachers(teachersRes.data);
      setRooms(roomsRes.data);
    } catch (err) {
      console.error('Yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const getGroupName = (id: string) => groups.find(g => g.id === id)?.name || '—';
  const getTeacherName = (id: string) => teachers.find(t => t.id === id)?.name || '—';
  const getRoomName = (id: string | null) => id ? (rooms.find(r => r.id === id)?.name || '—') : '—';

  // ── Session ───────────────────────────────────────────────────────────────
  const handleSaveSession = async () => {
    if (!sessionForm.group_id || !sessionForm.teacher_id || !sessionForm.start_date || !sessionForm.start_time || !sessionForm.end_time) {
      alert("Guruh, o'qituvchi, sana va vaqtlar majburiy!"); return;
    }
    try {
      const payload: any = {
        group_id: sessionForm.group_id,
        teacher_id: sessionForm.teacher_id,
        room_id: sessionForm.room_id || undefined,
        title: sessionForm.title || undefined,
        start_time: `${sessionForm.start_date}T${sessionForm.start_time}:00`,
        end_time: `${sessionForm.start_date}T${sessionForm.end_time}:00`,
        is_recurring: sessionForm.is_recurring,
      };
      if (sessionForm.is_recurring && sessionForm.recurrence_days.length > 0) {
        payload.recurrence_days = sessionForm.recurrence_days.join(',');
        if (sessionForm.recurrence_end_date) {
          payload.recurrence_end_date = `${sessionForm.recurrence_end_date}T23:59:00`;
        }
      }
      const res = await api.post('/schedule', payload);
      setSessions(prev => [...prev, res.data]);
      setIsSessionModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Dars qo'shishda xatolik. Xona yoki o'qituvchi band bo'lishi mumkin.");
    }
  };

  const handleCancelSession = async (id: string) => {
    if (!confirm("Darsni bekor qilmoqchimisiz?")) return;
    try {
      await api.delete(`/schedule/${id}`);
      setSessions(prev => prev.map(s => s.id === id ? { ...s, is_canceled: true } : s));
    } catch (err: any) {
      alert(err.response?.data?.detail || "Bekor qilishda xatolik");
    }
  };

  // ── Room: Add / Edit ──────────────────────────────────────────────────────
  const openAddRoom = () => {
    setEditingRoom(null);
    setRoomForm({ name: '', capacity: 0, description: '' });
    setIsRoomModalOpen(true);
  };

  const openEditRoom = (room: Room) => {
    setEditingRoom(room);
    setRoomForm({
      name: room.name,
      capacity: room.capacity || 0,
      description: room.description || '',
    });
    setIsRoomModalOpen(true);
  };

  const handleSaveRoom = async () => {
    if (!roomForm.name) { alert("Xona nomi majburiy!"); return; }
    try {
      const payload = {
        name: roomForm.name,
        capacity: roomForm.capacity || undefined,
        description: roomForm.description || undefined,
      };
      if (editingRoom) {
        const res = await api.put(`/rooms/${editingRoom.id}`, payload);
        setRooms(prev => prev.map(r => r.id === editingRoom.id ? res.data : r));
      } else {
        const res = await api.post('/rooms', payload);
        setRooms(prev => [...prev, res.data]);
      }
      setIsRoomModalOpen(false);
      setEditingRoom(null);
      setRoomForm({ name: '', capacity: 0, description: '' });
    } catch (err: any) {
      alert(err.response?.data?.detail || "Xona saqlashda xatolik");
    }
  };

  // ── Room: Delete ──────────────────────────────────────────────────────────
  const handleDeleteRoom = async () => {
    if (!deletingRoom) return;
    try {
      await api.delete(`/rooms/${deletingRoom.id}`);
      setRooms(prev => prev.filter(r => r.id !== deletingRoom.id));
      setIsRoomDeleteModalOpen(false);
      setDeletingRoom(null);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Xona o'chirishda xatolik. Unda darslar bo'lishi mumkin.");
    }
  };

  const toggleRecurrenceDay = (day: string) => {
    setSessionForm(prev => ({
      ...prev,
      recurrence_days: prev.recurrence_days.includes(day)
        ? prev.recurrence_days.filter(d => d !== day)
        : [...prev.recurrence_days, day],
    }));
  };

  const days = [
    { label: 'Dush', value: 'MON' }, { label: 'Sesh', value: 'TUE' },
    { label: 'Chor', value: 'WED' }, { label: 'Pay', value: 'THU' },
    { label: 'Juma', value: 'FRI' }, { label: 'Shan', value: 'SAT' },
  ];

  const activeSessions = sessions.filter(s => !s.is_canceled);
  const colors = [
    'bg-blue-50 border-blue-400 text-blue-800',
    'bg-purple-50 border-purple-400 text-purple-800',
    'bg-emerald-50 border-emerald-400 text-emerald-800',
    'bg-amber-50 border-amber-400 text-amber-800',
    'bg-rose-50 border-rose-400 text-rose-800',
    'bg-cyan-50 border-cyan-400 text-cyan-800',
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Dars jadvali</h2>
            <p className="text-sm text-slate-500 mt-1">Barcha darslar va xonalar</p>
          </div>
          {isAdmin && (
            <div className="flex gap-3">
              <button onClick={openAddRoom}
                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-5 py-3 rounded-2xl font-bold transition-all text-sm">
                <MapPin size={18} />
                Xona qo'shish
              </button>
              <button onClick={() => {
                setSessionForm({ group_id: '', teacher_id: '', room_id: '', title: '', start_date: '', start_time: '', end_time: '', is_recurring: false, recurrence_days: [], recurrence_end_date: '' });
                setIsSessionModalOpen(true);
              }}
                className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-5 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200 text-sm">
                <Plus size={18} />
                Dars qo'shish
              </button>
            </div>
          )}
        </div>

        {/* View Toggle */}
        <div className="flex bg-slate-100 p-1 rounded-2xl w-fit">
          <button onClick={() => setActiveView('jadval')}
            className={cn("px-6 py-2.5 rounded-xl text-sm font-bold transition-all",
              activeView === 'jadval' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500")}>
            Darslar ro'yxati
          </button>
          <button onClick={() => setActiveView('xonalar')}
            className={cn("px-6 py-2.5 rounded-xl text-sm font-bold transition-all",
              activeView === 'xonalar' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500")}>
            Xonalar
          </button>
        </div>

        {isLoading ? (
          <div className="text-center py-20 text-slate-400">Yuklanmoqda...</div>
        ) : activeView === 'jadval' ? (
          <div className="space-y-4">
            {activeSessions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-20 text-center text-slate-400">
                <Clock size={48} className="mx-auto mb-4 opacity-30" />
                <p className="font-bold">Darslar topilmadi</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {activeSessions.map((session, index) => (
                  <div key={session.id}
                    className={cn("rounded-2xl border-l-4 p-5 flex flex-col gap-3 hover:shadow-lg transition-all group", colors[index % colors.length])}>
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <p className="font-black text-sm">{session.title || getGroupName(session.group_id)}</p>
                        <p className="text-xs opacity-70 mt-0.5">{getGroupName(session.group_id)}</p>
                      </div>
                      {isAdmin && (
                        <button onClick={() => handleCancelSession(session.id)}
                          className="p-1.5 hover:bg-rose-100 hover:text-rose-600 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                          title="Bekor qilish">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center gap-2 opacity-80">
                        <User size={12} />
                        <span className="font-bold">{getTeacherName(session.teacher_id)}</span>
                      </div>
                      <div className="flex items-center gap-2 opacity-80">
                        <MapPin size={12} />
                        <span className="font-bold">{getRoomName(session.room_id)}</span>
                      </div>
                      <div className="flex items-center gap-2 opacity-80">
                        <Clock size={12} />
                        <span className="font-bold">
                          {new Date(session.start_time).toLocaleDateString('uz-UZ')}{' '}
                          {new Date(session.start_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                          {' — '}
                          {new Date(session.end_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      {session.is_recurring && (
                        <span className="px-2 py-0.5 bg-white/50 rounded-md font-black text-[10px] uppercase">
                          🔄 Takroriy — {session.recurrence_days}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          // ── Rooms view ─────────────────────────────────────────────────────
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {rooms.length === 0 ? (
              <div className="col-span-3 text-center py-20 text-slate-400">
                <MapPin size={48} className="mx-auto mb-4 opacity-20" />
                <p className="font-bold">Xonalar topilmadi</p>
              </div>
            ) : rooms.map(room => {
              const roomSessions = activeSessions.filter(s => s.room_id === room.id);
              const occupancy = room.capacity ? Math.min(100, Math.round((roomSessions.length / room.capacity) * 100)) : 0;
              return (
                <div key={room.id}
                  className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl transition-all group">
                  <div className="flex items-start justify-between mb-4">
                    <div className="size-14 bg-orange-50 rounded-2xl flex items-center justify-center text-[#ec5b13]">
                      <MapPin size={28} />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("px-3 py-1 rounded-full text-[10px] font-black uppercase",
                        occupancy >= 90 ? "bg-rose-100 text-rose-700" :
                        occupancy >= 60 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700")}>
                        {occupancy >= 90 ? 'Band' : occupancy >= 60 ? 'Qisman' : "Bo'sh"}
                      </span>
                      {isAdmin && (
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => openEditRoom(room)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Tahrirlash">
                            <Edit2 size={14} />
                          </button>
                          <button onClick={() => { setDeletingRoom(room); setIsRoomDeleteModalOpen(true); }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="O'chirish">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <h3 className="text-lg font-black text-slate-900 mb-4">{room.name}</h3>
                  <div className="space-y-3 text-sm">
                    {room.capacity && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Sig'imi</span>
                        <span className="font-bold">{room.capacity} ta o'rin</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500">Faol darslar</span>
                      <span className="font-bold">{roomSessions.length} ta</span>
                    </div>
                    {room.description && <p className="text-xs text-slate-400">{room.description}</p>}
                    <div className="pt-3 border-t border-slate-100">
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all",
                          occupancy >= 90 ? "bg-rose-500" : occupancy >= 60 ? "bg-amber-500" : "bg-emerald-500")}
                          style={{ width: `${occupancy}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Add Session Modal */}
      <Modal isOpen={isSessionModalOpen} onClose={() => setIsSessionModalOpen(false)}
        title="Yangi dars qo'shish"
        footer={
          <>
            <button onClick={() => setIsSessionModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSaveSession} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">Saqlash</button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Guruh *</label>
            <select value={sessionForm.group_id} onChange={e => setSessionForm(p => ({ ...p, group_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Guruhni tanlang</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'qituvchi *</label>
            <select value={sessionForm.teacher_id} onChange={e => setSessionForm(p => ({ ...p, teacher_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">O'qituvchini tanlang</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Xona</label>
            <select value={sessionForm.room_id} onChange={e => setSessionForm(p => ({ ...p, room_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Xonani tanlang</option>
              {rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Sarlavha (ixtiyoriy)</label>
            <input type="text" value={sessionForm.title} onChange={e => setSessionForm(p => ({ ...p, title: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" placeholder="Algebra darsi" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Sana *</label>
            <input type="date" value={sessionForm.start_date} onChange={e => setSessionForm(p => ({ ...p, start_date: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Boshlanish *</label>
            <input type="time" value={sessionForm.start_time} onChange={e => setSessionForm(p => ({ ...p, start_time: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Tugash *</label>
            <input type="time" value={sessionForm.end_time} onChange={e => setSessionForm(p => ({ ...p, end_time: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
          </div>
          <div className="md:col-span-2">
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={sessionForm.is_recurring}
                onChange={e => setSessionForm(p => ({ ...p, is_recurring: e.target.checked }))}
                className="w-4 h-4 accent-orange-500" />
              <span className="text-xs font-black text-slate-400 uppercase">Takroriy dars</span>
            </label>
          </div>
          {sessionForm.is_recurring && (
            <>
              <div className="md:col-span-2 space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase">Kunlar</label>
                <div className="flex flex-wrap gap-2">
                  {days.map(day => (
                    <button key={day.value} type="button" onClick={() => toggleRecurrenceDay(day.value)}
                      className={cn("px-4 py-2 rounded-xl border text-sm font-bold transition-all",
                        sessionForm.recurrence_days.includes(day.value)
                          ? "bg-[#ec5b13] border-[#ec5b13] text-white"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50")}>
                      {day.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-400 uppercase">Tugash sanasi</label>
                <input type="date" value={sessionForm.recurrence_end_date}
                  onChange={e => setSessionForm(p => ({ ...p, recurrence_end_date: e.target.value }))}
                  className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Add/Edit Room Modal */}
      <Modal isOpen={isRoomModalOpen} onClose={() => { setIsRoomModalOpen(false); setEditingRoom(null); }}
        title={editingRoom ? 'Xonani tahrirlash' : "Yangi xona qo'shish"}
        footer={
          <>
            <button onClick={() => { setIsRoomModalOpen(false); setEditingRoom(null); }}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSaveRoom}
              className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Xona nomi *</label>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
              <input type="text" value={roomForm.name} onChange={e => setRoomForm(p => ({ ...p, name: e.target.value }))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                placeholder="Masalan: 101-Xona" />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Sig'imi</label>
            <div className="relative">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
              <input type="number" value={roomForm.capacity} onChange={e => setRoomForm(p => ({ ...p, capacity: Number(e.target.value) }))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                placeholder="Masalan: 20" min={0} />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Tavsif (ixtiyoriy)</label>
            <input type="text" value={roomForm.description} onChange={e => setRoomForm(p => ({ ...p, description: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
              placeholder="IT Laboratoriya" />
          </div>
        </div>
      </Modal>

      {/* Delete Room Modal */}
      <Modal isOpen={isRoomDeleteModalOpen} onClose={() => { setIsRoomDeleteModalOpen(false); setDeletingRoom(null); }}
        title="Xonani o'chirish"
        footer={
          <>
            <button onClick={() => { setIsRoomDeleteModalOpen(false); setDeletingRoom(null); }}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleDeleteRoom}
              className="flex-1 py-3 bg-rose-600 text-white rounded-2xl text-sm font-bold">Ha, o'chirilsin</button>
          </>
        }
      >
        <div className="text-center py-4 space-y-2">
          <p className="text-slate-600">
            <span className="font-bold">"{deletingRoom?.name}"</span> xonasini o'chirmoqchisiz.
          </p>
          <p className="text-rose-500 text-sm font-bold">Bu amalni ortga qaytarib bo'lmaydi!</p>
        </div>
      </Modal>
    </div>
  );
};
