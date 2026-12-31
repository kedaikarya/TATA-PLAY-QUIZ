import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ClipboardCheck,
  Gamepad2,
  Info,
  PenTool,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  formatClassLabel,
  getEducationLevelLabel,
} from '../data/educationLevels';
import { TATA_PLAY_GAMES } from '../data/playGames';
import { OFFICIAL_TKA_QUIZZES } from '../data/quizPacks';
import {
  INITIAL_ACTIVITIES,
  INSIGHT_PARTICIPANT_RECORDS,
} from '../data/tataData';
import { PlayHistoryEntry } from '../types/play';
import { QuizAttemptRecord, TkaQuizPack } from '../types/quiz';
import {
  AppRoute,
  EducationLevelFilter,
  InsightGroupBy,
  InsightParticipantRecord,
  LearningActivity,
} from '../types/tata';
import { LevelFilterBar } from './EducationControls';

interface DashboardViewProps {
  levelFilter: EducationLevelFilter;
  teacherQuizzes: TkaQuizPack[];
  quizHistory: QuizAttemptRecord[];
  playHistory: PlayHistoryEntry[];
  onLevelFilterChange: (level: EducationLevelFilter) => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string) => void;
}

const GROUP_OPTIONS: { id: InsightGroupBy; label: string }[] = [
  { id: 'jenjang', label: 'Jenjang' },
  { id: 'kelas', label: 'Kelas' },
  { id: 'mata_pelajaran', label: 'Mata Pelajaran' },
  { id: 'materi', label: 'Materi' },
  { id: 'permainan', label: 'Aktivitas / Quiz' },
  { id: 'peserta', label: 'Peserta' },
];

interface GroupedInsightRow {
  key: string;
  label: string;
  subtitle: string;
  count: number;
  avgScore: number;
  avgCompletion: number;
  statusText: 'Sangat baik' | 'Baik' | 'Perlu penguatan';
}

export function DashboardView({
  levelFilter,
  teacherQuizzes,
  quizHistory,
  playHistory,
  onLevelFilterChange,
  onNavigate,
  onToast,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedActivity, setSelectedActivity] = useState<LearningActivity | null>(null);
  const [insightGroupBy, setInsightGroupBy] = useState<InsightGroupBy>('jenjang');

  const combinedInsightRecords = useMemo<InsightParticipantRecord[]>(() => {
    const fromQuizzes: InsightParticipantRecord[] = quizHistory.map((att) => ({
      id: att.id,
      peserta: att.participantName || 'Peserta Quiz',
      jenjang: att.jenjang,
      kelas: att.kelas,
      mataPelajaran: att.mataPelajaran,
      materi: att.materi,
      permainan: `[Quiz] ${att.quizTitle}`,
      skorPermainan: att.score100,
      ketuntasanPersen:
        att.totalQuestions > 0
          ? Math.round((att.correctCount / att.totalQuestions) * 100)
          : att.score100,
      statusLatihan:
        att.score100 >= 85
          ? 'Sangat baik'
          : att.score100 >= 70
          ? 'Baik'
          : 'Perlu penguatan',
      tanggal: att.completedAt.slice(0, 10),
    }));

    const fromPlay: InsightParticipantRecord[] = playHistory.map((entry) => ({
      id: entry.id,
      peserta: 'Pemain Lokal',
      jenjang: 'sd_mi',
      kelas: 'Sesi Play',
      mataPelajaran: 'Game Edukasi',
      materi: entry.gameTitle,
      permainan: `[Play] ${entry.gameTitle}`,
      skorPermainan: entry.accuracy,
      ketuntasanPersen: entry.accuracy,
      statusLatihan:
        entry.accuracy >= 85
          ? 'Sangat baik'
          : entry.accuracy >= 70
          ? 'Baik'
          : 'Perlu penguatan',
      tanggal: entry.completedAt.slice(0, 10),
    }));

    return [...fromQuizzes, ...fromPlay, ...INSIGHT_PARTICIPANT_RECORDS];
  }, [playHistory, quizHistory]);

  const filteredInsightRecords = useMemo(() => {
    if (levelFilter === 'semua') return combinedInsightRecords;
    return combinedInsightRecords.filter((r) => r.jenjang === levelFilter);
  }, [combinedInsightRecords, levelFilter]);

  const insightSummary = useMemo(() => {
    const total = filteredInsightRecords.length;
    if (total === 0) {
      return { total: 0, avgScore: 0, avgCompletion: 0, needsReview: 0 };
    }
    const avgScore = Math.round(
      filteredInsightRecords.reduce((sum, r) => sum + r.skorPermainan, 0) / total
    );
    const avgCompletion = Math.round(
      filteredInsightRecords.reduce((sum, r) => sum + r.ketuntasanPersen, 0) / total
    );
    const needsReview = filteredInsightRecords.filter(
      (r) => r.statusLatihan === 'Perlu penguatan'
    ).length;
    return { total, avgScore, avgCompletion, needsReview };
  }, [filteredInsightRecords]);

  const groupedRows = useMemo<GroupedInsightRow[]>(() => {
    const buckets = new Map<
      string,
      { label: string; subtitle: string; scoreSum: number; compSum: number; count: number }
    >();

    for (const rec of filteredInsightRecords) {
      let key = '';
      let label = '';
      let subtitle = '';

      switch (insightGroupBy) {
        case 'jenjang':
          key = rec.jenjang;
          label = getEducationLevelLabel(rec.jenjang);
          subtitle = `Kode jenjang: ${rec.jenjang}`;
          break;
        case 'kelas':
          key = `${rec.jenjang}__${formatClassLabel(rec.jenjang, rec.kelas, rec.programKeahlian)}`;
          label = formatClassLabel(rec.jenjang, rec.kelas, rec.programKeahlian);
          subtitle = getEducationLevelLabel(rec.jenjang);
          break;
        case 'mata_pelajaran':
          key = `${rec.jenjang}__${rec.mataPelajaran}`;
          label = rec.mataPelajaran;
          subtitle = getEducationLevelLabel(rec.jenjang);
          break;
        case 'materi':
          key = `${rec.mataPelajaran}__${rec.materi}`;
          label = rec.materi;
          subtitle = `${getEducationLevelLabel(rec.jenjang)} · ${rec.mataPelajaran}`;
          break;
        case 'permainan':
          key = rec.permainan;
          label = rec.permainan;
          subtitle = `${getEducationLevelLabel(rec.jenjang)} · ${rec.mataPelajaran}`;
          break;
        case 'peserta':
          key = rec.id;
          label = rec.peserta;
          subtitle = `${getEducationLevelLabel(rec.jenjang)} · ${formatClassLabel(
            rec.jenjang,
            rec.kelas,
            rec.programKeahlian
          )} · ${rec.permainan}`;
          break;
      }

      const existing = buckets.get(key);
      if (existing) {
        existing.scoreSum += rec.skorPermainan;
        existing.compSum += rec.ketuntasanPersen;
        existing.count += 1;
      } else {
        buckets.set(key, {
          label,
          subtitle,
          scoreSum: rec.skorPermainan,
          compSum: rec.ketuntasanPersen,
          count: 1,
        });
      }
    }

    return Array.from(buckets.entries()).map(([key, bucket]) => {
      const avgScore = Math.round(bucket.scoreSum / bucket.count);
      const avgCompletion = Math.round(bucket.compSum / bucket.count);
      const statusText: GroupedInsightRow['statusText'] =
        avgScore >= 87 ? 'Sangat baik' : avgScore >= 75 ? 'Baik' : 'Perlu penguatan';
      return {
        key,
        label: bucket.label,
        subtitle: bucket.subtitle,
        count: bucket.count,
        avgScore,
        avgCompletion,
        statusText,
      };
    });
  }, [filteredInsightRecords, insightGroupBy]);

  const filteredActivities = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return INITIAL_ACTIVITIES.filter((item) => {
      const matchLevel = levelFilter === 'semua' || item.jenjang === levelFilter;
      const levelText = getEducationLevelLabel(item.jenjang).toLowerCase();
      const classText = formatClassLabel(
        item.jenjang,
        item.kelas,
        item.programKeahlian
      ).toLowerCase();
      const matchQuery =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.mataPelajaran.toLowerCase().includes(query) ||
        item.materi.toLowerCase().includes(query) ||
        item.module.toLowerCase().includes(query) ||
        levelText.includes(query) ||
        classText.includes(query);
      return matchLevel && matchQuery;
    });
  }, [levelFilter, searchQuery]);

  const totalQuizCount = OFFICIAL_TKA_QUIZZES.length + teacherQuizzes.length;
  const localCompletedRuns = playHistory.length + quizHistory.length;

  const kpis = [
    {
      label: 'Game di Play',
      value: `${TATA_PLAY_GAMES.length} game`,
      hint: 'Mode Solo, Guru & Murid',
    },
    {
      label: 'Paket Quiz & TKA',
      value: `${totalQuizCount} paket`,
      hint: `${teacherQuizzes.length} buatan guru`,
    },
    {
      label: 'Rata-rata Skor Insight',
      value: String(insightSummary.avgScore),
      hint: `Ketuntasan ${insightSummary.avgCompletion}%`,
    },
    {
      label: 'Perlu Penguatan',
      value: `${insightSummary.needsReview} catatan`,
      hint: `${localCompletedRuns} sesi lokal baru`,
    },
  ];

  const handleResetFilters = () => {
    setSearchQuery('');
    onLevelFilterChange('semua');
  };

  return (
    <div className="space-y-8">
      {/* Header Sambutan Dashboard + Insight */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#3478F6] mb-1">
            Dashboard &amp; Insight · TATA PLAY &amp; QUIZ
          </p>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172B59]"
            style={{ textWrap: 'balance' }}
          >
            Ringkasan aktivitas &amp; insight pembelajaran
          </h1>
          <p className="text-sm text-[#1C2435]/75 mt-1.5 max-w-2xl">
            Pantau hasil latihan dari Play dan Quiz lintas jenjang, sekaligus kelola kuis buatan Anda dari satu halaman.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          Buka Create Quiz
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Strip */}
      <section
        aria-label="Ringkasan angka utama"
        className="grid grid-cols-2 lg:grid-cols-4 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#D9E2F2]"
      >
        {kpis.map((item, idx) => (
          <div
            key={item.label}
            className={`p-5 ${idx % 2 === 1 ? 'border-l border-[#D9E2F2] lg:border-l-0' : ''}`}
          >
            <p className="text-xs font-medium text-[#1C2435]/65">{item.label}</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#172B59] mt-2">
              {item.value}
            </p>
            <p className="text-xs text-[#1C2435]/70 mt-1">{item.hint}</p>
          </div>
        ))}
      </section>

      {/* BAGIAN INSIGHT TERPADU */}
      <section
        aria-label="Insight dan analitik belajar"
        className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-[#D9E2F2] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <BarChart3 className="w-5 h-5 text-[#25B98A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-bold text-[#172B59]">
                  Insight &amp; Pemetaan Hasil Belajar ({insightSummary.total} catatan)
                </h2>
                <p className="text-xs text-[#1C2435]/65 mt-0.5">
                  Menggabungkan hasil Play, riwayat Quiz TKA lokal, dan sampel kelas menurut dimensi pilihan.
                </p>
              </div>
            </div>
            <LevelFilterBar
              value={levelFilter}
              onChange={onLevelFilterChange}
              ariaLabel="Filter jenjang insight dasbor"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#1C2435]/65 mr-1">
              Kelompokkan menurut:
            </span>
            <div
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E9EFFB] border border-[#D9E2F2] rounded-lg"
              role="tablist"
              aria-label="Dimensi pengelompokan insight"
            >
              {GROUP_OPTIONS.map((option) => {
                const isActive = insightGroupBy === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setInsightGroupBy(option.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#172B59] shadow-sm'
                        : 'text-[#1C2435]/70 hover:text-[#172B59]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#E9EFFB] border border-[#BBD4FF] text-xs text-[#172B59]">
            <Info className="w-4 h-4 text-[#3478F6] shrink-0 mt-0.5" />
            <p className="leading-snug">
              <strong className="font-semibold">Catatan evaluasi:</strong> Skor di Dashboard Insight digunakan untuk memetakan materi yang perlu penguatan dan{' '}
              <strong className="font-semibold">bukan otomatis menjadi nilai resmi rapor</strong>.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D9E2F2] bg-[#F2F5FC] text-xs font-semibold text-[#172B59]">
                <th className="py-3 px-6">
                  {GROUP_OPTIONS.find((g) => g.id === insightGroupBy)?.label}
                </th>
                <th className="py-3 px-4 text-right">Data</th>
                <th className="py-3 px-4">Ketuntasan</th>
                <th className="py-3 px-4 text-right">Skor rata-rata</th>
                <th className="py-3 px-6 text-right">Status belajar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9E2F2]">
              {groupedRows.map((row) => (
                <tr key={row.key} className="hover:bg-[#F2F5FC] transition-colors">
                  <td className="py-3.5 px-6 min-w-[210px]">
                    <p className="font-semibold text-[#172B59]">{row.label}</p>
                    <p className="text-xs text-[#1C2435]/60 mt-0.5">{row.subtitle}</p>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#1C2435]/80">
                    {row.count}
                  </td>
                  <td className="py-3.5 px-4 min-w-[160px]">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-[#E9EFFB] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${row.avgCompletion}%`,
                            backgroundColor:
                              row.statusText === 'Perlu penguatan'
                                ? '#8157D9'
                                : row.statusText === 'Sangat baik'
                                ? '#25B98A'
                                : '#3478F6',
                          }}
                        />
                      </div>
                      <span className="font-mono tabular-nums text-xs text-[#172B59] w-10 text-right">
                        {row.avgCompletion}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#172B59]">
                    {row.avgScore}
                  </td>
                  <td className="py-3.5 px-6 text-right whitespace-nowrap">
                    <span
                      className={`text-xs font-semibold ${
                        row.statusText === 'Perlu penguatan'
                          ? 'text-[#8157D9]'
                          : row.statusText === 'Sangat baik'
                          ? 'text-[#25B98A]'
                          : 'text-[#3478F6]'
                      }`}
                    >
                      {row.statusText}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Kolom Aktivitas & Pintasan Menu */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl overflow-hidden">
          <div className="p-5 border-b border-[#D9E2F2] space-y-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold text-[#172B59]">
                Rekomendasi aktivitas &amp; paket soal
              </h2>
              <p className="text-xs text-[#1C2435]/65 tabular-nums">
                Menampilkan {filteredActivities.length} dari {INITIAL_ACTIVITIES.length} topik unggulan
              </p>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#1C2435]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, mapel, materi, jenjang, atau modul..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] placeholder:text-[#1C2435]/50 focus:outline-none focus:ring-2 focus:ring-[#3478F6]/30 focus:border-[#3478F6]"
              />
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-base font-semibold text-[#172B59]">
                Tidak ada aktivitas yang cocok
              </p>
              <p className="text-sm text-[#1C2435]/70 mt-1 mb-5">
                Coba ubah kata kunci pencarian atau pilih jenjang lain.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#3478F6] bg-[#E9EFFB] hover:bg-[#BBD4FF]/50 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Atur Ulang Filter
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F2]">
              {filteredActivities.map((activity) => {
                const statusText = activity.statusGuru;
                const statusTone =
                  statusText === 'Siap digunakan' ||
                  statusText === 'Siap diujikan' ||
                  statusText === 'Gratis sementara'
                    ? 'text-[#25B98A]'
                    : 'text-[#8157D9]';

                return (
                  <button
                    key={activity.id}
                    type="button"
                    onClick={() => setSelectedActivity(activity)}
                    className="w-full text-left p-5 hover:bg-[#F2F5FC] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#172B59] truncate">
                        {activity.title}
                      </p>
                      <p className="text-xs text-[#1C2435]/65 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="font-semibold text-[#3478F6]">{activity.module}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getEducationLevelLabel(activity.jenjang)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {formatClassLabel(
                            activity.jenjang,
                            activity.kelas,
                            activity.programKeahlian
                          )}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activity.mataPelajaran}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{activity.durasiMenit} mnt</span>
                      </p>
                    </div>
                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <span className={`text-xs font-semibold ${statusTone}`}>{statusText}</span>
                      <span className="text-xs text-[#1C2435]/55">{activity.updatedAt}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Panel Samping Pintasan Cepat */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-5">
            <h2 className="text-base font-bold text-[#172B59] mb-3">Akses Cepat Menu</h2>
            <div className="divide-y divide-[#D9E2F2]">
              {(
                [
                  {
                    route: 'play' as AppRoute,
                    title: 'Play',
                    desc: 'Game 2D & 3D · Solo, Guru & Murid',
                    icon: Gamepad2,
                  },
                  {
                    route: 'quiz' as AppRoute,
                    title: 'Quiz (Formatif, Sumatif & TKA)',
                    desc: 'Asesmen fokus dengan timer & pembahasan',
                    icon: ClipboardCheck,
                  },
                  {
                    route: 'create' as AppRoute,
                    title: 'Create Quiz',
                    desc: 'Studio guru buat soal & kode quiz',
                    icon: PenTool,
                  },
                ] as const
              ).map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.route}
                    type="button"
                    onClick={() => onNavigate(mod.route)}
                    className="w-full py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left group cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-lg bg-[#F2F5FC] border border-[#D9E2F2] flex items-center justify-center text-[#3478F6]">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#172B59] group-hover:text-[#3478F6] transition-colors">
                          {mod.title}
                        </p>
                        <p className="text-xs text-[#1C2435]/60 mt-0.5">{mod.desc}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#1C2435]/45 group-hover:text-[#3478F6] shrink-0 transition-colors" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#E9EFFB] border border-[#BBD4FF] rounded-xl p-5">
            <p className="text-xs font-semibold text-[#8157D9] mb-1">Akun &amp; Sinkronisasi</p>
            <h3 className="text-base font-bold text-[#172B59] mb-1.5">
              Login Guru (Google) &amp; Pengelola
            </h3>
            <p className="text-sm text-[#1C2435]/75 leading-relaxed mb-4">
              Guru yang belum terdaftar wajib masuk memakai akun Google agar kuis dan progres kelas tersimpan di cloud. Login pengelola tersedia di menu Login yang sama.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="text-sm font-semibold text-[#3478F6] hover:text-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer"
            >
              Buka Menu Login
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </aside>
      </div>

      {/* Modal Detail Aktivitas */}
      {selectedActivity && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#172B59]/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-aktivitas-judul"
          onClick={() => setSelectedActivity(null)}
        >
          <div
            className="w-full max-w-lg bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-[#D9E2F2] flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#1C2435]/65 mb-1">
                  {selectedActivity.module} · {getEducationLevelLabel(selectedActivity.jenjang)} ·{' '}
                  {selectedActivity.mataPelajaran}
                </p>
                <h3 id="modal-aktivitas-judul" className="text-xl font-bold text-[#172B59]">
                  {selectedActivity.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedActivity(null)}
                className="p-1.5 text-[#1C2435]/60 hover:text-[#172B59] hover:bg-[#E9EFFB] rounded-lg"
                aria-label="Tutup detail aktivitas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-[#1C2435]/80 leading-relaxed">
                {selectedActivity.description}
              </p>

              <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-[#D9E2F2] text-sm">
                <div>
                  <dt className="text-xs text-[#1C2435]/60">Jenjang &amp; kelas</dt>
                  <dd className="font-semibold text-[#172B59] mt-0.5">
                    {formatClassLabel(
                      selectedActivity.jenjang,
                      selectedActivity.kelas,
                      selectedActivity.programKeahlian
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#1C2435]/60">Materi</dt>
                  <dd className="font-semibold text-[#172B59] mt-0.5">
                    {selectedActivity.materi}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="px-6 py-4 bg-[#F2F5FC] border-t border-[#D9E2F2] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedActivity(null)}
                className="px-4 py-2 text-sm font-semibold text-[#1C2435]/75 hover:text-[#172B59] transition-colors cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetRoute =
                    selectedActivity.module === 'QUIZ'
                      ? 'quiz'
                      : selectedActivity.module === 'CREATE'
                      ? 'create'
                      : 'play';
                  setSelectedActivity(null);
                  onNavigate(targetRoute);
                  onToast(`Membuka menu ${selectedActivity.module}`);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg transition-colors cursor-pointer"
              >
                Buka Menu {selectedActivity.module}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
