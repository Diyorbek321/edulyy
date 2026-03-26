import React, { useState, useRef, useEffect } from 'react';
import { Search, Plus, Send, Users, UserPlus, MessageCircle, Info, Trash2, RefreshCw } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Modal } from '@/src/components/Modal';
import { api, WS_BASE_URL } from '@/src/lib/api';
import { useAuth } from '@/src/contexts/AuthContext';

interface Chat {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  sender_name?: string;
  text: string;
  is_edited: boolean;
  created_at: string;
}

// user_id ni saqlaydigan interface
interface PersonOption {
  id: string;       // teacher.id yoki student.id
  user_id: string;  // backend /chats/:id/members ga shu ketadi
  name: string;
  type: 'teacher' | 'student';
}

export const Chat = () => {
  const { user } = useAuth();

  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMsgs, setIsLoadingMsgs] = useState(false);

  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [newChatName, setNewChatName] = useState('');

  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [allPersons, setAllPersons] = useState<PersonOption[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [isAddingMembers, setIsAddingMembers] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const ws = useRef<WebSocket | null>(null);

  const activeChat = chats.find(c => c.id === activeChatId);

  // ── Fetch chats ────────────────────────────────────────────────────────────
  const fetchChats = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/chats');
      setChats(res.data);
    } catch (err) {
      console.error('Chatlarni yuklashda xatolik:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchChats(); }, []);

  // ── Fetch messages + WebSocket ────────────────────────────────────────────
  useEffect(() => {
    if (!activeChatId) return;
    if (ws.current) ws.current.close();
    fetchMessages(activeChatId);
    connectWs(activeChatId);
    return () => { if (ws.current) ws.current.close(); };
  }, [activeChatId]);

  const fetchMessages = async (chatId: string) => {
    setIsLoadingMsgs(true);
    try {
      const res = await api.get(`/chats/${chatId}/messages`, { params: { page: 1, size: 100 } });
      setMessages([...res.data].reverse());
    } catch (err) {
      console.error('Xabarlarni yuklashda xatolik:', err);
    } finally {
      setIsLoadingMsgs(false);
    }
  };

const connectWs = (chatId: string) => {
  const token = localStorage.getItem('token');
  if (!token || !chatId) {
    console.error("Token yoki chatId yo'q");
    return;
  }

  if (ws.current) {
    ws.current.close();
  }

  const wsUrl = `${WS_BASE_URL}/chats/ws/${chatId}?token=${token}`;
  console.log("🔌 WebSocket ulanishga urinmoqda:", wsUrl);

  try {
    ws.current = new WebSocket(wsUrl);

    ws.current.onopen = () => {
      console.log(`✅ WebSocket muvaffaqiyatli ulandi! Chat: ${chatId}`);
    };

    ws.current.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        console.log("📨 Yangi xabar keldi (WS):", data);

        setMessages(prev => {
          if (prev.some(m => m.id === data.id)) return prev;
          return [...prev, data];
        });
      } catch (err) {
        console.error("WS message parse xatosi:", err);
      }
    };

    ws.current.onerror = (error) => {
      console.error("❌ WebSocket ERROR:", error);
    };

    ws.current.onclose = (event) => {
      console.log(`🔌 WebSocket yopildi. Code: ${event.code}, Reason: ${event.reason || 'No reason'}`);
    };

  } catch (err) {
    console.error("WebSocket yaratishda xatolik:", err);
  }
};

  // ── Send message ──────────────────────────────────────────────────────────
  const handleSendMessage = async (e?: React.FormEvent) => {
  e?.preventDefault();
  if (!newMessage.trim() || !activeChatId || !user) return;

  const text = newMessage.trim();
  const tempId = `temp-${Date.now()}`;
  const tempMessage: Message = {
    id: tempId,
    chat_id: activeChatId,
    sender_id: user.id,
    text,
    is_edited: false,
    created_at: new Date().toISOString(),
  };

  setNewMessage('');
  setMessages(prev => [...prev, tempMessage]);   // Optimistik UI

  try {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ text }));
      console.log("📤 Xabar WebSocket orqali yuborildi");
    } else {
      console.warn("WebSocket ochiq emas, HTTP orqali yuborilmoqda...");
      const res = await api.post(`/chats/${activeChatId}/messages`, { text });
      // HTTP orqali kelgan xabarni temp ni almashtirish
      setMessages(prev => prev.map(m => m.id === tempId ? res.data : m));
    }
  } catch (err) {
    console.error('Xabar yuborishda xatolik:', err);
    // Temp xabarni olib tashlash
    setMessages(prev => prev.filter(m => m.id !== tempId));
  }
};
  // ── Create chat ───────────────────────────────────────────────────────────
  const handleCreateChat = async () => {
    if (!newChatName.trim()) { alert('Chat nomini kiriting!'); return; }
    try {
      const res = await api.post('/chats', { name: newChatName.trim() });
      setChats(prev => [res.data, ...prev]);
      setActiveChatId(res.data.id);
      setNewChatName('');
      setIsNewChatModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Chat yaratishda xatolik');
    }
  };

  // ── Delete chat ───────────────────────────────────────────────────────────
  const handleDeleteChat = async (chatId: string) => {
    if (!confirm("Chatni o'chirmoqchimisiz?")) return;
    try {
      await api.delete(`/chats/${chatId}`);
      setChats(prev => prev.filter(c => c.id !== chatId));
      if (activeChatId === chatId) setActiveChatId(null);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Chat o'chirishda xatolik");
    }
  };

  // ── Add members ───────────────────────────────────────────────────────────
  // Backend: POST /chats/{id}/members { user_id: "uuid" }
  // user_id = teacher.user_id yoki student.user_id (Users jadvalidagi id)
  const openAddMember = async () => {
    setSelectedUserIds([]);
    setMemberSearch('');
    try {
      const [teachersRes, studentsRes] = await Promise.all([
        api.get('/teachers'),
        api.get('/students'),
      ]);

      const persons: PersonOption[] = [
        // O'qituvchilar — teacher.user_id ni ishlatamiz
        ...teachersRes.data
          .filter((t: any) => t.user_id) // user_id bo'lgan teacherlar
          .map((t: any) => ({
            id: t.id,
            user_id: t.user_id, // ← backend shu kutadi
            name: t.name,
            type: 'teacher' as const,
          })),
        // O'quvchilar — student.user_id ni ishlatamiz
        ...studentsRes.data
          .filter((s: any) => s.user_id) // user_id bo'lgan studentlar
          .map((s: any) => ({
            id: s.id,
            user_id: s.user_id, // ← backend shu kutadi
            name: s.name,
            type: 'student' as const,
          })),
      ];

      setAllPersons(persons);
    } catch (err) {
      console.error('Yuklashda xatolik:', err);
    }
    setIsAddMemberModalOpen(true);
  };

  const handleAddMembers = async () => {
    if (!activeChatId || selectedUserIds.length === 0) {
      alert("Kamida bitta a'zo tanlang!"); return;
    }
    setIsAddingMembers(true);
    let successCount = 0;
    let failCount = 0;

    for (const userId of selectedUserIds) {
      try {
        // Backend faqat { user_id } kutadi
        await api.post(`/chats/${activeChatId}/members`, { user_id: userId });
        successCount++;
      } catch (err: any) {
        console.error(`user_id ${userId} qo'shishda xatolik:`, err.response?.data);
        failCount++;
      }
    }

    setIsAddingMembers(false);
    setIsAddMemberModalOpen(false);
    setSelectedUserIds([]);

    if (successCount > 0) {
      alert(`✅ ${successCount} ta a'zo qo'shildi!${failCount > 0 ? `\n⚠️ ${failCount} ta qo'shilmadi (allaqachon a'zo bo'lishi mumkin).` : ''}`);
    } else {
      alert("⚠️ Hech kim qo'shilmadi. Ular allaqachon a'zo bo'lishi mumkin.");
    }
  };

  const filteredPersons = allPersons.filter(p =>
    p.name.toLowerCase().includes(memberSearch.toLowerCase())
  );
  const filteredTeachers = filteredPersons.filter(p => p.type === 'teacher');
  const filteredStudents = filteredPersons.filter(p => p.type === 'student');

  const filteredChats = chats.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatTime = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
      <Header />

      <main className="flex-1 flex overflow-hidden max-w-[1440px] mx-auto w-full p-4 md:p-6 lg:p-8 gap-6">

        {/* Sidebar */}
        <div className={cn(
          "w-full md:w-80 lg:w-96 flex-shrink-0 bg-white rounded-3xl border border-slate-200 shadow-sm flex flex-col overflow-hidden",
          activeChatId ? "hidden md:flex" : "flex"
        )}>
          <div className="p-6 border-b border-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-black text-slate-900">Guruh chatlari</h2>
              <div className="flex items-center gap-2">
                <button onClick={fetchChats}
                  className="size-9 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-center">
                  <RefreshCw size={16} className="text-slate-400" />
                </button>
                <button onClick={() => setIsNewChatModalOpen(true)}
                  className="size-9 bg-orange-50 text-[#ec5b13] hover:bg-[#ec5b13] hover:text-white rounded-xl flex items-center justify-center transition-colors">
                  <Plus size={18} />
                </button>
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                placeholder="Chat qidirish..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {isLoading ? (
              <div className="space-y-2 p-2">
                {[1,2,3].map(i => <div key={i} className="h-16 bg-slate-100 rounded-2xl animate-pulse" />)}
              </div>
            ) : filteredChats.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <MessageCircle size={32} className="mx-auto mb-2 opacity-30" />
                <p className="text-sm font-bold">Chatlar topilmadi</p>
              </div>
            ) : filteredChats.map(chat => (
              <div key={chat.id} className="group relative">
                <button onClick={() => setActiveChatId(chat.id)}
                  className={cn(
                    "w-full flex items-center gap-4 p-3 rounded-2xl transition-all text-left pr-10",
                    activeChatId === chat.id
                      ? "bg-[#ec5b13] text-white shadow-md shadow-orange-200"
                      : "hover:bg-slate-50 text-slate-900"
                  )}>
                  <div className={cn(
                    "size-12 rounded-xl flex items-center justify-center flex-shrink-0 font-black text-lg",
                    activeChatId === chat.id ? "bg-white/20 text-white" : "bg-orange-50 text-[#ec5b13]"
                  )}>
                    {chat.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className={cn("text-sm font-black truncate",
                      activeChatId === chat.id ? "text-white" : "text-slate-900")}>
                      {chat.name}
                    </h4>
                    <p className={cn("text-xs",
                      activeChatId === chat.id ? "text-white/70" : "text-slate-400")}>
                      {new Date(chat.created_at).toLocaleDateString('uz-UZ')}
                    </p>
                  </div>
                </button>
                <button onClick={() => handleDeleteChat(chat.id)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                  title="O'chirish">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className={cn(
          "flex-1 bg-white rounded-3xl border border-slate-200 shadow-sm flex flex-col overflow-hidden",
          !activeChatId ? "hidden md:flex items-center justify-center bg-slate-50/50" : "flex"
        )}>
          {!activeChatId ? (
            <div className="text-center space-y-4">
              <div className="size-20 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm text-slate-300">
                <MessageCircle size={40} />
              </div>
              <p className="text-slate-500 font-bold">Chatni boshlash uchun guruhni tanlang</p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="h-20 border-b border-slate-100 px-6 flex items-center justify-between bg-white flex-shrink-0">
                <div className="flex items-center gap-4">
                  <div className="size-12 rounded-xl bg-orange-50 text-[#ec5b13] flex items-center justify-center font-black text-lg">
                    {activeChat?.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-900">{activeChat?.name}</h3>
                    <p className="text-xs font-bold text-slate-500">{messages.length} ta xabar</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={openAddMember}
                    className="p-2.5 text-slate-400 hover:text-[#ec5b13] hover:bg-orange-50 rounded-xl transition-colors"
                    title="A'zo qo'shish">
                    <UserPlus size={20} />
                  </button>
                  <button onClick={() => setIsGroupInfoOpen(!isGroupInfoOpen)}
                    className={cn("p-2.5 rounded-xl transition-colors",
                      isGroupInfoOpen ? "text-[#ec5b13] bg-orange-50" : "text-slate-400 hover:text-[#ec5b13] hover:bg-orange-50")}>
                    <Info size={20} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-hidden flex">
                {/* Messages */}
                <div className="flex-1 flex flex-col bg-slate-50/30">
                  <div className="flex-1 overflow-y-auto p-6 space-y-4">
                    {isLoadingMsgs ? (
                      <div className="space-y-3">
                        {[1,2,3].map(i => (
                          <div key={i} className={cn("flex", i%2===0 ? "justify-end":"justify-start")}>
                            <div className="h-10 w-48 bg-slate-200 rounded-2xl animate-pulse" />
                          </div>
                        ))}
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="text-center py-12 text-slate-400">
                        <MessageCircle size={40} className="mx-auto mb-3 opacity-20" />
                        <p className="font-bold">Hali xabarlar yo'q</p>
                        <p className="text-sm">Birinchi xabarni yuboring!</p>
                      </div>
                    ) : messages.map((msg, idx) => {
                      const isMe = msg.sender_id === user?.id;
                      const showSender = !isMe && (idx === 0 || messages[idx-1].sender_id !== msg.sender_id);
                      return (
                        <div key={msg.id} className={cn("flex flex-col", isMe ? "items-end":"items-start")}>
                          {showSender && (
                            <span className="text-xs font-black text-slate-500 ml-1 mb-1">
                              {msg.sender_name || 'Foydalanuvchi'}
                            </span>
                          )}
                          <div className={cn(
                            "max-w-[75%] rounded-2xl px-5 py-3",
                            isMe
                              ? "bg-[#ec5b13] text-white rounded-tr-sm"
                              : "bg-white border border-slate-200 text-slate-700 rounded-tl-sm shadow-sm"
                          )}>
                            <p className="text-sm leading-relaxed">{msg.text}</p>
                            <span className={cn("text-[10px] mt-1 block text-right",
                              isMe ? "text-white/70" : "text-slate-400")}>
                              {formatTime(msg.created_at)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Input */}
                  <div className="p-4 bg-white border-t border-slate-100">
                    <form onSubmit={handleSendMessage} className="flex items-end gap-3">
                      <div className="flex-1 bg-slate-50 rounded-2xl border border-slate-200 focus-within:border-orange-300 focus-within:ring-4 focus-within:ring-orange-500/10 transition-all">
                        <textarea
                          value={newMessage}
                          onChange={e => setNewMessage(e.target.value)}
                          onKeyDown={e => { if (e.key==='Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }}}
                          placeholder="Xabar yozing..."
                          className="w-full bg-transparent border-none px-4 py-3 outline-none text-sm font-medium resize-none max-h-32 min-h-[44px]"
                          rows={1}
                        />
                      </div>
                      <button type="submit" disabled={!newMessage.trim()}
                        className="p-3 bg-[#ec5b13] text-white rounded-2xl hover:bg-orange-600 disabled:opacity-50 transition-all shadow-md shadow-orange-200">
                        <Send size={20} />
                      </button>
                    </form>
                  </div>
                </div>

                {/* Info sidebar */}
                {isGroupInfoOpen && (
                  <div className="w-64 border-l border-slate-100 bg-white flex flex-col flex-shrink-0">
                    <div className="p-5 border-b border-slate-100">
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">Guruh ma'lumoti</h3>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <p className="text-xs text-slate-400 font-bold uppercase mb-1">Chat nomi</p>
                        <p className="font-bold text-slate-900 text-sm">{activeChat?.name}</p>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <p className="text-xs text-slate-400 font-bold uppercase mb-1">Yaratilgan</p>
                        <p className="font-bold text-slate-900 text-sm">
                          {activeChat ? new Date(activeChat.created_at).toLocaleDateString('uz-UZ') : '—'}
                        </p>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <p className="text-xs text-slate-400 font-bold uppercase mb-1">Xabarlar</p>
                        <p className="font-bold text-slate-900 text-sm">{messages.length} ta</p>
                      </div>
                      <button onClick={openAddMember}
                        className="w-full py-2.5 bg-orange-50 text-[#ec5b13] rounded-xl text-sm font-bold hover:bg-orange-100 flex items-center justify-center gap-2">
                        <UserPlus size={16} />
                        A'zo qo'shish
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {/* New Chat Modal */}
      <Modal isOpen={isNewChatModalOpen} onClose={() => setIsNewChatModalOpen(false)}
        title="Yangi guruh chati"
        footer={
          <>
            <button onClick={() => setIsNewChatModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleCreateChat} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold">Yaratish</button>
          </>
        }
      >
        <div className="space-y-1">
          <label className="text-xs font-black text-slate-400 uppercase">Guruh nomi *</label>
          <div className="relative">
            <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
            <input type="text" value={newChatName} onChange={e => setNewChatName(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
              placeholder="Masalan: Backend Pro #1"
              onKeyDown={e => e.key === 'Enter' && handleCreateChat()}
            />
          </div>
        </div>
      </Modal>

      {/* Add Member Modal */}
      <Modal isOpen={isAddMemberModalOpen} onClose={() => setIsAddMemberModalOpen(false)}
        title="Chat ga a'zo qo'shish" className="max-w-2xl"
        footer={
          <>
            <button onClick={() => setIsAddMemberModalOpen(false)}
              className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">
              Bekor qilish
            </button>
            <button onClick={handleAddMembers} disabled={isAddingMembers || selectedUserIds.length === 0}
              className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold disabled:opacity-50">
              {isAddingMembers
                ? 'Qo\'shilmoqda...'
                : selectedUserIds.length > 0
                  ? `${selectedUserIds.length} ta a'zo qo'shish`
                  : "A'zo tanlang"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Tushuntirish */}
          <div className="p-3 bg-blue-50 rounded-xl text-xs text-blue-700 font-bold">
            💡 Faqat tizimga ulangan (user_id si bor) o'qituvchi va o'quvchilar ko'rsatiladi
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input type="text" value={memberSearch} onChange={e => setMemberSearch(e.target.value)}
              placeholder="Ism bo'yicha qidirish..."
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border-none rounded-xl outline-none text-sm font-bold" />
          </div>

          {allPersons.length === 0 ? (
            <p className="text-center text-slate-400 py-6 text-sm">Yuklanmoqda...</p>
          ) : (
            <>
              {/* Teachers */}
              {filteredTeachers.length > 0 && (
                <div>
                  <p className="text-xs font-black text-slate-400 uppercase mb-2">
                    O'qituvchilar ({filteredTeachers.length} ta)
                  </p>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {filteredTeachers.map(p => (
                      <label key={p.user_id}
                        className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox"
                          checked={selectedUserIds.includes(p.user_id)}
                          onChange={e => setSelectedUserIds(prev =>
                            e.target.checked ? [...prev, p.user_id] : prev.filter(id => id !== p.user_id)
                          )}
                          className="accent-orange-500 w-4 h-4" />
                        <div className="size-8 bg-orange-100 rounded-lg flex items-center justify-center text-[#ec5b13] font-black text-xs flex-shrink-0">
                          {p.name.charAt(0)}
                        </div>
                        <span className="text-sm font-bold text-slate-900">{p.name}</span>
                        <span className="text-xs text-slate-400 ml-auto">O'qituvchi</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Students */}
              {filteredStudents.length > 0 && (
                <div>
                  <p className="text-xs font-black text-slate-400 uppercase mb-2">
                    O'quvchilar ({filteredStudents.length} ta)
                  </p>
                  <div className="space-y-1 max-h-52 overflow-y-auto">
                    {filteredStudents.map(p => (
                      <label key={p.user_id}
                        className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox"
                          checked={selectedUserIds.includes(p.user_id)}
                          onChange={e => setSelectedUserIds(prev =>
                            e.target.checked ? [...prev, p.user_id] : prev.filter(id => id !== p.user_id)
                          )}
                          className="accent-orange-500 w-4 h-4" />
                        <div className="size-8 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600 font-black text-xs flex-shrink-0">
                          {p.name.charAt(0)}
                        </div>
                        <span className="text-sm font-bold text-slate-900">{p.name}</span>
                        <span className="text-xs text-slate-400 ml-auto">O'quvchi</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {filteredTeachers.length === 0 && filteredStudents.length === 0 && (
                <p className="text-center text-slate-400 py-4 text-sm">"{memberSearch}" bo'yicha hech kim topilmadi</p>
              )}
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};
