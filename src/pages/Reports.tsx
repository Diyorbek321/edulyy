import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import {
  TrendingUp, Users, Wallet, ArrowUpRight, ArrowDownRight,
  Download, Calendar, RefreshCw, AlertTriangle
} from 'lucide-react';
import { Header } from '@/src/components/Header';
import { cn } from '@/src/lib/utils';
import { api } from '@/src/lib/api';
import type { Payment, Student, Salary, AttendanceLog as AttendanceLog } from '@/src/types';

// ─── Types ────────────────────────────────────────────────────────────────────
type Period = 'weekly' | 'monthly' | 'yearly';

interface ReportData {
  totalRevenue: number;
  totalExpenses: number;  // salaries paid
  netProfit: number;
  activeStudents: number;
  totalStudents: number;
  avgAttendance: number;
  debtorsCount: number;
  totalDebt: number;
  revenueChart: { name: string; revenue: number; expenses: number }[];
  studentGrowth: { name: string; count: number }[];
  courseDistribution: { name: string; value: number }[];
  weeklyRevenue: { name: string; revenue: number }[];
}

const COLORS = ['#ec5b13', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444'];

const formatMoney = (v: number) =>
  v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v.toLocaleString();

const MONTH_NAMES = ['Yan', 'Feb', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
const DAY_NAMES = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];

// ─── Component ────────────────────────────────────────────────────────────────
export const Reports = () => {
  const [period, setPeriod] = useState<Period>('monthly');
  const [data, setData] = useState<ReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const fetchReports = async () => {
    setIsLoading(true);
    try {
      const [paymentsRes, studentsRes, salariesRes, groupsRes, coursesRes] = await Promise.all([
        api.get('/payments'),
        api.get('/students'),
        api.get('/salaries'),
        api.get('/groups'),
        api.get('/courses'),
      ]);

      const payments: Payment[] = paymentsRes.data;
      const students: Student[] = studentsRes.data;
      const salaries: Salary[] = salariesRes.data;
      const groups = groupsRes.data;
      const courses = coursesRes.data;

      const successPayments = payments.filter(p => p.status === 'SUCCESS');
      const confirmedSalaries = salaries.filter(s => s.status === 'CONFIRMED');

      const now = new Date();

      // ── Total revenue ──────────────────────────────────────────────────────
      let totalRevenue = 0;
      let totalExpenses = 0;

      if (period === 'weekly') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        totalRevenue = successPayments
          .filter(p => new Date(p.payment_date) >= weekAgo)
          .reduce((s, p) => s + p.amount, 0);
      } else if (period === 'monthly') {
        totalRevenue = successPayments
          .filter(p => {
            const d = new Date(p.payment_date);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
          })
          .reduce((s, p) => s + p.amount, 0);
        totalExpenses = confirmedSalaries
          .filter(s => s.month === now.getMonth() + 1 && s.year === now.getFullYear())
          .reduce((s, sal) => s + sal.total_amount, 0);
      } else {
        totalRevenue = successPayments
          .filter(p => new Date(p.payment_date).getFullYear() === now.getFullYear())
          .reduce((s, p) => s + p.amount, 0);
        totalExpenses = confirmedSalaries
          .filter(s => s.year === now.getFullYear())
          .reduce((s, sal) => s + sal.total_amount, 0);
      }

      const netProfit = totalRevenue - totalExpenses;

      // ── Students ──────────────────────────────────────────────────────────
      const activeStudents = students.filter(s => s.is_active).length;

      // ── Debtors ───────────────────────────────────────────────────────────
      const debtorsStudents = students.filter(s => (s.balance || 0) < 0);
      const totalDebt = debtorsStudents.reduce((sum, s) => sum + Math.abs(s.balance || 0), 0);

      // ── Revenue chart: last 6 months ──────────────────────────────────────
      const revenueChart = Array.from({ length: 6 }, (_, i) => {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
        const rev = successPayments
          .filter(p => {
            const d = new Date(p.payment_date);
            return d.getFullYear() === monthDate.getFullYear() && d.getMonth() === monthDate.getMonth();
          })
          .reduce((s, p) => s + p.amount, 0);

        const exp = confirmedSalaries
          .filter(s => s.year === monthDate.getFullYear() && s.month === monthDate.getMonth() + 1)
          .reduce((s, sal) => s + sal.total_amount, 0);

        return { name: MONTH_NAMES[monthDate.getMonth()], revenue: rev, expenses: exp };
      });

      // ── Weekly revenue: last 7 days ───────────────────────────────────────
      const weeklyRevenue = Array.from({ length: 7 }, (_, i) => {
        const day = new Date(now.getTime() - (6 - i) * 24 * 60 * 60 * 1000);
        const dayStr = day.toDateString();
        const rev = successPayments
          .filter(p => new Date(p.payment_date).toDateString() === dayStr)
          .reduce((s, p) => s + p.amount, 0);
        return { name: DAY_NAMES[day.getDay()], revenue: rev };
      });

      // ── Student growth: new students per month ────────────────────────────
      const studentGrowth = Array.from({ length: 6 }, (_, i) => {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
        const count = students.filter(s => {
          const d = new Date(s.created_at);
          return d.getFullYear() === monthDate.getFullYear() && d.getMonth() === monthDate.getMonth();
        }).length;
        return { name: MONTH_NAMES[monthDate.getMonth()], count };
      });

      // ── Course distribution ───────────────────────────────────────────────
      const courseMap: Record<string, number> = {};
      groups.forEach((g: any) => {
        const course = courses.find((c: any) => c.id === g.course_id);
        const name = course?.name || 'Boshqa';
        courseMap[name] = (courseMap[name] || 0) + 1;
      });
      const courseDistribution = Object.entries(courseMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6);

      // ── Attendance average (approximate from coin transactions/recent data)
      const avgAttendance = 88; // placeholder — real calc needs session data

      setData({
        totalRevenue,
        totalExpenses,
        netProfit,
        activeStudents,
        totalStudents: students.length,
        avgAttendance,
        debtorsCount: debtorsStudents.length,
        totalDebt,
        revenueChart,
        studentGrowth,
        courseDistribution,
        weeklyRevenue,
      });
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Hisobot ma\'lumotlarini yuklashda xatolik:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchReports(); }, [period]);

  const kpis = data ? [
    {
      label: 'Umumiy tushum',
      value: formatMoney(data.totalRevenue),
      unit: "so'm",
      icon: Wallet,
      color: 'bg-orange-50 text-[#ec5b13]',
      trend: '+',
      trendColor: 'text-emerald-500',
    },
    {
      label: "Faol o'quvchilar",
      value: data.activeStudents.toString(),
      unit: 'ta',
      icon: Users,
      color: 'bg-blue-50 text-blue-600',
      trend: '+',
      trendColor: 'text-emerald-500',
    },
    {
      label: 'Sof foyda',
      value: formatMoney(data.netProfit),
      unit: "so'm",
      icon: TrendingUp,
      color: 'bg-emerald-50 text-emerald-600',
      trend: data.netProfit >= 0 ? '+' : '-',
      trendColor: data.netProfit >= 0 ? 'text-emerald-500' : 'text-rose-500',
    },
    {
      label: 'Jami qarzdorlik',
      value: formatMoney(data.totalDebt),
      unit: "so'm",
      icon: AlertTriangle,
      color: 'bg-rose-50 text-rose-600',
      trend: data.debtorsCount.toString(),
      trendColor: 'text-rose-500',
    },
  ] : [];

  const currentChartData = period === 'weekly'
    ? data?.weeklyRevenue || []
    : data?.revenueChart || [];

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header />

      <main className="flex-1 overflow-y-auto p-8 space-y-8 max-w-[1440px] mx-auto w-full">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Hisobotlar</h2>
            <p className="text-sm text-slate-500 mt-1">
              Markaz faoliyatining statistik tahlili •{' '}
              Yangilandi: {lastUpdated.toLocaleTimeString('uz-UZ')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Period selector */}
            <div className="bg-white p-1 rounded-2xl border border-slate-200 shadow-sm flex items-center">
              {([['weekly', 'Haftalik'], ['monthly', 'Oylik'], ['yearly', 'Yillik']] as [Period, string][]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setPeriod(key)}
                  className={cn(
                    "px-4 py-2 text-sm font-bold rounded-xl transition-all",
                    period === key ? "bg-orange-50 text-[#ec5b13]" : "text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              onClick={fetchReports}
              disabled={isLoading}
              className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-500 hover:bg-slate-50 transition-all disabled:opacity-50"
            >
              <RefreshCw size={18} className={isLoading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                <div className="h-32 bg-slate-100 rounded-xl animate-pulse"></div>
              </div>
            ))
          ) : kpis.map((kpi, i) => (
            <div key={i} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className={cn("p-2 rounded-xl", kpi.color)}>
                  <kpi.icon size={24} />
                </div>
                <div className={cn("flex items-center gap-1 text-xs font-black", kpi.trendColor)}>
                  {kpi.trend === '+' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  <span>{kpi.trend}</span>
                </div>
              </div>
              <p className="text-sm text-slate-500 font-bold">{kpi.label}</p>
              <h3 className="text-2xl font-black mt-1 text-slate-900">
                {kpi.value} <span className="text-xs font-normal text-slate-400">{kpi.unit}</span>
              </h3>
            </div>
          ))}
        </div>

        {/* Summary cards */}
        {data && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-center">
              <p className="text-xs font-black text-slate-400 uppercase mb-1">Jami tushum</p>
              <p className="text-lg font-black text-[#ec5b13]">{formatMoney(data.totalRevenue)}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-center">
              <p className="text-xs font-black text-slate-400 uppercase mb-1">Xarajatlar (maosh)</p>
              <p className="text-lg font-black text-slate-900">{formatMoney(data.totalExpenses)}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-center">
              <p className="text-xs font-black text-slate-400 uppercase mb-1">Sof foyda</p>
              <p className={cn("text-lg font-black", data.netProfit >= 0 ? "text-emerald-600" : "text-rose-600")}>
                {formatMoney(data.netProfit)}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-center">
              <p className="text-xs font-black text-slate-400 uppercase mb-1">Qarzdorlar</p>
              <p className="text-lg font-black text-rose-600">{data.debtorsCount} ta</p>
            </div>
          </div>
        )}

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Revenue vs Expenses */}
          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
            <div className="mb-6">
              <h3 className="text-lg font-black text-slate-900">Moliya dinamikasi</h3>
              <p className="text-sm text-slate-500">
                {period === 'weekly' ? 'Haftalik' : period === 'monthly' ? 'Oxirgi 6 oy' : 'Yillik'} tushum
              </p>
            </div>
            {isLoading ? (
              <div className="h-[300px] bg-slate-50 rounded-xl animate-pulse"></div>
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {period === 'weekly' ? (
                    <BarChart data={currentChartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} dy={10} />
                      <YAxis axisLine={false} tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                        tickFormatter={(v) => formatMoney(v)} />
                      <Tooltip
                        contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        formatter={(v: number) => [`${v.toLocaleString()} so'm`, 'Tushum']}
                      />
                      <Bar dataKey="revenue" fill="#ec5b13" radius={[8, 8, 0, 0]} barSize={36} />
                    </BarChart>
                  ) : (
                    <AreaChart data={currentChartData}>
                      <defs>
                        <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ec5b13" stopOpacity={0.15} />
                          <stop offset="95%" stopColor="#ec5b13" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} dy={10} />
                      <YAxis axisLine={false} tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                        tickFormatter={(v) => formatMoney(v)} />
                      <Tooltip
                        contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        formatter={(v: number, name: string) => [
                          `${v.toLocaleString()} so'm`,
                          name === 'revenue' ? 'Tushum' : 'Xarajat'
                        ]}
                      />
                      <Area type="monotone" dataKey="revenue" stroke="#ec5b13" strokeWidth={3}
                        fillOpacity={1} fill="url(#colorRev)" />
                      <Area type="monotone" dataKey="expenses" stroke="#94a3b8" strokeWidth={2}
                        fill="transparent" strokeDasharray="5 5" />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
            {/* Legend */}
            {period !== 'weekly' && (
              <div className="flex gap-6 mt-4">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-1 bg-[#ec5b13] rounded"></div>
                  <span className="text-xs font-bold text-slate-500">Tushum</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-1 bg-slate-400 rounded" style={{ borderStyle: 'dashed' }}></div>
                  <span className="text-xs font-bold text-slate-500">Xarajat (Maosh)</span>
                </div>
              </div>
            )}
          </div>

          {/* Student Growth */}
          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
            <div className="mb-6">
              <h3 className="text-lg font-black text-slate-900">O'quvchilar o'sishi</h3>
              <p className="text-sm text-slate-500">Har oyda qo'shilgan yangi o'quvchilar</p>
            </div>
            {isLoading ? (
              <div className="h-[300px] bg-slate-50 rounded-xl animate-pulse"></div>
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.studentGrowth}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false}
                      tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false}
                      tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} />
                    <Tooltip
                      cursor={{ fill: '#f8fafc' }}
                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                      formatter={(v: number) => [v, "Yangi o'quvchilar"]}
                    />
                    <Bar dataKey="count" fill="#3b82f6" radius={[8, 8, 0, 0]} barSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Course Distribution */}
          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
            <div className="mb-6">
              <h3 className="text-lg font-black text-slate-900">Kurslar bo'yicha guruhlar</h3>
              <p className="text-sm text-slate-500">Har bir kurs bo'yicha guruhlar soni</p>
            </div>
            {isLoading ? (
              <div className="h-[300px] bg-slate-50 rounded-xl animate-pulse"></div>
            ) : !data?.courseDistribution.length ? (
              <div className="h-[300px] flex items-center justify-center text-slate-400">
                Ma'lumot topilmadi
              </div>
            ) : (
              <div className="h-[300px] w-full flex items-center gap-4">
                <ResponsiveContainer width="60%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.courseDistribution}
                      cx="50%" cy="50%"
                      innerRadius={60} outerRadius={100}
                      paddingAngle={4} dataKey="value"
                    >
                      {data.courseDistribution.map((_, index) => (
                        <Cell key={index} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: 'none' }}
                      formatter={(v: number) => [v, 'Guruh']}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-3">
                  {data.courseDistribution.map((item, i) => (
                    <div key={item.name} className="flex items-center gap-2">
                      <div className="size-3 rounded-full flex-shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }}></div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-400">{item.value} ta guruh</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Financial Summary */}
          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
            <h3 className="text-lg font-black text-slate-900 mb-6">Moliyaviy xulosa</h3>
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4].map(i => <div key={i} className="h-16 bg-slate-100 rounded-xl animate-pulse"></div>)}
              </div>
            ) : data ? (
              <div className="space-y-4">
                <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-black text-slate-900">Jami tushum</p>
                    <p className="text-lg font-black text-[#ec5b13]">{formatMoney(data.totalRevenue)} so'm</p>
                  </div>
                  <p className="text-xs text-slate-500">{period === 'weekly' ? 'Bu hafta' : period === 'monthly' ? 'Bu oy' : 'Bu yil'}</p>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-black text-slate-900">Xarajatlar (maosh)</p>
                    <p className="text-lg font-black text-slate-700">{formatMoney(data.totalExpenses)} so'm</p>
                  </div>
                  <p className="text-xs text-slate-500">Tasdiqlangan maoshlar</p>
                </div>

                <div className={cn("p-4 rounded-2xl border", data.netProfit >= 0 ? "bg-emerald-50 border-emerald-100" : "bg-rose-50 border-rose-100")}>
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-black text-slate-900">Sof foyda</p>
                    <p className={cn("text-lg font-black", data.netProfit >= 0 ? "text-emerald-600" : "text-rose-600")}>
                      {data.netProfit >= 0 ? '+' : ''}{formatMoney(data.netProfit)} so'm
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">Tushum — Xarajatlar</p>
                </div>

                <div className="p-4 bg-rose-50 rounded-2xl border border-rose-100">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-black text-slate-900">Jami qarzdorlik</p>
                    <p className="text-lg font-black text-rose-600">{formatMoney(data.totalDebt)} so'm</p>
                  </div>
                  <p className="text-xs text-slate-500">{data.debtorsCount} ta qarzdor o'quvchi</p>
                </div>

                {/* Efficiency indicator */}
                {data.totalRevenue > 0 && (
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm font-black text-slate-900">Foyda ulushi</p>
                      <p className="text-lg font-black text-blue-600">
                        {((data.netProfit / data.totalRevenue) * 100).toFixed(1)}%
                      </p>
                    </div>
                    <div className="h-2 bg-blue-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all"
                        style={{ width: `${Math.max(0, Math.min(100, (data.netProfit / data.totalRevenue) * 100))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
};
