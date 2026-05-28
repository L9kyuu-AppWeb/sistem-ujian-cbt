import React, { useState, useEffect } from 'react';
import { LeaderboardEntry, User } from '../types';
import { Trophy, Search, Medal, Target, Users, BookOpen } from 'lucide-react';

interface LeaderboardViewProps {
  currentUser: User | null;
  refreshTrigger?: number;
}

export default function LeaderboardView({ currentUser, refreshTrigger = 0 }: LeaderboardViewProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function fetchLeaderboard() {
      try {
        setLoading(true);
        const res = await fetch('/api/leaderboard');
        if (!res.ok) {
          throw new Error('Gagal memuat papan peringkat');
        }
        const data = await res.json();
        setEntries(data.leaderboard || []);
        setError(null);
      } catch (err: any) {
        setError(err.message || 'Terjadi kesalahan');
      } finally {
        setLoading(false);
      }
    }
    fetchLeaderboard();
  }, [refreshTrigger]);

  const filteredEntries = entries.filter(entry => 
    entry.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    entry.nim.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div id="leaderboard_section" className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
      {/* Header section with Stats */}
      <div className="bg-gradient-to-br from-indigo-50 to-blue-50/50 p-6 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-600 rounded-xl text-white">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900 leading-tight">Papan Peringkat Akumulasi</h3>
            <p className="text-xs text-slate-500 mt-0.5">Urutan peringkat real-time berdasarkan total perolehan skor peserta</p>
          </div>
        </div>

        {/* Quick summary cards of top three */}
        {entries.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mt-5">
            {/* 2nd place */}
            {entries[1] && (
              <div className="bg-white/80 backdrop-blur-xs rounded-xl p-3 border border-slate-100 flex flex-col items-center text-center">
                <span className="text-xs font-mono font-bold text-slate-400 bg-slate-100/50 px-2 py-0.5 rounded-full mb-1">Rank #2</span>
                <span className="text-sm font-display font-semibold text-slate-800 line-clamp-1">{entries[1].name}</span>
                <span className="text-[10px] text-slate-400 font-mono mt-0.5">{entries[1].nim}</span>
                <span className="text-xs font-bold text-indigo-600 mt-1">{entries[1].total_score} pts</span>
              </div>
            )}
            {/* 1st place */}
            {entries[0] && (
              <div className="bg-amber-50/60 rounded-xl p-3 border border-amber-100 flex flex-col items-center text-center -translate-y-1 shadow-xs">
                <Medal className="w-4 h-4 text-amber-500 mb-0.5" />
                <span className="text-xs font-mono font-bold text-amber-700 bg-amber-100/60 px-2 py-0.5 rounded-full mb-1">Rank #1</span>
                <span className="text-sm font-display font-bold text-slate-900 line-clamp-1">{entries[0].name}</span>
                <span className="text-[10px] text-slate-500 font-mono mt-0.5">{entries[0].nim}</span>
                <span className="text-xs font-bold text-amber-600 mt-1">{entries[0].total_score} pts</span>
              </div>
            )}
            {/* 3rd place */}
            {entries[2] && (
              <div className="bg-white/80 backdrop-blur-xs rounded-xl p-3 border border-slate-100 flex flex-col items-center text-center">
                <span className="text-xs font-mono font-bold text-amber-700/60 bg-amber-50/50 px-2 py-0.5 rounded-full mb-1">Rank #3</span>
                <span className="text-sm font-display font-semibold text-slate-800 line-clamp-1">{entries[2].name}</span>
                <span className="text-[10px] text-slate-400 font-mono mt-0.5">{entries[2].nim}</span>
                <span className="text-xs font-bold text-indigo-500 mt-1">{entries[2].total_score} pts</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama atau NIM..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-hidden focus:border-indigo-500 placeholder-slate-400 transition-colors"
          />
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono self-end sm:self-auto bg-white px-2.5 py-1 rounded-lg border border-slate-200">
          <Users className="w-3.5 h-3.5 text-indigo-500" />
          <span>Total: {filteredEntries.length} Peserta</span>
        </div>
      </div>

      {/* Table Section */}
      <div className="overflow-x-auto">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Memuat peringkat terbaru...</div>
        ) : error ? (
          <div className="p-12 text-center text-sm text-red-500 font-medium">{error}</div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">Tidak ada peserta yang cocok dalam daftar hasil</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                <th className="px-5 py-3 text-center w-16">Peringkat</th>
                <th className="px-4 py-3">Nama Lengkap & NIM</th>
                <th className="px-4 py-3 text-center">Ujian Selesai</th>
                <th className="px-4 py-3 text-right">Rata-rata</th>
                <th className="px-5 py-3 text-right w-32">Total Skor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredEntries.map((entry) => {
                const isMe = currentUser && currentUser.identifier === entry.nim;
                const topThree = entry.rank && entry.rank <= 3;

                return (
                  <tr
                    key={entry.student_id}
                    className={`transition-colors hover:bg-slate-50/50 ${
                      isMe ? 'bg-indigo-50/60 font-semibold border-l-4 border-indigo-600' : ''
                    }`}
                  >
                    <td className="px-5 py-3.5 text-center">
                      <div className="flex justify-center">
                        {entry.rank === 1 ? (
                          <div className="w-7 h-7 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700 font-bold text-xs ring-1 ring-amber-200">
                            1
                          </div>
                        ) : entry.rank === 2 ? (
                          <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-xs ring-1 ring-slate-200">
                            2
                          </div>
                        ) : entry.rank === 3 ? (
                          <div className="w-7 h-7 rounded-lg bg-amber-50/80 flex items-center justify-center text-amber-800 font-bold text-xs ring-1 ring-amber-100">
                            3
                          </div>
                        ) : (
                          <span className="text-slate-500 font-mono font-medium text-xs">#{entry.rank}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-800 font-display text-sm leading-tight">{entry.name}</span>
                          {isMe && (
                            <span className="text-[10px] bg-indigo-100 text-indigo-700 font-semibold px-1.5 py-0.5 rounded-sm uppercase tracking-wide">
                              Anda
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400 font-mono mt-0.5">{entry.nim}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                        <BookOpen className="w-3 h-3 text-slate-400" />
                        {entry.exams_taken} kali
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-500">
                      {entry.avg_score.toFixed(1)} / 100
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span className={`text-sm font-bold font-mono ${
                        topThree ? 'text-indigo-600' : 'text-slate-800'
                      }`}>
                        {entry.total_score}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Me Highlight Drawer */}
      {currentUser && currentUser.role === 'student' && entries.length > 0 && (
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center z-10">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-800 rounded-lg text-indigo-400">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs text-slate-400 font-mono uppercase tracking-wider">Status Posisi Anda</p>
              <h4 className="text-sm font-bold font-display">{currentUser.name} ({currentUser.identifier})</h4>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs text-slate-400 block">Peringkat Saat Ini</span>
            <span className="text-lg font-bold text-indigo-400 font-mono">
              #{entries.find(e => e.nim === currentUser.identifier)?.rank || 'N/A'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
