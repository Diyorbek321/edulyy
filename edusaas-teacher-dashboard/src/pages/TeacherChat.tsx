import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import { Send, Search, User, MessageSquare, RefreshCw } from 'lucide-react';
import { cn } from '../lib/utils';

interface ChatItem {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  text: string;
  is_edited: boolean;
  created_at: string;
}

export function TeacherChat() {
  const { user, token } = useAuth();
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [selectedChat, setSelectedChat] = useState<ChatItem | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingChats, setIsLoadingChats] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const ws = useRef<WebSocket | null>(null);

  // Fetch chats on mount
  useEffect(() => {
    fetchChats();
  }, []);

  const fetchChats = async () => {
    setIsLoadingChats(true);
    try {
      const res = await api.get('/chats');
      setChats(res.data);
    } catch (err) {
      console.error('Chatlarni yuklashda xatolik:', err);
    } finally {
      setIsLoadingChats(false);
    }
  };

  // When chat selected: fetch messages + connect WebSocket
  useEffect(() => {
    if (!selectedChat) return;

    // Close previous WS
    if (ws.current) {
      ws.current.close();
    }

    fetchMessages(selectedChat.id);
    connectWebSocket(selectedChat.id);

    return () => {
      if (ws.current) {
        ws.current.close();
        ws.current = null;
      }
    };
  }, [selectedChat]);

  const fetchMessages = async (chatId: string) => {
    setIsLoadingMessages(true);
    try {
      const res = await api.get(`/chats/${chatId}/messages`, {
        params: { page: 1, size: 100 },
      });
      // API returns newest first, reverse for display
      setMessages([...res.data].reverse());
    } catch (err) {
      console.error('Xabarlarni yuklashda xatolik:', err);
    } finally {
      setIsLoadingMessages(false);
    }
  };

  const connectWebSocket = (chatId: string) => {
    const storedToken = localStorage.getItem('token');
    if (!storedToken) return;

    try {
      const wsUrl = `ws://localhost:8000/api/v1/chats/ws/${chatId}?token=${storedToken}`;
      ws.current = new WebSocket(wsUrl);

      ws.current.onopen = () => {
        console.log('WebSocket ulandi:', chatId);
      };

      ws.current.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // Only add if not already in list (avoid duplicate from optimistic update)
          setMessages(prev => {
            const exists = prev.find(m => m.id === data.id);
            if (exists) return prev;
            return [...prev, {
              id: data.id,
              chat_id: data.chat_id,
              sender_id: data.sender_id,
              text: data.text,
              is_edited: false,
              created_at: data.created_at,
            }];
          });
        } catch (err) {
          console.error('WS xabar parse xatoligi:', err);
        }
      };

      ws.current.onerror = () => {
        console.log('WebSocket xatolik — REST API ga o\'tiladi');
      };

      ws.current.onclose = () => {
        console.log('WebSocket yopildi');
      };
    } catch (err) {
      console.error('WebSocket ulanishda xatolik:', err);
    }
  };

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedChat || isSending) return;

    const msgText = newMessage.trim();
    setNewMessage('');
    setIsSending(true);

    try {
      if (ws.current && ws.current.readyState === WebSocket.OPEN) {
        // Send via WebSocket
        ws.current.send(JSON.stringify({ text: msgText }));
        // Optimistic update
        const tempMsg: Message = {
          id: `temp-${Date.now()}`,
          chat_id: selectedChat.id,
          sender_id: user?.id || '',
          text: msgText,
          is_edited: false,
          created_at: new Date().toISOString(),
        };
        setMessages(prev => [...prev, tempMsg]);
      } else {
        // Fallback: REST API
        const res = await api.post(`/chats/${selectedChat.id}/messages`, { text: msgText });
        setMessages(prev => [...prev, res.data]);
      }
    } catch (err) {
      console.error('Xabar yuborishda xatolik:', err);
      setNewMessage(msgText); // restore
    } finally {
      setIsSending(false);
    }
  };

  const formatTime = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  const filteredChats = chats.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 h-[calc(100vh-8rem)] flex overflow-hidden">
      {/* Sidebar — Chats list */}
      <div className="w-72 border-r border-slate-100 flex flex-col flex-shrink-0">
        <div className="p-4 border-b border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-black text-slate-900">Chatlar</h2>
            <button onClick={fetchChats} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors">
              <RefreshCw size={16} className="text-slate-400" />
            </button>
          </div>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Qidirish..."
              className="w-full bg-slate-50 rounded-xl py-2.5 pl-9 pr-4 text-sm outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {isLoadingChats ? (
            <div className="space-y-2 p-4">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-16 bg-slate-100 rounded-xl animate-pulse"></div>
              ))}
            </div>
          ) : filteredChats.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <MessageSquare size={32} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm font-bold">Chatlar topilmadi</p>
              <p className="text-xs mt-1">Admin siz uchun chat yaratishi kerak</p>
            </div>
          ) : (
            filteredChats.map(chat => (
              <button
                key={chat.id}
                onClick={() => setSelectedChat(chat)}
                className={cn(
                  "w-full p-4 flex items-center gap-3 text-left transition-colors border-b border-slate-50",
                  selectedChat?.id === chat.id ? "bg-orange-50" : "hover:bg-slate-50"
                )}
              >
                <div className={cn(
                  "size-12 rounded-2xl flex items-center justify-center text-sm font-black flex-shrink-0",
                  selectedChat?.id === chat.id ? "bg-[#ec5b13] text-white" : "bg-slate-200 text-slate-600"
                )}>
                  {chat.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className={cn(
                    "font-bold truncate",
                    selectedChat?.id === chat.id ? "text-[#ec5b13]" : "text-slate-900"
                  )}>
                    {chat.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {new Date(chat.created_at).toLocaleDateString('uz-UZ')}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat Area */}
      {selectedChat ? (
        <div className="flex-1 flex flex-col min-w-0">
          {/* Chat Header */}
          <div className="p-4 border-b border-slate-100 flex items-center gap-3 bg-white">
            <div className="size-10 bg-[#ec5b13] rounded-xl flex items-center justify-center text-white font-black">
              {selectedChat.name.charAt(0)}
            </div>
            <div>
              <h2 className="font-black text-slate-900">{selectedChat.name}</h2>
              <p className="text-xs text-emerald-500 font-bold">
                {ws.current?.readyState === WebSocket.OPEN ? '● Jonli' : '○ Ulanmoqda...'}
              </p>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-slate-50/30">
            {isLoadingMessages ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className={cn("flex", i % 2 === 0 ? "justify-end" : "justify-start")}>
                    <div className="h-10 w-48 bg-slate-200 rounded-2xl animate-pulse"></div>
                  </div>
                ))}
              </div>
            ) : messages.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <MessageSquare size={40} className="mx-auto mb-3 opacity-20" />
                <p className="font-bold">Hali xabarlar yo'q</p>
                <p className="text-sm">Birinchi xabarni yuboring!</p>
              </div>
            ) : (
              messages.map(msg => {
                const isMe = msg.sender_id === user?.id;
                return (
                  <div key={msg.id} className={cn("flex", isMe ? "justify-end" : "justify-start")}>
                    {!isMe && (
                      <div className="size-8 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0 mr-2 self-end">
                        <User size={14} className="text-slate-500" />
                      </div>
                    )}
                    <div className={cn(
                      "max-w-[70%] rounded-2xl px-4 py-2.5",
                      isMe
                        ? "bg-[#ec5b13] text-white rounded-br-sm"
                        : "bg-white border border-slate-100 text-slate-900 rounded-bl-sm shadow-sm"
                    )}>
                      <p className="text-sm leading-relaxed">{msg.text}</p>
                      <span className={cn("text-[10px] mt-1 block", isMe ? "text-orange-200" : "text-slate-400")}>
                        {formatTime(msg.created_at)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Input */}
          <div className="p-4 bg-white border-t border-slate-100">
            <form onSubmit={handleSendMessage} className="flex items-center gap-3">
              <input
                type="text"
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                placeholder="Xabar yozing..."
                className="flex-1 bg-slate-50 rounded-2xl py-3 px-4 outline-none focus:ring-2 focus:ring-orange-500/20 text-sm"
              />
              <button
                type="submit"
                disabled={!newMessage.trim() || isSending}
                className="size-12 bg-[#ec5b13] text-white rounded-2xl flex items-center justify-center hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
              >
                <Send size={18} className="ml-0.5" />
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8">
          <MessageSquare size={64} className="mb-4 opacity-20" />
          <p className="font-bold text-lg">Chat tanlang</p>
          <p className="text-sm mt-1 text-center">
            Chap paneldan chatni tanlang va suhbatni boshlang
          </p>
        </div>
      )}
    </div>
  );
}
