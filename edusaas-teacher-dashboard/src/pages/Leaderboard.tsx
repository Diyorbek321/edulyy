import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Award, Star, TrendingUp, Flame, Crown, RefreshCw } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';

interface Teacher {
  id: string;
  user_id: string;
  name: string;
  specialty: string | null;
  teacher_type: string;
}

interface Group {
  id: string;
  name: string;
}

interface Student {
  id: string;
  name: string;
  coins: number;
  avatar_url: string | null;
  is_active: boolean;
}

interface StudentRow {
  id: string;
  name: string;
  group: string;
  groupId: string;
  coins: number;
  avatar_url: string | null;
  attendancePercent: number;
}

export function Leaderboard() {
  const { user } = useAuth();
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [loading, setLoading] = useState(true);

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
      const groupsRes = await api.get('/groups', {
        params: { teacher_id: myTeacher.id },
      });
      const myGroups: Group[] = groupsRes.data;
      setGroups(myGroups);

      // 3. Get all students from all groups
      const allStudents: StudentRow[] = [];

      for (const group of myGroups) {
        const studentsRes = await api.get(`/groups/${group.id}/students`)
          .catch(() => ({ data: [] }));
        const groupStudents: Student[] = studentsRes.data;

        // Get attendance for each student in this group
        const attendanceRes = await api.get('/attendance', {
          params: { group_id: group.id },
        }).catch(() => ({ data: [] }));
        const attendances = attendanceRes.data;

        for (const student of groupStudents) {
          const studentAtts = attendances.filter((a: any) => a.student_id === student.id);
          const presentCount = studentAtts.filter((a: any) => a.status === 'PRESENT').length;
          const attPercent = studentAtts.length > 0
            ? Math.round((presentCount / studentAtts.length) * 100)
            : 0;

          // Avoid duplicates (student in multiple groups)
          if (!allStudents.find(s => s.id === student.id)) {
            allStudents.push({
              id: student.id,
              name: student.name,
              group: group.name,
              groupId: group.id,
              coins: student.coins,
              avatar_url: student.avatar_url,
              attendancePercent: attPercent,
            });
          }
        }
      }

      // Sort by coins descending
      allStudents.sort((a, b) => b.coins - a.coins);
      setStudents(allStudents);

    } catch (err) {
      console.error('Reyting yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredStudents = selectedGroup === 'all'
    ? students
    : students.filter(s => s.groupId === selectedGroup);

  // Top 3 students
  const top3 = filteredStudents.slice(0, 3);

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
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black text-gray-900">Reyting va Yutuqlar</h1>
          <p className="text-gray-500 mt-1">
            {teacher.name} — faqat sizning guruhlaringizdagi o'quvchilar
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

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-6">
            <Crown className="w-6 h-6 text-yellow-500" />
            <h2 className="text-xl font-bold text-gray-900">Top o'quvchilar (Koinlar bo'yicha)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {top3.map((student, idx) => (
              <div
                key={student.id}
                className={cn(
                  "relative bg-white rounded-3xl p-6 shadow-sm border overflow-hidden",
                  idx === 0 ? "border-yellow-300 ring-1 ring-yellow-200 bg-gradient-to-br from-yellow-50 to-white" :
                  idx === 1 ? "border-gray-200" : "border-orange-200"
                )}
              >
                {idx === 0 && (
                  <div className="absolute -right-4 -top-4 w-24 h-24 bg-yellow-100 rounded-full opacity-50 blur-2xl" />
                )}
                <div className="flex items-start justify-between relative z-10">
                  <div className="flex items-center gap-4">
                    <div className="relative">
                      <div className="size-14 rounded-2xl overflow-hidden bg-slate-100">
                        <img
                          src={student.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${student.name}`}
                          alt={student.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className={cn(
                        "absolute -bottom-1 -right-1 size-6 rounded-full flex items-center justify-center text-xs font-black text-white",
                        idx === 0 ? "bg-yellow-500" :
                        idx === 1 ? "bg-gray-400" : "bg-orange-400"
                      )}>
                        {idx + 1}
                      </div>
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900">{student.name}</h3>
                      <p className="text-xs text-gray-500">{student.group}</p>
                    </div>
                  </div>
                  {idx === 0 && <Trophy className="w-6 h-6 text-yellow-500" />}
                  {idx === 1 && <Medal className="w-6 h-6 text-gray-400" />}
                  {idx === 2 && <Medal className="w-6 h-6 text-orange-400" />}
                </div>

                <div className="mt-6 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[#ec5b13] font-black text-xl">
                      <Star className="w-5 h-5 fill-current" />
                      {student.coins.toLocaleString()} 🪙
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-gray-500">Davomat:</span>
                    <span className={cn(
                      "font-bold",
                      student.attendancePercent >= 90 ? "text-emerald-600" :
                      student.attendancePercent >= 75 ? "text-amber-600" : "text-rose-600"
                    )}>
                      {student.attendancePercent}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Leaderboard Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Award className="w-6 h-6 text-[#ec5b13]" />
            <h2 className="text-xl font-bold text-gray-900">
              O'quvchilar reytingi
              <span className="ml-2 text-sm font-normal text-gray-400">
                ({filteredStudents.length} ta)
              </span>
            </h2>
          </div>
          <select
            value={selectedGroup}
            onChange={e => setSelectedGroup(e.target.value)}
            className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-orange-100"
          >
            <option value="all">Barcha guruhlar</option>
            {groups.map(g => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          {filteredStudents.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Award size={48} className="mx-auto mb-3 opacity-20" />
              <p className="font-bold">O'quvchilar topilmadi</p>
              <p className="text-sm mt-1">Guruhlaringizga o'quvchilar qo'shilmagan</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-sm">
                  <th className="p-4 font-bold w-16 text-center">O'rin</th>
                  <th className="p-4 font-bold">O'quvchi</th>
                  <th className="p-4 font-bold">Guruh</th>
                  <th className="p-4 font-bold">Koinlar</th>
                  <th className="p-4 font-bold">Davomat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredStudents.map((student, idx) => (
                  <tr key={student.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="p-4 text-center">
                      <span className={cn(
                        "w-8 h-8 rounded-full flex items-center justify-center mx-auto font-black text-sm",
                        idx === 0 ? "bg-yellow-100 text-yellow-600" :
                        idx === 1 ? "bg-gray-200 text-gray-600" :
                        idx === 2 ? "bg-orange-100 text-orange-600" :
                        "text-gray-400 text-sm"
                      )}>
                        {idx + 1}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
                          <img
                            src={student.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${student.name}`}
                            alt={student.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <p className="font-bold text-gray-900">{student.name}</p>
                      </div>
                    </td>
                    <td className="p-4 text-gray-600 font-medium text-sm">{student.group}</td>
                    <td className="p-4">
                      <div className="flex items-center gap-1.5 font-black text-amber-500">
                        🪙 {student.coins.toLocaleString()}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <div className="w-20 bg-gray-200 rounded-full h-2">
                          <div
                            className={cn(
                              "h-2 rounded-full",
                              student.attendancePercent >= 90 ? "bg-emerald-500" :
                              student.attendancePercent >= 75 ? "bg-amber-500" : "bg-rose-500"
                            )}
                            style={{ width: `${student.attendancePercent}%` }}
                          />
                        </div>
                        <span className={cn(
                          "text-sm font-bold",
                          student.attendancePercent >= 90 ? "text-emerald-600" :
                          student.attendancePercent >= 75 ? "text-amber-600" : "text-rose-600"
                        )}>
                          {student.attendancePercent}%
                        </span>
                      </div>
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