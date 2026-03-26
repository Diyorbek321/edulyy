import React, { useState, useEffect } from 'react';
import {
  MessageSquare, Search, Send, Users, AlertCircle,
  CheckCircle2, Clock, User, Plus, Edit2, Trash2
} from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Modal } from '@/src/components/Modal';
import { api } from '@/src/lib/api';
import type { SmsTemplate, SmsLog, Student } from '@/src/types';

export const SMS = () => {
  const [activeTab, setActiveTab] = useState('Yangi xabar');
  const [history, setHistory] = useState<SmsLog[]>([]);
  const [templates, setTemplates] = useState<SmsTemplate[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [isEditTemplateOpen, setIsEditTemplateOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SmsTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState({ name: '', body: '' });

  const [formData, setFormData] = useState({
    recipientType: 'individual',
    student_id: '',
    customPhone: '',
    body: '',
  });

  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [historyRes, templatesRes, studentsRes] = await Promise.all([
        api.get('/sms/history'),
        api.get('/sms/templates'),
        api.get('/students'),
      ]);
      setHistory(historyRes.data);
      setTemplates(templatesRes.data);
      setStudents(studentsRes.data);
    } catch (err) {
      console.error('Yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  // Get phone number(s) to send to
  const getRecipients = (): string[] => {
    if (formData.recipientType === 'individual') {
      if (formData.student_id) {
        const student = students.find(s => s.id === formData.student_id);
        return student?.phone ? [student.phone] : [];
      }
      if (formData.customPhone) return [formData.customPhone];
      return [];
    }
    if (formData.recipientType === 'all') {
      return students.filter(s => s.phone).map(s => s.phone!);
    }
    // debtors — students with debt (balance < 0)
    if (formData.recipientType === 'debtors') {
      return students.filter(s => s.phone && (s.balance || 0) < 0).map(s => s.phone!);
    }
    return [];
  };

  const handleSendSMS = async () => {
    if (!formData.body.trim()) { alert("Xabar matni majburiy!"); return; }
    const recipients = getRecipients();
    if (recipients.length === 0) {
      alert("Hech qanday qabul qiluvchi topilmadi. Telefon raqamini tekshiring.");
      return;
    }
    setIsSending(true);
    try {
      await api.post('/sms/send', {
        recipients,
        body: formData.body,
      });
      alert(`SMS muvaffaqiyatli yuborildi! (${recipients.length} ta)`);
      setFormData({ recipientType: 'individual', student_id: '', customPhone: '', body: '' });
      // Refresh history
      const res = await api.get('/sms/history');
      setHistory(res.data);
      setActiveTab('Tarix');
    } catch (err: any) {
      alert(err.response?.data?.detail || "SMS yuborishda xatolik");
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!templateForm.name || !templateForm.body) { alert("Nom va matn majburiy!"); return; }
    try {
      if (editingTemplate) {
        const res = await api.put(`/sms/templates/${editingTemplate.id}`, templateForm);
        setTemplates(prev => prev.map(t => t.id === editingTemplate.id ? res.data : t));
      } else {
        const res = await api.post('/sms/templates', templateForm);
        setTemplates(prev => [...prev, res.data]);
      }
      setIsEditTemplateOpen(false);
      setEditingTemplate(null);
    } catch (err: any) {
      alert(err.response?.data?.detail || "Saqlashda xatolik");
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm("Shablonni o'chirmoqchimisiz?")) return;
    try {
      await api.delete(`/sms/templates/${id}`);
      setTemplates(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error("O'chirishda xatolik");
    }
  };

  const applyTemplate = (body: string) => {
    setFormData(prev => ({ ...prev, body }));
    setIsTemplateModalOpen(false);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'sent': case 'sent_dev': case 'delivered': return <CheckCircle2 size={16} className="text-emerald-500" />;
      case 'queued': case 'pending': return <Clock size={16} className="text-amber-500" />;
      default: return <AlertCircle size={16} className="text-rose-500" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'sent': case 'sent_dev': case 'delivered': return 'Yuborildi';
      case 'queued': case 'pending': return 'Kutilmoqda';
      case 'failed': return 'Xatolik';
      default: return status;
    }
  };

  const filteredHistory = history.filter(h =>
    h.recipient.includes(searchQuery) || h.body.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const recipientCount = getRecipients().length;

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">SMS Xabarnoma</h2>
            <p className="text-sm text-slate-500 mt-1">O'quvchilarga SMS yuborish tizimi</p>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-2xl">
            {['Yangi xabar', 'Tarix', 'Shablonlar'].map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={cn("px-5 py-2.5 rounded-xl text-sm font-bold transition-all",
                  activeTab === tab ? "bg-white text-slate-900 shadow-sm" : "text-slate-500")}>
                {tab}
              </button>
            ))}
          </div>
        </div>

        {activeTab === 'Yangi xabar' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-6">

                {/* Step 1: Recipient */}
                <div className="space-y-4">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">1. Qabul qiluvchini tanlang</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {[
                      { id: 'individual', label: 'Bitta o\'quvchi', icon: User },
                      { id: 'debtors', label: 'Qarzdorlar', icon: AlertCircle },
                      { id: 'all', label: 'Barchaga', icon: Users },
                    ].map(type => (
                      <button key={type.id}
                        onClick={() => setFormData(p => ({ ...p, recipientType: type.id, student_id: '', customPhone: '' }))}
                        className={cn("flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all",
                          formData.recipientType === type.id
                            ? "border-[#ec5b13] bg-orange-50 text-[#ec5b13]"
                            : "border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200")}>
                        <type.icon size={24} />
                        <span className="text-xs font-bold">{type.label}</span>
                      </button>
                    ))}
                  </div>

                  {formData.recipientType === 'individual' && (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="text-xs font-black text-slate-400 uppercase">O'quvchini tanlang</label>
                        <select value={formData.student_id}
                          onChange={e => setFormData(p => ({ ...p, student_id: e.target.value, customPhone: '' }))}
                          className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
                          <option value="">O'quvchini tanlang</option>
                          {students.map(s => (
                            <option key={s.id} value={s.id}>{s.name} {s.phone ? `(${s.phone})` : '(tel yo\'q)'}</option>
                          ))}
                        </select>
                      </div>
                      <div className="text-center text-xs text-slate-400 font-bold">— yoki —</div>
                      <div className="space-y-1">
                        <label className="text-xs font-black text-slate-400 uppercase">Telefon raqami (qo'lda)</label>
                        <input type="tel" value={formData.customPhone}
                          onChange={e => setFormData(p => ({ ...p, customPhone: e.target.value, student_id: '' }))}
                          className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
                          placeholder="+998901234567" />
                      </div>
                    </div>
                  )}

                  {(formData.recipientType === 'all' || formData.recipientType === 'debtors') && (
                    <div className="p-3 bg-amber-50 rounded-xl text-sm font-bold text-amber-800">
                      {formData.recipientType === 'all'
                        ? `Barcha ${students.filter(s => s.phone).length} ta o'quvchiga yuboriladi`
                        : `${students.filter(s => s.phone && (s.balance || 0) < 0).length} ta qarzdor o'quvchiga yuboriladi`}
                    </div>
                  )}
                </div>

                {/* Step 2: Message */}
                <div className="space-y-4 pt-6 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">2. Xabar matni</h3>
                    <button onClick={() => setIsTemplateModalOpen(true)}
                      className="text-xs font-bold text-[#ec5b13] hover:underline">
                      Shablondan tanlash
                    </button>
                  </div>
                  <div className="relative">
                    <textarea value={formData.body}
                      onChange={e => setFormData(p => ({ ...p, body: e.target.value }))}
                      placeholder="Xabar matnini kiriting..."
                      className="w-full p-4 bg-slate-50 border-none rounded-2xl outline-none font-medium text-sm resize-none h-40"
                    />
                    <div className="absolute bottom-4 right-4 text-xs font-bold text-slate-400">
                      {formData.body.length} belgi
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-100 flex justify-end">
                  <button onClick={handleSendSMS} disabled={isSending || !formData.body}
                    className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-8 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200">
                    <Send size={18} />
                    {isSending ? 'Yuborilmoqda...' : `Yuborish${recipientCount > 0 ? ` (${recipientCount} ta)` : ''}`}
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                <h3 className="text-sm font-black text-slate-400 uppercase tracking-wider mb-4">Ma'lumot</h3>
                <ul className="space-y-3 text-sm font-medium text-slate-600">
                  <li className="flex items-start gap-2">
                    <div className="mt-1 size-1.5 rounded-full bg-[#ec5b13] flex-shrink-0"></div>
                    <p>Bitta SMS — 160 belgigacha</p>
                  </li>
                  <li className="flex items-start gap-2">
                    <div className="mt-1 size-1.5 rounded-full bg-[#ec5b13] flex-shrink-0"></div>
                    <p>Telefon raqami yo'q o'quvchilarga SMS yuborilmaydi</p>
                  </li>
                  <li className="flex items-start gap-2">
                    <div className="mt-1 size-1.5 rounded-full bg-[#ec5b13] flex-shrink-0"></div>
                    <p>Tizim dev rejimida SMS aslida yuborilmaydi, logga yoziladi</p>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'Tarix' && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/50">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Telefon yoki matn bo'yicha qidirish"
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl outline-none text-sm font-medium" />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Telefon</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Xabar</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Sana</th>
                    <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredHistory.length === 0 ? (
                    <tr><td colSpan={4} className="text-center py-12 text-slate-400">SMS tarixi topilmadi</td></tr>
                  ) : filteredHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 font-bold text-sm text-slate-900">{item.recipient}</td>
                      <td className="px-6 py-4 text-sm text-slate-600 max-w-sm truncate">{item.body}</td>
                      <td className="px-6 py-4 text-sm text-slate-500">
                        {new Date(item.sent_at).toLocaleDateString('uz-UZ')}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {getStatusIcon(item.status)}
                          <span className="text-xs font-bold text-slate-700">{getStatusLabel(item.status)}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'Shablonlar' && (
          <div className="space-y-6">
            <div className="flex justify-end">
              <button onClick={() => { setEditingTemplate(null); setTemplateForm({ name: '', body: '' }); setIsEditTemplateOpen(true); }}
                className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-orange-200 text-sm">
                <Plus size={18} />
                Shablon qo'shish
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {templates.length === 0 ? (
                <div className="col-span-3 text-center py-20 text-slate-400">Shablonlar topilmadi</div>
              ) : templates.map(template => (
                <div key={template.id} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl transition-all group">
                  <div className="flex justify-between items-start mb-4">
                    <div className="size-12 bg-orange-50 text-[#ec5b13] rounded-2xl flex items-center justify-center">
                      <MessageSquare size={24} />
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => { setEditingTemplate(template); setTemplateForm({ name: template.name, body: template.body }); setIsEditTemplateOpen(true); }}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => handleDeleteTemplate(template.id)}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <h4 className="text-lg font-black text-slate-900 mb-2">{template.name}</h4>
                  <p className="text-sm text-slate-600 line-clamp-3">{template.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Template Picker Modal */}
      <Modal isOpen={isTemplateModalOpen} onClose={() => setIsTemplateModalOpen(false)} title="Shablon tanlash"
        footer={<button onClick={() => setIsTemplateModalOpen(false)} className="w-full py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Yopish</button>}
      >
        <div className="space-y-3">
          {templates.length === 0 ? (
            <p className="text-slate-400 text-sm text-center py-8">Shablonlar yo'q. Avval shablon yarating.</p>
          ) : templates.map(template => (
            <div key={template.id} onClick={() => applyTemplate(template.body)}
              className="p-4 rounded-2xl border border-slate-200 hover:border-[#ec5b13]/30 hover:bg-orange-50/30 transition-all cursor-pointer group">
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-sm font-black text-slate-900">{template.name}</h4>
                <span className="text-xs font-bold text-[#ec5b13] opacity-0 group-hover:opacity-100">Tanlash</span>
              </div>
              <p className="text-sm text-slate-600 line-clamp-2">{template.body}</p>
            </div>
          ))}
        </div>
      </Modal>

      {/* Edit Template Modal */}
      <Modal isOpen={isEditTemplateOpen} onClose={() => setIsEditTemplateOpen(false)}
        title={editingTemplate ? 'Shablonni tahrirlash' : "Yangi shablon"}
        footer={
          <>
            <button onClick={() => setIsEditTemplateOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSaveTemplate} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Shablon nomi *</label>
            <input type="text" value={templateForm.name} onChange={e => setTemplateForm(p => ({ ...p, name: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
              placeholder="Masalan: Qarzdorlik eslatmasi" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Xabar matni *</label>
            <div className="relative">
              <textarea value={templateForm.body} onChange={e => setTemplateForm(p => ({ ...p, body: e.target.value }))}
                className="w-full p-4 bg-slate-50 border-none rounded-xl outline-none font-medium text-sm resize-none h-32"
                placeholder="Hurmatli o'quvchi, ..." />
              <div className="absolute bottom-3 right-3 text-xs text-slate-400">{templateForm.body.length} belgi</div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
