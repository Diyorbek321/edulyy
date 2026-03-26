import React, { useState, useEffect } from 'react';
import { Plus, Gift, Coins, Search, Edit2, Trash2 } from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { Reward, RewardCreate, Student, CoinTransaction, RewardPurchase } from '@/src/types';
import { Modal } from '@/src/components/Modal';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/contexts/AuthContext';

export const Gamification = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [rewards, setRewards] = useState<Reward[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [purchases, setPurchases] = useState<RewardPurchase[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);
  const [isCoinModalOpen, setIsCoinModalOpen] = useState(false);
  const [isRedeemModalOpen, setIsRedeemModalOpen] = useState(false);
  const [editingReward, setEditingReward] = useState<Reward | null>(null);

  const [rewardForm, setRewardForm] = useState({ name: '', description: '', cost_coins: 0, stock: 0 });
  const [coinForm, setCoinForm] = useState({ student_id: '', amount: 0, reason: '' });
  const [redeemForm, setRedeemForm] = useState({ student_id: '', reward_id: '' });

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [rewardsRes, studentsRes, purchasesRes] = await Promise.all([
        api.get('/rewards'),
        api.get('/students'),
        api.get('/gamification/purchases'),
      ]);
      setRewards(rewardsRes.data);
      setStudents(studentsRes.data);
      setPurchases(purchasesRes.data);
    } catch (err) {
      console.error('Yuklashda xatolik');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const getStudentName = (id: string) => students.find(s => s.id === id)?.name || '—';
  const getStudentCoins = (id: string) => students.find(s => s.id === id)?.coins || 0;
  const getRewardName = (id: string) => rewards.find(r => r.id === id)?.name || '—';

  const handleSaveReward = async () => {
    if (!rewardForm.name) { alert("Sovg'a nomi majburiy!"); return; }
    try {
      if (editingReward) {
        const res = await api.put(`/rewards/${editingReward.id}`, rewardForm);
        setRewards(prev => prev.map(r => r.id === editingReward.id ? res.data : r));
      } else {
        const res = await api.post('/rewards', rewardForm);
        setRewards(prev => [...prev, res.data]);
      }
      setIsRewardModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Saqlashda xatolik');
    }
  };

  const handleDeleteReward = async (id: string) => {
    if (!confirm("Sovg'ani o'chirmoqchimisiz?")) return;
    try {
      await api.delete(`/rewards/${id}`);
      setRewards(prev => prev.filter(r => r.id !== id));
    } catch (err) {
      console.error("O'chirishda xatolik");
    }
  };

  const handleAddCoins = async () => {
    if (!coinForm.student_id || coinForm.amount === 0) { alert("O'quvchi va miqdor majburiy!"); return; }
    try {
      await api.post('/gamification/coins', coinForm);
      await fetchAll(); // refresh to update coin counts
      setIsCoinModalOpen(false);
      alert("Koinlar muvaffaqiyatli yangilandi!");
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Xatolik yuz berdi');
    }
  };

  const handleRedeem = async () => {
    if (!redeemForm.student_id || !redeemForm.reward_id) { alert("O'quvchi va sovg'ani tanlang!"); return; }
    try {
      await api.post('/gamification/purchases', redeemForm);
      await fetchAll();
      setIsRedeemModalOpen(false);
      alert("Sovg'a muvaffaqiyatli berildi!");
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Xatolik yuz berdi');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />
      <main className="flex-1 overflow-y-auto p-8 space-y-6 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Gamifikatsiya</h2>
            <p className="text-sm text-slate-500 mt-1">Koinlar va mukofotlar tizimi</p>
          </div>
          {isAdmin && (
            <div className="flex gap-3">
              <button onClick={() => { setCoinForm({ student_id: '', amount: 0, reason: '' }); setIsCoinModalOpen(true); }}
                className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-5 py-3 rounded-2xl font-bold transition-all">
                🪙 Koin berish
              </button>
              <button onClick={() => { setIsRedeemModalOpen(true); }}
                className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded-2xl font-bold transition-all">
                <Gift size={18} />
                Sovg'a berish
              </button>
              <button onClick={() => { setEditingReward(null); setRewardForm({ name: '', description: '', cost_coins: 0, stock: 0 }); setIsRewardModalOpen(true); }}
                className="flex items-center gap-2 bg-[#ec5b13] hover:bg-orange-600 text-white px-5 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-orange-200">
                <Plus size={18} />
                Sovg'a qo'shish
              </button>
            </div>
          )}
        </div>

        {/* Students Leaderboard */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-6 border-b border-slate-100">
            <h3 className="font-black text-slate-900">🏆 O'quvchilar reytingi (Koinlar)</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {[...students].sort((a, b) => b.coins - a.coins).slice(0, 10).map((student, index) => (
              <div key={student.id} className="flex items-center justify-between px-6 py-4 hover:bg-slate-50">
                <div className="flex items-center gap-3">
                  <span className={cn("text-sm font-black w-8 text-center",
                    index === 0 ? "text-amber-500" : index === 1 ? "text-slate-400" : index === 2 ? "text-amber-700" : "text-slate-400")}>
                    #{index + 1}
                  </span>
                  <div className="size-10 rounded-xl bg-slate-100 overflow-hidden">
                    <img src={student.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${student.name}`} alt={student.name} className="w-full h-full object-cover" />
                  </div>
                  <p className="font-bold text-slate-900 text-sm">{student.name}</p>
                </div>
                <span className="flex items-center gap-1 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-xl text-sm font-black">
                  🪙 {student.coins}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Rewards */}
        <div>
          <h3 className="text-xl font-black text-slate-900 mb-4">🎁 Sovg'alar</h3>
          {isLoading ? (
            <div className="text-center py-12 text-slate-400">Yuklanmoqda...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
              {rewards.map(reward => (
                <div key={reward.id} className="bg-white rounded-2xl border border-slate-200 p-6 hover:shadow-xl transition-all">
                  <div className="flex justify-between items-start mb-4">
                    <div className="size-12 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center text-2xl">
                      {reward.image_url ? <img src={reward.image_url} alt="" className="w-full h-full object-cover rounded-2xl" /> : '🎁'}
                    </div>
                    {isAdmin && (
                      <div className="flex gap-1">
                        <button onClick={() => { setEditingReward(reward); setRewardForm({ name: reward.name, description: reward.description || '', cost_coins: reward.cost_coins, stock: reward.stock }); setIsRewardModalOpen(true); }}
                          className="p-2 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-xl">
                          <Edit2 size={14} />
                        </button>
                        <button onClick={() => handleDeleteReward(reward.id)}
                          className="p-2 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-xl">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                  <h4 className="font-black text-slate-900 mb-1">{reward.name}</h4>
                  {reward.description && <p className="text-xs text-slate-500 mb-3 line-clamp-2">{reward.description}</p>}
                  <div className="flex justify-between items-center">
                    <span className="text-amber-600 font-black text-sm">🪙 {reward.cost_coins}</span>
                    <span className={cn("text-xs font-bold px-2 py-1 rounded-lg",
                      reward.stock > 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
                      {reward.stock > 0 ? `${reward.stock} ta bor` : 'Tugagan'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Purchases */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-6 border-b border-slate-100">
            <h3 className="font-black text-slate-900">📋 So'nggi sotib olishlar</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {purchases.slice(0, 10).map(p => (
              <div key={p.id} className="flex items-center justify-between px-6 py-4">
                <div>
                  <p className="font-bold text-sm text-slate-900">{getStudentName(p.student_id)}</p>
                  <p className="text-xs text-slate-400">{getRewardName(p.reward_id)}</p>
                </div>
                <div className="text-right">
                  <p className="text-amber-600 font-black text-sm">-🪙 {p.coins_spent}</p>
                  <p className="text-xs text-slate-400">{new Date(p.redeemed_at).toLocaleDateString('uz-UZ')}</p>
                </div>
              </div>
            ))}
            {purchases.length === 0 && <div className="text-center py-8 text-slate-400">Hali sotib olishlar yo'q</div>}
          </div>
        </div>
      </main>

      {/* Reward Modal */}
      <Modal isOpen={isRewardModalOpen} onClose={() => setIsRewardModalOpen(false)}
        title={editingReward ? 'Sovg\'ani tahrirlash' : "Sovg'a qo'shish"}
        footer={
          <>
            <button onClick={() => setIsRewardModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleSaveReward} className="flex-1 py-3 bg-[#ec5b13] text-white rounded-2xl text-sm font-bold hover:bg-orange-600">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Sovg'a nomi *</label>
            <input type="text" value={rewardForm.name} onChange={e => setRewardForm(p => ({ ...p, name: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" placeholder="Masalan: Kitob voucheri" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Tavsif</label>
            <input type="text" value={rewardForm.description} onChange={e => setRewardForm(p => ({ ...p, description: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" placeholder="Qisqacha tavsif" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Koin narxi *</label>
              <input type="number" value={rewardForm.cost_coins} onChange={e => setRewardForm(p => ({ ...p, cost_coins: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-slate-400 uppercase">Ombordagi miqdor *</label>
              <input type="number" value={rewardForm.stock} onChange={e => setRewardForm(p => ({ ...p, stock: Number(e.target.value) }))}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm" min={0} />
            </div>
          </div>
        </div>
      </Modal>

      {/* Add Coins Modal */}
      <Modal isOpen={isCoinModalOpen} onClose={() => setIsCoinModalOpen(false)} title="Koin berish / olish"
        footer={
          <>
            <button onClick={() => setIsCoinModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleAddCoins} className="flex-1 py-3 bg-amber-500 text-white rounded-2xl text-sm font-bold hover:bg-amber-600">Saqlash</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'quvchi *</label>
            <select value={coinForm.student_id} onChange={e => setCoinForm(p => ({ ...p, student_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Tanlang</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.name} (🪙 {s.coins})</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Miqdor (manfiy = olish) *</label>
            <input type="number" value={coinForm.amount} onChange={e => setCoinForm(p => ({ ...p, amount: Number(e.target.value) }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
              placeholder="Masalan: 50 yoki -10" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Sabab</label>
            <input type="text" value={coinForm.reason} onChange={e => setCoinForm(p => ({ ...p, reason: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm"
              placeholder="Masalan: Uy vazifasini topshirdi" />
          </div>
        </div>
      </Modal>

      {/* Redeem Reward Modal */}
      <Modal isOpen={isRedeemModalOpen} onClose={() => setIsRedeemModalOpen(false)} title="Sovg'a berish"
        footer={
          <>
            <button onClick={() => setIsRedeemModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-600">Bekor qilish</button>
            <button onClick={handleRedeem} className="flex-1 py-3 bg-purple-600 text-white rounded-2xl text-sm font-bold hover:bg-purple-700">Berish</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">O'quvchi *</label>
            <select value={redeemForm.student_id} onChange={e => setRedeemForm(p => ({ ...p, student_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Tanlang</option>
              {students.map(s => <option key={s.id} value={s.id}>{s.name} (🪙 {s.coins})</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-black text-slate-400 uppercase">Sovg'a *</label>
            <select value={redeemForm.reward_id} onChange={e => setRedeemForm(p => ({ ...p, reward_id: e.target.value }))}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl outline-none font-bold text-sm cursor-pointer">
              <option value="">Tanlang</option>
              {rewards.filter(r => r.is_active && r.stock > 0).map(r => (
                <option key={r.id} value={r.id}>{r.name} (🪙 {r.cost_coins}) — {r.stock} ta bor</option>
              ))}
            </select>
          </div>
          {redeemForm.student_id && redeemForm.reward_id && (
            <div className="bg-amber-50 p-4 rounded-xl">
              <p className="text-sm font-bold text-amber-800">
                O'quvchida: 🪙 {getStudentCoins(redeemForm.student_id)} koin
              </p>
              <p className="text-sm text-amber-700">
                Sovg'a narxi: 🪙 {rewards.find(r => r.id === redeemForm.reward_id)?.cost_coins || 0}
              </p>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
