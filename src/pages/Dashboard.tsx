import React, { useState, useEffect } from 'react';
import {
  TrendingUp, Users, AlertTriangle, CalendarDays,
  CreditCard, ArrowRight, Send, MoreVertical, Clock, RefreshCw
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from 'recharts';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { useAuth } from '@/src/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { api } from '@/src/lib/api';
import type { Payment, Student, ScheduleSession } from '@/src/types';

// ─── Types ────────────────────────────────────────────────────────────────────
interface DashboardStats {
  todayRevenue: number;
  monthRevenue: number;
  totalStudents: number;
  activeStudents: number;
  debtorsCount: number;
  pendingAmount: number;
  chartData: { name: string; value: number }[];
}

interface DebtorInfo {
  id: string;
  name: string;
  phone: string | null;
  avatar_url: string | null;
  debt: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const formatMoney = (amount: number) =>
  amount >= 1_000_000
    ? `${(amount / 1_000_000).toFixed(1)}M`
    : amount.toLocaleString('uz-UZ');

const getMonthName = (monthIndex: number) => {
  const months = ['Yan', 'Feb', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
  return months[monthIndex];
};

const isToday = (dateStr: string) => {
  const d = new Date(dateStr);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
};

const isThisMonth = (dateStr: string) => {
  const d = new Date(dateStr);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
};

// ─── Component ────────────────────────────────────────────────────────────────
export const Dashboard = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats>({
    todayRevenue: 0,
    monthRevenue: 0,
    totalStudents: 0,
    activeStudents: 0,
    debtorsCount: 0,
    pendingAmount: 0,
    chartData: [],
  });
  const [recentPayments, setRecentPayments] = useState<(Payment & { studentName: string; studentAvatar: string | null })[]>([]);
  const [debtors, setDebtors] = useState<DebtorInfo[]>([]);
  const [todaySessions, setTodaySessions] = useState<ScheduleSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const fetchDashboard = async () => {
    setIsLoading(true);
    try {
      const [paymentsRes, studentsRes, sessionsRes] = await Promise.all([
        api.get('/payments'),
        api.get('/students'),
        api.get('/schedule'),
      ]);

      const payments: Payment[] = paymentsRes.data;
      const students: Student[] = studentsRes.data;
      const sessions: ScheduleSession[] = sessionsRes.data;

      // ── Revenue calculations ──────────────────────────────────────────────
      const successPayments = payments.filter(p => p.status === 'SUCCESS');

      const todayRevenue = successPayments
        .filter(p => isToday(p.payment_date))
        .reduce((sum, p) => sum + p.amount, 0);

      const monthRevenue = successPayments
        .filter(p => isThisMonth(p.payment_date))
        .reduce((sum, p) => sum + p.amount, 0);

      const pendingAmount = payments
        .filter(p => p.status === 'PENDING')
        .reduce((sum, p) => sum + p.amount, 0);

      // ── Chart data: last 6 months ─────────────────────────────────────────
      const now = new Date();
      const chartData = Array.from({ length: 6 }, (_, i) => {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
        const monthTotal = successPayments
          .filter(p => {
            const d = new Date(p.payment_date);
            return d.getFullYear() === monthDate.getFullYear() &&
              d.getMonth() === monthDate.getMonth();
          })
          .reduce((sum, p) => sum + p.amount, 0);
        return { name: getMonthName(monthDate.getMonth()), value: monthTotal };
      });

      // ── Students ──────────────────────────────────────────────────────────
      const activeStudents = students.filter(s => s.is_active);

      // ── Debtors: students with negative balance or debt > 0 ──────────────
      // Fetch each student detail to get debt
      const debtorList: DebtorInfo[] = [];
      for (const student of activeStudents.slice(0, 20)) {
        try {
          const detailRes = await api.get(`/students/${student.id}`);
          const detail = detailRes.data;
          if ((detail.debt || 0) > 0) {
            debtorList.push({
              id: student.id,
              name: student.name,
              phone: student.phone,
              avatar_url: student.avatar_url,
              debt: detail.debt,
            });
          }
        } catch { /* skip */ }
      }

      // ── Recent payments with student names ────────────────────────────────
      const studentMap = Object.fromEntries(students.map(s => [s.id, s]));
      const recent = successPayments
        .sort((a, b) => new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime())
        .slice(0, 8)
        .map(p => ({
          ...p,
          studentName: studentMap[p.student_id]?.name || 'Noma\'lum',
          studentAvatar: studentMap[p.student_id]?.avatar_url || null,
        }));

      // ── Today's sessions ──────────────────────────────────────────────────
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      const todaysess = sessions.filter(s => {
        const start = new Date(s.start_time);
        return !s.is_canceled && start >= todayStart && start <= todayEnd;
      }).sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

      // ── Set state ─────────────────────────────────────────────────────────
      setStats({
        todayRevenue,
        monthRevenue,
        totalStudents: students.length,
        activeStudents: activeStudents.length,
        debtorsCount: debtorList.length,
        pendingAmount,
        chartData,
      });
      setRecentPayments(recent);
      setDebtors(debtorList.sort((a, b) => b.debt - a.debt).slice(0, 6));
      setTodaySessions(todaysess.slice(0, 5));
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Dashboard ma\'lumotlarini yuklashda xatolik:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    // Auto-refresh every 5 minutes
    const interval = setInterval(fetchDashboard, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const kpis = [
    {
      label: 'Bugungi tushum',
      value: formatMoney(stats.todayRevenue),
      unit: "so'm",
      sub: `${recentPayments.filter(p => isToday(p.payment_date)).length} ta to'lov`,
      icon: CreditCard,
      color: 'bg-emerald-100 text-emerald-600',
      trend: 'bugun',
      trendColor: 'text-emerald-500 bg-emerald-50',
    },
    {
      label: 'Oylik tushum',
      value: formatMoney(stats.monthRevenue),
      unit: "so'm",
      sub: `${new Date().toLocaleString('uz-UZ', { month: 'long' })}`,
      icon: CalendarDays,
      color: 'bg-blue-100 text-blue-600',
      trend: 'bu oy',
      trendColor: 'text-blue-500 bg-blue-50',
    },
    {
      label: "Qarzdorlar soni",
      value: stats.debtorsCount.toString(),
      unit: "ta o'quvchi",
      sub: `${stats.activeStudents} ta faol o'quvchi`,
      icon: AlertTriangle,
      color: 'bg-red-100 text-red-600',
      trend: 'Diqqat',
      trendColor: 'text-red-500 bg-red-50',
    },
    {
      label: "Kutilayotgan to'lovlar",
      value: formatMoney(stats.pendingAmount),
      unit: "so'm",
      sub: 'PENDING statusdagi',
      icon: TrendingUp,
      color: 'bg-orange-100 text-[#ec5b13]',
      trend: 'pending',
      trendColor: 'text-orange-500 bg-orange-50',
    },
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />

      <main className="flex-1 overflow-y-auto p-8 space-y-8 max-w-[1440px] mx-auto w-full">

        {/* Header row */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-black text-slate-900">Dashboard</h2>
            <p className="text-sm text-slate-400 mt-1">
              Oxirgi yangilanish: {lastUpdated.toLocaleTimeString('uz-UZ')}
            </p>
          </div>
          <button
            onClick={fetchDashboard}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all disabled:opacity-50"
          >
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            Yangilash
          </button>
        </div>

        {/* KPI Cards */}
        {isAdmin && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {kpis.map((kpi, i) => (
              <div key={i} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className={cn("p-2 rounded-xl", kpi.color)}>
                    <kpi.icon size={24} />
                  </div>
                  <span className={cn("text-xs font-bold px-2 py-1 rounded-lg", kpi.trendColor)}>
                    {kpi.trend}
                  </span>
                </div>
                <p className="text-sm text-slate-500 font-bold">{kpi.label}</p>
                {isLoading ? (
                  <div className="h-8 bg-slate-100 rounded animate-pulse mt-2 w-32"></div>
                ) : (
                  <h3 className="text-2xl font-black mt-1 text-slate-900">
                    {kpi.value} <span className="text-sm font-normal text-slate-400">{kpi.unit}</span>
                  </h3>
                )}
                <p className="text-xs text-slate-400 mt-1">{kpi.sub}</p>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main content */}
          <div className="lg:col-span-2 space-y-8">
            {isAdmin && (
              <>
                {/* Revenue Chart */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">Tushum dinamikasi</h2>
                      <p className="text-sm text-slate-500">Oxirgi 6 oylik moliyaviy ko'rsatkich</p>
                    </div>
                  </div>
                  {isLoading ? (
                    <div className="h-[300px] bg-slate-50 rounded-xl animate-pulse"></div>
                  ) : (
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={stats.chartData}>
                          <defs>
                            <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#ec5b13" stopOpacity={0.15} />
                              <stop offset="95%" stopColor="#ec5b13" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false}
                            tick={{ fontSize: 11, fontWeight: 600, fill: '#94a3b8' }} dy={10} />
                          <YAxis hide />
                          <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                            formatter={(value: number) => [`${value.toLocaleString()} so'm`, 'Tushum']}
                          />
                          <Area type="monotone" dataKey="value" stroke="#ec5b13" strokeWidth={3}
                            fillOpacity={1} fill="url(#colorValue)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* Recent Transactions */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-900">Oxirgi to'lovlar</h2>
                    <button
                      onClick={() => navigate('/payments')}
                      className="text-[#ec5b13] text-sm font-bold hover:underline flex items-center gap-1"
                    >
                      Hammasini ko'rish <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    {isLoading ? (
                      <div className="p-6 space-y-4">
                        {[1, 2, 3, 4].map(i => (
                          <div key={i} className="h-12 bg-slate-100 rounded-xl animate-pulse"></div>
                        ))}
                      </div>
                    ) : recentPayments.length === 0 ? (
                      <div className="p-12 text-center text-slate-400">
                        <CreditCard size={32} className="mx-auto mb-3 opacity-30" />
                        <p className="font-bold">To'lovlar topilmadi</p>
                      </div>
                    ) : (
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-100">
                          <tr>
                            <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">O'quvchi</th>
                            <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Summa</th>
                            <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Sana</th>
                            <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Holati</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {recentPayments.map((p) => (
                            <tr key={p.id} className="hover:bg-slate-50 transition-colors group">
                              <td className="px-6 py-4">
                                <button
                                  onClick={() => navigate(`/students/${p.student_id}`)}
                                  className="flex items-center gap-3 text-left"
                                >
                                  <div className="size-9 rounded-full bg-slate-200 overflow-hidden flex-shrink-0">
                                    {p.studentAvatar ? (
                                      <img src={p.studentAvatar} alt={p.studentName} className="w-full h-full object-cover" />
                                    ) : (
                                      <img
                                        src={`https://api.dicebear.com/7.x/initials/svg?seed=${p.studentName}`}
                                        alt={p.studentName}
                                        className="w-full h-full object-cover"
                                      />
                                    )}
                                  </div>
                                  <span className="font-bold text-sm text-slate-700 group-hover:text-[#ec5b13] transition-colors">
                                    {p.studentName}
                                  </span>
                                </button>
                              </td>
                              <td className="px-6 py-4 text-sm font-black text-slate-900">
                                {p.amount.toLocaleString()} so'm
                              </td>
                              <td className="px-6 py-4 text-sm text-slate-500 font-medium">
                                {new Date(p.payment_date).toLocaleDateString('uz-UZ')}
                              </td>
                              <td className="px-6 py-4">
                                <span className={cn(
                                  "inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black uppercase",
                                  p.status === 'SUCCESS' ? "bg-emerald-100 text-emerald-700" :
                                  p.status === 'PENDING' ? "bg-orange-100 text-orange-700" :
                                  "bg-rose-100 text-rose-700"
                                )}>
                                  {p.status === 'SUCCESS' ? 'Muvaffaqiyatli' :
                                   p.status === 'PENDING' ? 'Kutilmoqda' : 'Rad etildi'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Teacher/Student view: today's lessons */}
            {!isAdmin && (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <h2 className="text-xl font-bold text-slate-900 mb-4">Bugungi darslar</h2>
                {isLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => <div key={i} className="h-16 bg-slate-100 rounded-xl animate-pulse"></div>)}
                  </div>
                ) : todaySessions.length === 0 ? (
                  <p className="text-slate-400 text-sm py-8 text-center">Bugun dars yo'q</p>
                ) : (
                  <div className="space-y-3">
                    {todaySessions.map(s => (
                      <div key={s.id} className="flex items-center gap-4 p-4 rounded-xl bg-slate-50">
                        <div className="size-10 bg-orange-100 text-[#ec5b13] rounded-xl flex items-center justify-center">
                          <Clock size={20} />
                        </div>
                        <div>
                          <p className="font-bold text-sm text-slate-900">{s.title || 'Dars'}</p>
                          <p className="text-xs text-slate-400">
                            {new Date(s.start_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} —{' '}
                            {new Date(s.end_time).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Side Panel */}
          <div className="space-y-6">
            {/* Debtors */}
            {isAdmin && (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <AlertTriangle size={20} className="text-red-500" />
                    Qarzdorlar ro'yxati
                  </h2>
                  <span className="text-xs font-black text-red-500 bg-red-50 px-2 py-1 rounded-lg">
                    {stats.debtorsCount} ta
                  </span>
                </div>
                {isLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => <div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse"></div>)}
                  </div>
                ) : debtors.length === 0 ? (
                  <p className="text-sm text-emerald-600 font-bold text-center py-6">
                    🎉 Barcha o'quvchilar to'lovini amalga oshirgan!
                  </p>
                ) : (
                  <div className="space-y-3">
                    {debtors.map((debtor) => (
                      <div key={debtor.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-all group">
                        <div className="flex items-center gap-3">
                          <div className="size-11 rounded-xl bg-slate-200 overflow-hidden flex-shrink-0">
                            <img
                              src={debtor.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${debtor.name}`}
                              alt={debtor.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">{debtor.name}</h4>
                            <p className="text-xs text-red-500 font-black">
                              {debtor.debt.toLocaleString()} so'm
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => navigate(`/sms?phone=${debtor.phone}&name=${debtor.name}`)}
                          className="p-2 text-[#ec5b13] bg-orange-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all hover:bg-[#ec5b13] hover:text-white"
                          title="SMS yuborish"
                        >
                          <Send size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => navigate('/students')}
                  className="w-full mt-4 py-3 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 text-sm font-bold hover:border-[#ec5b13]/30 hover:text-[#ec5b13] transition-all"
                >
                  Barcha o'quvchilarni ko'rish
                </button>
              </div>
            )}

            {/* Today's sessions sidebar */}
            <div className="bg-slate-900 p-6 rounded-2xl shadow-xl text-white relative overflow-hidden">
              <div className="relative z-10">
                <h3 className="text-lg font-bold mb-4">Bugungi darslar</h3>
                {isLoading ? (
                  <div className="space-y-3">
                    <div className="h-12 bg-white/10 rounded-xl animate-pulse"></div>
                    <div className="h-12 bg-white/10 rounded-xl animate-pulse"></div>
                  </div>
                ) : todaySessions.length === 0 ? (
                  <p className="text-slate-400 text-sm py-4">Bugun dars yo'q</p>
                ) : (
                  <div className="space-y-4">
                    {todaySessions.slice(0, 3).map((s, i) => {
                      const now = new Date();
                      const start = new Date(s.start_time);
                      const end = new Date(s.end_time);
                      const isOngoing = now >= start && now <= end;
                      return (
                        <div key={s.id} className="flex items-center gap-3">
                          <div className={cn(
                            "size-2 rounded-full flex-shrink-0",
                            isOngoing ? "bg-emerald-500 animate-pulse" : "bg-slate-500"
                          )}></div>
                          <div>
                            <p className="text-sm font-bold">{s.title || 'Dars'}</p>
                            <p className="text-[10px] text-slate-400">
                              {start.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })} —{' '}
                              {end.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <button
                  onClick={() => navigate('/schedule')}
                  className="w-full mt-6 py-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold transition-colors"
                >
                  Jadvalni ko'rish
                </button>
              </div>
              <div className="absolute -right-8 -bottom-8 size-32 bg-[#ec5b13] rounded-full blur-3xl opacity-20"></div>
            </div>

            {/* Quick stats */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="text-sm font-black text-slate-400 uppercase tracking-wider mb-4">Tezkor statistika</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500 font-medium">Jami o'quvchilar</span>
                  {isLoading ? (
                    <div className="h-5 w-12 bg-slate-100 rounded animate-pulse"></div>
                  ) : (
                    <span className="font-black text-slate-900">{stats.totalStudents} ta</span>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500 font-medium">Faol o'quvchilar</span>
                  {isLoading ? (
                    <div className="h-5 w-12 bg-slate-100 rounded animate-pulse"></div>
                  ) : (
                    <span className="font-black text-emerald-600">{stats.activeStudents} ta</span>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500 font-medium">Bugungi darslar</span>
                  {isLoading ? (
                    <div className="h-5 w-12 bg-slate-100 rounded animate-pulse"></div>
                  ) : (
                    <span className="font-black text-slate-900">{todaySessions.length} ta</span>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500 font-medium">Oylik tushum</span>
                  {isLoading ? (
                    <div className="h-5 w-20 bg-slate-100 rounded animate-pulse"></div>
                  ) : (
                    <span className="font-black text-[#ec5b13]">{formatMoney(stats.monthRevenue)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
