import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileCheck2,
  History,
  KeyRound,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { formatClassLabel, getEducationLevelLabel } from '../../data/educationLevels';
import { OFFICIAL_TKA_QUIZZES } from '../../data/quizPacks';
import {
  QUIZ_ASSESSMENT_LABELS,
  QuizAssessmentCategory,
  QuizAttemptRecord,
  QuizSourceType,
  TkaQuizPack,
} from '../../types/quiz';
import { AppRoute, EducationLevelFilter } from '../../types/tata';
import { clearQuizHistory } from '../../utils/quizStorage';
import { LevelFilterBar } from '../EducationControls';
import { TkaExamRunner } from './TkaExamRunner';

interface TataQuizHubProps {
  teacherQuizzes: TkaQuizPack[];
  officialQuizzes?: TkaQuizPack[];
  quizHistory: QuizAttemptRecord[];
  onRecordAttempt: (attempt: QuizAttemptRecord) => void;
  onClearHistory: () => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string) => void;
  isAdmin?: boolean;
  onEditQuiz?: (quiz: TkaQuizPack) => void;
  onDeleteQuiz?: (id: string) => void;
  onTogglePublishQuiz?: (id: string) => void;
}

export function TataQuizHub({
  teacherQuizzes,
  officialQuizzes = OFFICIAL_TKA_QUIZZES,
  quizHistory,
  onRecordAttempt,
  onClearHistory,
  onNavigate,
  onToast,
  isAdmin = false,
  onEditQuiz,
  onDeleteQuiz,
  onTogglePublishQuiz,
}: TataQuizHubProps) {
  const [activeQuiz, setActiveQuiz] = useState<TkaQuizPack | null>(null);
  const [participantName, setParticipantName] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [levelFilter, setLevelFilter] = useState<EducationLevelFilter>('semua');
  const [assessmentFilter, setAssessmentFilter] = useState<'semua' | QuizAssessmentCategory>('semua');
  const [sourceFilter, setSourceFilter] = useState<'semua' | QuizSourceType>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'catalog' | 'history'>('catalog');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const allPublishedQuizzes = useMemo(() => {
    const teacherList = isAdmin
      ? teacherQuizzes
      : teacherQuizzes.filter((q) => q.isPublished && q.questions.length > 0);
    const officialList = isAdmin
      ? officialQuizzes
      : officialQuizzes.filter((q) => q.isPublished && q.questions.length > 0);
    return [...teacherList, ...officialList];
  }, [isAdmin, officialQuizzes, teacherQuizzes]);

  const filteredQuizzes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPublishedQuizzes.filter((pack) => {
      if (levelFilter !== 'semua' && pack.jenjang !== levelFilter) return false;
      if (assessmentFilter !== 'semua' && (pack.assessmentType ?? 'tka') !== assessmentFilter)
        return false;
      if (sourceFilter !== 'semua' && pack.sourceType !== sourceFilter) return false;
      if (q) {
        const hay = [
          pack.title,
          pack.code,
          pack.mataPelajaran,
          pack.materi,
          pack.creatorName,
          QUIZ_ASSESSMENT_LABELS[pack.assessmentType ?? 'tka'],
          getEducationLevelLabel(pack.jenjang),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allPublishedQuizzes, assessmentFilter, levelFilter, searchQuery, sourceFilter]);

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) {
      onToast('Masukkan kode quiz terlebih dahulu, misalnya TKASD01.');
      return;
    }
    const found = [...teacherQuizzes, ...officialQuizzes].find(
      (q) => q.code.toUpperCase() === cleaned
    );
    if (!found) {
      onToast(`Kode quiz "${cleaned}" tidak ditemukan. Periksa kembali kode dari guru.`);
      return;
    }
    if (found.questions.length === 0) {
      onToast(`Quiz "${found.title}" belum memiliki soal.`);
      return;
    }
    setActiveQuiz(found);
  };

  if (activeQuiz) {
    return (
      <TkaExamRunner
        quiz={activeQuiz}
        participantName={participantName.trim() || 'Peserta'}
        onCompleteAttempt={onRecordAttempt}
        onExit={() => {
          setActiveQuiz(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  return (
    <div className="space-y-7">
      {/* Header Serius & Fokus Mode TKA */}
      <section className="bg-gradient-to-br from-[#0F1E42] via-[#172B59] to-[#1E3A8A] text-white rounded-2xl p-6 sm:p-8 border border-[#263663] shadow-lg">
        <div className="grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#93C5FD]">
              <ShieldCheck className="w-4 h-4 text-[#6EE7B7]" />
              Quiz Mode Fokus · Asesmen Formatif, Sumatif, &amp; TKA
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Asesmen Fokus: Formatif, Sumatif, &amp; TKA
            </h1>
            <p className="text-sm text-white/80 leading-relaxed max-w-2xl">
              Tampilan tenang tanpa distraksi untuk asesmen formatif harian, ulangan sumatif bab, hingga latihan berstandar TKA—lengkap dengan stimulus bacaan, timer, penanda ragu-ragu, dan pembahasan soal.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#BBD4FF]">
              <span>Formatif &amp; Sumatif</span>
              <span aria-hidden="true">·</span>
              <span>Latihan TKA</span>
              <span aria-hidden="true">·</span>
              <span>Tersimpan ke Insight Dashboard</span>
            </div>
          </div>

          {/* Kartu Masuk via Kode Quiz */}
          <form
            onSubmit={handleJoinByCode}
            className="lg:col-span-5 bg-[#FFFFFF]/10 border border-white/20 rounded-xl p-5 space-y-3 backdrop-blur-sm"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#6EE7B7]">
              <KeyRound className="w-4 h-4" />
              Masuk dengan Kode Quiz Guru / TKA
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                placeholder="Nama lengkap peserta (opsional)"
                className="w-full px-3.5 py-2 text-xs bg-[#0B132B]/70 border border-white/20 rounded-lg text-white placeholder:text-white/50 focus:outline-none focus:border-[#93C5FD]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Kode, mis: TKASD01"
                  maxLength={12}
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono uppercase bg-[#0B132B]/80 border border-white/20 rounded-lg text-white placeholder:normal-case placeholder:font-sans placeholder:text-white/50 focus:outline-none focus:border-[#93C5FD]"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 text-xs font-bold text-white bg-[#25B98A] hover:bg-[#1E9F76] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mulai
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Switcher Tab Katalog vs Riwayat TKA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'catalog'}
            onClick={() => setActiveTab('catalog')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-[#172B59] text-white'
                : 'text-[#52607A] hover:text-[#172B59]'
            }`}
          >
            Paket Quiz ({allPublishedQuizzes.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[#172B59] text-white'
                : 'text-[#52607A] hover:text-[#172B59]'
            }`}
          >
            Riwayat Hasil ({quizHistory.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Buat Quiz Baru di Create Quiz
        </button>
      </div>

      {activeTab === 'catalog' ? (
        <div className="space-y-5">
          {/* Filter Paket Quiz */}
          <div className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <LevelFilterBar
                value={levelFilter}
                onChange={setLevelFilter}
                ariaLabel="Filter jenjang paket quiz"
              />
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 p-1 bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg">
                  {(
                    [
                      { id: 'semua', label: 'Semua Jenis' },
                      { id: 'formatif', label: 'Formatif' },
                      { id: 'sumatif', label: 'Sumatif' },
                      { id: 'tka', label: 'TKA' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAssessmentFilter(item.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        assessmentFilter === item.id
                          ? 'bg-[#FFFFFF] text-[#172B59] shadow-sm'
                          : 'text-[#52607A] hover:text-[#172B59]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg">
                  {(
                    [
                      { id: 'semua', label: 'Semua' },
                      { id: 'official_tka', label: 'Resmi' },
                      { id: 'teacher_created', label: 'Quiz Guru' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSourceFilter(item.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        sourceFilter === item.id
                          ? 'bg-[#FFFFFF] text-[#172B59] shadow-sm'
                          : 'text-[#52607A] hover:text-[#172B59]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#52607A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari paket TKA, kode quiz, mata pelajaran, atau materi..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] placeholder:text-[#52607A]/70 focus:outline-none focus:ring-2 focus:ring-[#3478F6]/30 focus:border-[#3478F6]"
              />
            </div>
          </div>

          {filteredQuizzes.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-bold text-[#172B59]">
                Belum ada paket quiz yang cocok
              </p>
              <p className="text-sm text-[#52607A]">
                Ubah filter jenjang atau buat paket soal baru di menu Create Quiz.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLevelFilter('semua');
                  setAssessmentFilter('semua');
                  setSourceFilter('semua');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#3478F6] bg-[#E9EFFB] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filter
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-5">
              {filteredQuizzes.map((pack) => {
                const isTeacher = pack.sourceType === 'teacher_created';
                return (
                  <article
                    key={pack.id}
                    className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-6 flex flex-col justify-between gap-5 hover:border-[#3478F6]/60 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            isTeacher ? 'text-[#8157D9]' : 'text-[#3478F6]'
                          }`}
                        >
                          {QUIZ_ASSESSMENT_LABELS[pack.assessmentType ?? 'tka']} ·{' '}
                          {isTeacher ? 'Quiz Guru' : 'Resmi'} ·{' '}
                          {getEducationLevelLabel(pack.jenjang)}
                        </span>
                        <span className="font-mono font-bold text-[#172B59] bg-[#F2F5FC] border border-[#D9E2F2] px-2.5 py-0.5 rounded">
                          {pack.code}
                        </span>
                      </div>

                      <div>
                        <h2 className="text-lg font-bold text-[#172B59]">{pack.title}</h2>
                        <p className="text-xs text-[#52607A] mt-0.5">
                          {formatClassLabel(pack.jenjang, pack.kelas, pack.programKeahlian)} ·{' '}
                          {pack.mataPelajaran} · {pack.materi}
                        </p>
                      </div>

                      <p className="text-sm text-[#1C2435]/80 leading-relaxed">
                        {pack.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#D9E2F2] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4 text-xs text-[#52607A] font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <FileCheck2 className="w-3.5 h-3.5 text-[#3478F6]" />
                          {pack.questions.length} soal
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#8157D9]" />
                          {pack.durationMinutes} mnt
                        </span>
                        <span className="font-sans text-[#52607A]">{pack.creatorName}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isAdmin && (
                          <>
                            {onTogglePublishQuiz && (
                              <button
                                type="button"
                                onClick={() => onTogglePublishQuiz(pack.id)}
                                className={`px-2.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                                  pack.isPublished
                                    ? 'bg-[#25B98A]/10 border-[#25B98A]/35 text-[#059669]'
                                    : 'bg-[#FEF3C7]/70 border-[#F59E0B]/40 text-[#B45309]'
                                }`}
                                title="Ubah status tampil Quiz Fokus"
                              >
                                {pack.isPublished ? 'Aktif' : 'Draf'}
                              </button>
                            )}
                            {onEditQuiz && (
                              <button
                                type="button"
                                onClick={() => onEditQuiz(pack)}
                                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#172B59] bg-[#E9EFFB] hover:bg-[#D9E2F2] rounded-lg transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                            )}
                            {onDeleteQuiz && (
                              confirmDeleteId === pack.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteId(null);
                                      onDeleteQuiz(pack.id);
                                    }}
                                    className="px-2.5 py-2 text-xs font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                                  >
                                    Yakin Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-2 text-xs font-semibold text-[#52607A] bg-[#F2F5FC] rounded-lg cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(pack.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#DC2626] bg-[#FEE2E2]/80 hover:bg-[#FEE2E2] rounded-lg transition-colors cursor-pointer"
                                  aria-label={`Hapus ${pack.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Hapus
                                </button>
                              )
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveQuiz(pack)}
                          disabled={pack.questions.length === 0}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#172B59] hover:bg-[#3478F6] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Kerjakan Fokus
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ----------------------------- TAB RIWAYAT TKA ---------------------------- */
        <section className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D9E2F2] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#3478F6]" />
              <h2 className="text-base font-bold text-[#172B59]">
                Riwayat Pengerjaan Quiz TKA ({quizHistory.length})
              </h2>
            </div>
            {quizHistory.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearQuizHistory();
                  onClearHistory();
                  onToast('Riwayat quiz lokal dibersihkan.');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52607A] hover:text-[#DC2626] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Riwayat
              </button>
            )}
          </div>

          {quizHistory.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-[#3478F6]/60 mx-auto" />
              <p className="text-sm font-bold text-[#172B59]">
                Belum ada riwayat evaluasi TKA
              </p>
              <p className="text-xs text-[#52607A] max-w-md mx-auto">
                Selesaikan salah satu paket Quiz di atas untuk mencatat skor dan analisis kompetensi ke Dashboard Insight.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#172B59] rounded-lg cursor-pointer"
              >
                Pilih Paket Quiz
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D9E2F2] bg-[#F2F5FC] text-xs font-semibold text-[#172B59]">
                    <th className="py-3 px-6">Paket Quiz</th>
                    <th className="py-3 px-4">Peserta</th>
                    <th className="py-3 px-4">Jenjang &amp; Mapel</th>
                    <th className="py-3 px-4 text-right">Benar</th>
                    <th className="py-3 px-6 text-right">Skor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9E2F2]">
                  {quizHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F2F5FC]/70">
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-[#172B59]">{item.quizTitle}</p>
                        <p className="text-xs text-[#52607A] font-mono">{item.quizCode}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-[#1C2435]">
                        {item.participantName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#52607A]">
                        {getEducationLevelLabel(item.jenjang)} · {item.mataPelajaran}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#52607A]">
                        {item.correctCount}/{item.totalQuestions}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono tabular-nums font-bold text-[#3478F6]">
                        {item.score100}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
