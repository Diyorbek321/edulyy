import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import {
  TrendingUp, Users, Award, BookOpen,
  CheckCircle2, XCircle, Clock, RefreshCw
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, Legend,
  AreaChart, Area
} from 'recharts';
import { cn } from '../lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Teacher { id: string; user_id: string; name: string; specialty: string | null; }
interface Group { id: string; name: string; teacher_id: string; }
interface Student { id: string; name: string; coins: number; balance: number | null; }
interface AttendanceLog { id: string; student_id: string; status: string; created_at: string; }
interface Payment { id: string; student_id: string; amount: number; status: string; payment_date: string; }

interface GroupStat {
  name: string;
  attendance: number;
  students: number;
  paid: number;
}

interface StudentRow {
  id: string;
  name: string;
  group: string;
  attendance: number;
  coins: number;
  paid: boolean;
}

const MONTH_NAMES = ['Yan', 'Feb', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
const COLORS = ['#ec5b13', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

export function AnalyticsDashboard() {
  const { user } = useAuth();

  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupStats, setGroupStats] = useState<GroupStat[]>([]);
  const [studentRows, setStudentRows] = useState<StudentRow[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  // Summary stats
  const [avgAttendance, setAvgAttendance] = useState(0);
  const [totalStudents, setTotalStudents] = useState(0);
  const [bestGroup, setBestGroup] = useState('—');
  const [monthlyHours, setMonthlyHours] = useState(0);

  // Chart data
  const [attendanceChartData, setAttendanceChartData] = useState<any[]>([]);
  const [radarData, setRadarData] = useState<any[]>([]);

  useEffect(() => {
    if (!user?.id) return;
    fetchData();
  }, [user?.id]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Find teacher
      const teachersRes = await api.get('/teachers');
      const myTeacher: Teacher = teachersRes.data.find(
        (t: Teacher) => t.user_id === user?.id
      );
      if (!myTeacher) { setLoading(false); return; }
      setTeacher(myTeacher);

      // 2. Get teacher's groups
      const groupsRes = await api.get('/groups', { params: { teacher_id: myTeacher.id } });
      const myGroups: Group[] = groupsRes.data;
      setGroups(myGroups);

      // 3. Get teacher's schedule for monthly hours
      const scheduleRes = await api.get('/schedule', { params: { teacher_id: myTeacher.id } });
      const now = new Date();
      const monthSessions = scheduleRes.data.filter((s: any) => {
        const d = new Date(s.start_time);
        return d.getMonth() === now.getMonth() &&
          d.getFullYear() === now.getFullYear() && !s.is_canceled;
      });
      const hours = monthSessions.reduce((sum: number, s: any) => {
        return sum + (new Date(s.end_time).getTime() - new Date(s.start_time).getTime()) / 3600000;
      }, 0);
      setMonthlyHours(Math.round(hours));

      // 4. For each group: get students + attendance + payments
      const stats: GroupStat[] = [];
      const allStudentRows: StudentRow[] = [];
      let totalStudentCount = 0;
      let totalAttendanceSum = 0;
      let totalAttendanceCount = 0;

      for (const group of myGroups) {
        // Students in group
        const studentsRes = await api.get(`/groups/${group.id}/students`).catch(() => ({ data: [] }));
        const students: Student[] = studentsRes.data;
        totalStudentCount += students.length;

        // Attendance for this group
        const attendanceRes = await api.get('/attendance', {
          params: { group_id: group.id }
        }).catch(() => ({ data: [] }));
        const attendances: AttendanceLog[] = attendanceRes.data;

        // Calculate attendance % for group
        const presentCount = attendances.filter(a => a.status === 'PRESENT').length;
        const totalAtt = attendances.length;
        const attPercent = totalAtt > 0 ? Math.round((presentCount / totalAtt) * 100) : 0;

        totalAttendanceSum += attPercent;
        totalAttendanceCount++;

        // Payments for students in this group
        const paidStudentIds = new Set<string>();
        for (const student of students) {
          const payRes = await api.get('/payments', {
            params: { student_id: student.id }
          }).catch(() => ({ data: [] }));
          const payments: Payment[] = payRes.data;
          const hasPaid = payments.some(p => p.status === 'SUCCESS');
          if (hasPaid) paidStudentIds.add(student.id);

          // Student attendance %
          const studentAtt = attendances.filter(a => a.student_id === student.id);
          const studentPresent = studentAtt.filter(a => a.status === 'PRESENT').length;
          const studentAttPercent = studentAtt.length > 0
            ? Math.round((studentPresent / studentAtt.length) * 100)
            : 0;

          allStudentRows.push({
            id: student.id,
            name: student.name,
            group: group.name,
            attendance: studentAttPercent,
            coins: student.coins,
            paid: hasPaid,
          });
        }

        const paidPercent = students.length > 0
          ? Math.round((paidStudentIds.size / students.length) * 100)
          : 0;

        stats.push({
          name: group.name.length > 12 ? group.name.substring(0, 12) + '...' : group.name,
          attendance: attPercent,
          students: students.length,
          paid: paidPercent,
        });
      }

      setGroupStats(stats);
      setStudentRows(allStudentRows);
      setTotalStudents(totalStudentCount);

      const overallAtt = totalAttendanceCount > 0
        ? Math.round(totalAttendanceSum / totalAttendanceCount)
        : 0;
      setAvgAttendance(overallAtt);

      // Best group by attendance
      if (stats.length > 0) {
        const best = stats.reduce((a, b) => a.attendance > b.attendance ? a : b);
        setBestGroup(best.name);
      }

      // Attendance chart: last 6 months (using schedule sessions)
      const chartData = Array.from({ length: 6 }, (_, i) => {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
        const monthSess = scheduleRes.data.filter((s: any) => {
          const d = new Date(s.start_time);
          return d.getMonth() === monthDate.getMonth() &&
            d.getFullYear() === monthDate.getFullYear() && !s.is_canceled;
        });
        return {
          name: MONTH_NAMES[monthDate.getMonth()],
          darslar: monthSess.length,
        };
      });
      setAttendanceChartData(chartData);

      // Radar data
      const radar = [
        { metric: 'Davomat', ...Object.fromEntries(stats.map(s => [s.name, s.attendance])), fullMark: 100 },
        { metric: "O'quvchilar", ...Object.fromEntries(stats.map(s => [s.name, Math.min(s.students * 5, 100)])), fullMark: 100 },
        { metric: "To'lovlar", ...Object.fromEntries(stats.map(s => [s.name, s.paid])), fullMark: 100 },
      ];
      setRadarData(radar);

    } catch (err) {
      console.error('Analitika yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredStudents = selectedGroup === 'all'
    ? studentRows
    : studentRows.filter(s => s.group === selectedGroup);

  const statCards = [
    {
      title: "O'rtacha davomat",
      value: `${avgAttendance}%`,
      icon: Users,
      color: "bg-blue-50 text-blue-600"
    },
    {
      title: "Jami o'quvchilar",
      value: `${totalStudents} ta`,
      icon: BookOpen,
      color: "bg-emerald-50 text-emerald-600"
    },
    {
      title: "Eng faol guruh",
      value: bestGroup,
      icon: Award,
      color: "bg-purple-50 text-purple-600"
    },
    {
      title: "Bu oylik soatlar",
      value: `${monthlyHours}h`,
      icon: TrendingUp,
      color: "bg-orange-50 text-[#ec5b13]"
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#ec5b13]"></div>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="text-center py-20 text-slate-400">
        <p className="font-bold">O'qituvchi profili topilmadi</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black text-gray-900">Analitika</h1>
          <p className="text-gray-500 mt-1">
            {teacher.name} — {teacher.specialty || "O'qituvchi"} • Faqat sizning guruhlaringiz
          </p>
        </div>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Yangilash
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, idx) => (
          <div key={idx} className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex items-center gap-4">
            <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center shrink-0", stat.color)}>
              <stat.icon className="w-7 h-7" />
            </div>
            <div>
              <p className="text-gray-500 text-sm font-medium">{stat.title}</p>
              <h3 className="text-2xl font-black text-gray-900 mt-1">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Monthly Sessions Chart */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-gray-900">Oylik darslar</h2>
            <p className="text-sm text-gray-500">Oxirgi 6 oyda o'tkazilgan darslar soni</p>
          </div>
          {attendanceChartData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-slate-400">
              Ma'lumot topilmadi
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={attendanceChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorDars" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ec5b13" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#ec5b13" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false}
                    tick={{ fill: '#6b7280', fontSize: 12 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false}
                    tick={{ fill: '#6b7280', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    formatter={(v: number) => [v, 'Darslar']}
                  />
                  <Area type="monotone" dataKey="darslar" stroke="#ec5b13" strokeWidth={3}
                    fillOpacity={1} fill="url(#colorDars)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Group Stats Bar Chart */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-gray-900">Guruhlar reytingi</h2>
            <p className="text-sm text-gray-500">Davomat va to'lovlar bo'yicha (%)</p>
          </div>
          {groupStats.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-slate-400">
              Guruhlar topilmadi
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupStats} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false}
                    tick={{ fill: '#6b7280', fontSize: 11 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false}
                    tick={{ fill: '#6b7280', fontSize: 12 }} domain={[0, 100]} />
                  <Tooltip
                    cursor={{ fill: '#f9fafb' }}
                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
                  <Bar dataKey="attendance" name="Davomat %" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  <Bar dataKey="paid" name="To'lagan %" fill="#ec5b13" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Radar Chart */}
      {groups.length > 1 && radarData.length > 0 && (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-gray-900">Guruhlar profili</h2>
            <p className="text-sm text-gray-500">Har bir guruhning kuchli va zaif tomonlari</p>
          </div>
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                <PolarGrid stroke="#f3f4f6" />
                <PolarAngleAxis dataKey="metric"
                  tick={{ fill: '#6b7280', fontSize: 12, fontWeight: 600 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]}
                  tick={{ fill: '#9ca3af', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
                {groups.map((g, i) => (
                  <Radar key={g.id} name={g.name}
                    dataKey={g.name.length > 12 ? g.name.substring(0, 12) + '...' : g.name}
                    stroke={COLORS[i % COLORS.length]}
                    fill={COLORS[i % COLORS.length]}
                    fillOpacity={0.25}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Student Progress Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">O'quvchilar progressi</h2>
            <p className="text-sm text-gray-500">Faqat sizning guruhlaringizdagi o'quvchilar</p>
          </div>
          <select
            value={selectedGroup}
            onChange={e => setSelectedGroup(e.target.value)}
            className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-orange-100"
          >
            <option value="all">Barcha guruhlar</option>
            {groups.map(g => (
              <option key={g.id} value={g.name}>{g.name}</option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          {filteredStudents.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              O'quvchilar topilmadi
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-sm">
                  <th className="p-4 font-bold">O'quvchi</th>
                  <th className="p-4 font-bold">Guruh</th>
                  <th className="p-4 font-bold">Davomat</th>
                  <th className="p-4 font-bold">Koinlar</th>
                  <th className="p-4 font-bold">To'lov</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredStudents
                  .sort((a, b) => b.attendance - a.attendance)
                  .map((student) => (
                    <tr key={student.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-4 font-bold text-gray-900">{student.name}</td>
                      <td className="p-4 text-gray-600 text-sm">{student.group}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-24 bg-gray-200 rounded-full h-2">
                            <div
                              className={cn(
                                "h-2 rounded-full transition-all",
                                student.attendance >= 90 ? "bg-emerald-500" :
                                student.attendance >= 75 ? "bg-amber-500" : "bg-rose-500"
                              )}
                              style={{ width: `${student.attendance}%` }}
                            />
                          </div>
                          <span className="text-sm font-bold text-gray-700">{student.attendance}%</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="flex items-center gap-1 text-amber-600 font-bold text-sm">
                          🪙 {student.coins}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={cn(
                          "px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 w-fit",
                          student.paid ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                        )}>
                          {student.paid
                            ? <><CheckCircle2 className="w-3.5 h-3.5" /> To'langan</>
                            : <><XCircle className="w-3.5 h-3.5" /> To'lanmagan</>
                          }
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}