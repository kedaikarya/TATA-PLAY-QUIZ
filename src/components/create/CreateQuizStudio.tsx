import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Database,
  Eye,
  FilePlus2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  formatClassLabel,
  getClassesForLevel,
  getEducationLevelLabel,
  getSubjectsForLevel,
  getVocationalProgramsForLevel,
} from '../../data/educationLevels';
import { PlanTier } from '../../types/platform';
import {
  QUIZ_ASSESSMENT_LABELS,
  QuizAssessmentCategory,
  QuizQuestionType,
  TkaQuestion,
  TkaQuizPack,
} from '../../types/quiz';
import { AppRoute, EducationLevelId } from '../../types/tata';
import { EducationClassSelector } from '../EducationControls';
import { TkaExamRunner } from '../quiz/TkaExamRunner';

interface CreateQuizStudioProps {
  teacherQuizzes: TkaQuizPack[];
  userEmail?: string | null;
  planTier?: PlanTier;
  onSignInGoogle?: () => void;
  onSaveQuiz: (quiz: TkaQuizPack) => void;
  onDeleteQuiz: (id: string) => void;
  onTogglePublish: (id: string) => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string) => void;
}

function generateQuizCode(jenjang: EducationLevelId): string {
  const prefixMap: Record<EducationLevelId, string> = {
    paud_tk: 'TK',
    sd_mi: 'SD',
    smp_mts: 'MP',
    sma_ma: 'MA',
    smk: 'MK',
  };
  const num = Math.floor(100 + Math.random() * 899);
  return `QZ${prefixMap[jenjang]}${num}`;
}

function createEmptyQuestion(index: number): TkaQuestion {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'single_choice',
    topicTag: `Kompetensi ${index + 1}`,
    stimulusTitle: '',
    stimulusText: '',
    prompt: '',
    options: ['', '', '', ''],
    correctIndices: [0],
    shortAnswerText: '',
    explanation: '',
    weight: 20,
  };
}

export function CreateQuizStudio({
  teacherQuizzes,
  userEmail,
  planTier = 'free',
  onSignInGoogle,
  onSaveQuiz,
  onDeleteQuiz,
  onTogglePublish,
  onNavigate,
  onToast,
}: CreateQuizStudioProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assessmentType, setAssessmentType] = useState<QuizAssessmentCategory>('formatif');
  const [jenjang, setJenjang] = useState<EducationLevelId>('sd_mi');
  const [kelas, setKelas] = useState<string>(getClassesForLevel('sd_mi')[4] ?? 'Kelas 5');
  const [programKeahlian, setProgramKeahlian] = useState<string>(
    getVocationalProgramsForLevel('smk')[0] ?? ''
  );
  const [mataPelajaran, setMataPelajaran] = useState<string>(
    getSubjectsForLevel('sd_mi')[0] ?? 'Matematika'
  );
  const [materi, setMateri] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [code, setCode] = useState(() => generateQuizCode('sd_mi'));
  const [isPublished, setIsPublished] = useState(true);
  const [questions, setQuestions] = useState<TkaQuestion[]>(() => [createEmptyQuestion(0)]);
  const [previewQuiz, setPreviewQuiz] = useState<TkaQuizPack | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const subjectSuggestions = getSubjectsForLevel(jenjang);

  const handleEducationChange = (next: {
    jenjang: EducationLevelId;
    kelas: string;
    programKeahlian: string;
  }) => {
    setJenjang(next.jenjang);
    setKelas(next.kelas);
    setProgramKeahlian(next.programKeahlian);
    const nextSubjects = getSubjectsForLevel(next.jenjang);
    if (!nextSubjects.includes(mataPelajaran)) {
      setMataPelajaran(nextSubjects[0] ?? 'Umum');
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setAssessmentType('formatif');
    setMateri('');
    setDurationMinutes(15);
    setCode(generateQuizCode(jenjang));
    setIsPublished(true);
    setQuestions([createEmptyQuestion(0)]);
  };

  const loadQuizIntoEditor = (pack: TkaQuizPack) => {
    setEditingId(pack.id);
    setTitle(pack.title);
    setDescription(pack.description);
    setAssessmentType(pack.assessmentType ?? 'formatif');
    setJenjang(pack.jenjang);
    setKelas(pack.kelas);
    setProgramKeahlian(pack.programKeahlian ?? getVocationalProgramsForLevel('smk')[0] ?? '');
    setMataPelajaran(pack.mataPelajaran);
    setMateri(pack.materi);
    setDurationMinutes(pack.durationMinutes);
    setCode(pack.code);
    setIsPublished(pack.isPublished);
    setQuestions(
      pack.questions.length > 0
        ? pack.questions.map((q) => ({ ...q, options: q.options ? [...q.options] : ['', '', '', ''] }))
        : [createEmptyQuestion(0)]
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onToast(`Memuat "${pack.title}" ke editor Create Quiz.`);
  };

  const updateQuestion = (index: number, patch: Partial<TkaQuestion>) => {
    setQuestions((prev) => prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q)));
  };

  const handleTypeChange = (index: number, nextType: QuizQuestionType) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== index) return q;
        if (nextType === 'true_false') {
          return {
            ...q,
            type: nextType,
            options: ['Benar', 'Salah'],
            correctIndices: [0],
          };
        }
        if (nextType === 'short_answer') {
          return {
            ...q,
            type: nextType,
            shortAnswerText: q.shortAnswerText || '',
          };
        }
        const opts =
          q.options && q.options.length >= 4 && q.type !== 'true_false'
            ? q.options
            : ['', '', '', ''];
        return {
          ...q,
          type: nextType,
          options: opts,
          correctIndices:
            q.correctIndices && q.correctIndices.length > 0 ? [q.correctIndices[0]] : [0],
        };
      })
    );
  };

  const handleToggleCorrectIndex = (qIdx: number, optIdx: number) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIdx) return q;
        if (q.type === 'multi_choice') {
          const current = q.correctIndices ?? [];
          const exists = current.includes(optIdx);
          const next = exists
            ? current.filter((i) => i !== optIdx)
            : [...current, optIdx].sort((a, b) => a - b);
          return { ...q, correctIndices: next.length > 0 ? next : [optIdx] };
        }
        return { ...q, correctIndices: [optIdx] };
      })
    );
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const buildPack = (): TkaQuizPack | null => {
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      onToast('Isi judul quiz terlebih dahulu.');
      return null;
    }

    const validQuestions = questions
      .map((q, idx) => ({
        ...q,
        prompt: q.prompt.trim(),
        topicTag: q.topicTag.trim() || `Topik ${idx + 1}`,
        stimulusTitle: q.stimulusTitle?.trim() || undefined,
        stimulusText: q.stimulusText?.trim() || undefined,
        explanation:
          q.explanation.trim() || 'Pembahasan belum diisi oleh pembuat soal.',
        options:
          q.type === 'short_answer'
            ? undefined
            : q.type === 'true_false'
            ? ['Benar', 'Salah']
            : (q.options ?? ['', '', '', '']).map((o, i) => o.trim() || `Pilihan ${i + 1}`),
      }))
      .filter((q) => q.prompt.length > 0);

    if (validQuestions.length === 0) {
      onToast('Tambahkan minimal 1 pertanyaan yang terisi sebelum menyimpan.');
      return null;
    }

    for (let i = 0; i < validQuestions.length; i++) {
      if (
        validQuestions[i].type === 'short_answer' &&
        !(validQuestions[i].shortAnswerText ?? '').trim()
      ) {
        onToast(`Soal ${i + 1} (Isian Singkat) memerlukan kunci jawaban.`);
        return null;
      }
    }

    const now = new Date().toISOString();
    return {
      id: editingId ?? `teacher-quiz-${Date.now()}`,
      code: (code.trim().toUpperCase() || generateQuizCode(jenjang)).slice(0, 12),
      title: cleanedTitle,
      description:
        description.trim() ||
        `Asesmen ${QUIZ_ASSESSMENT_LABELS[assessmentType]} ${mataPelajaran} (${
          materi.trim() || 'Latihan Terstruktur'
        }) buatan guru.`,
      assessmentType,
      sourceType: 'teacher_created',
      creatorName: 'Guru (Studio Create Quiz)',
      jenjang,
      kelas,
      programKeahlian: jenjang === 'smk' ? programKeahlian : undefined,
      mataPelajaran: mataPelajaran || 'Umum',
      materi: materi.trim() || 'Evaluasi Materi',
      durationMinutes: Math.max(5, Math.min(180, durationMinutes || 15)),
      isPublished,
      createdAt: now,
      updatedAt: now,
      questions: validQuestions,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pack = buildPack();
    if (!pack) return;
    onSaveQuiz(pack);
    onToast(
      `Quiz "${pack.title}" (Kode: ${pack.code}) tersimpan${
        pack.isPublished ? ' dan siap diujikan di menu Quiz.' : ' sebagai draf.'
      }`
    );
    resetForm();
  };

  const handleCopyCode = async (quizCode: string) => {
    try {
      await navigator.clipboard.writeText(quizCode);
      setCopiedCode(quizCode);
      onToast(`Kode quiz "${quizCode}" disalin.`);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      onToast(`Kode quiz: ${quizCode}`);
    }
  };

  if (previewQuiz) {
    return (
      <TkaExamRunner
        quiz={previewQuiz}
        participantName="Uji Coba Guru"
        onCompleteAttempt={() =>
          onToast('Uji coba selesai! Hasil pratinjau tidak masuk laporan murid.')
        }
        onExit={() => setPreviewQuiz(null)}
      />
    );
  }

  return (
    <div className="space-y-7">
      {/* Header Studio Create Quiz */}
      <section className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-[#8157D9]">
            Create Quiz · Studio Penyusun Asesmen Guru (Bukan Game Builder)
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172B59]">
            Buat Quiz Formatif, Sumatif, &amp; Latihan TKA
          </h1>
          <p className="text-sm text-[#52607A] leading-relaxed">
            Susun asesmen formatif harian, ulangan sumatif, hingga latihan TKA dengan Pilihan Ganda, PG Kompleks, Benar/Salah, atau Isian Singkat. Setiap quiz mendapat <strong className="text-[#172B59]">Kode Quiz</strong> yang langsung bisa dikerjakan siswa di menu <strong className="text-[#3478F6]">Quiz</strong>.
          </p>
        </div>

        <div className="bg-[#F2F5FC] border border-[#D9E2F2] rounded-xl p-4 max-w-sm space-y-2.5 text-xs">
          <p className="font-bold text-[#172B59] inline-flex items-center gap-1.5">
            <Database className="w-4 h-4 text-[#8157D9]" />
            {userEmail ? 'Tersinkron ke Firebase Firestore' : 'Mode Lokal Browser'}
          </p>
          <p className="text-[#52607A] leading-relaxed">
            {userEmail ? (
              <>
                Login sebagai <strong className="text-[#172B59]">{userEmail}</strong> (
                {planTier === 'guru_pro' ? 'Paket Guru Aktif' : 'Akun Dasar'}). Quiz tersimpan ke Firestore &amp; langsung bisa diujikan lewat kode di menu <strong>Quiz</strong>.
              </>
            ) : (
              'Login dengan akun Google atau email Guru agar paket soal dan kode kuis Anda tersinkron otomatis ke Firebase Firestore.'
            )}
          </p>
          {!userEmail && onSignInGoogle && (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg transition-colors cursor-pointer"
            >
              Login Google Guru
            </button>
          )}
        </div>
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Form Builder Utama */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-[#FFFFFF] border border-[#D9E2F2] rounded-2xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D9E2F2]">
            <div>
              <h2 className="text-lg font-bold text-[#172B59]">
                {editingId ? 'Edit Paket Quiz' : 'Identitas & Pengaturan Quiz'}
              </h2>
              <p className="text-xs text-[#52607A]">
                Tentukan jenjang, materi, durasi ujian, dan kode berbagi untuk siswa.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#8157D9] hover:underline cursor-pointer"
              >
                + Buat Quiz Baru
              </button>
            )}
          </div>

          <EducationClassSelector
            idPrefix="quiz-create"
            jenjang={jenjang}
            kelas={kelas}
            programKeahlian={programKeahlian}
            onChange={handleEducationChange}
          />

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="qc-title" className="block text-xs font-semibold text-[#172B59] mb-1.5">
                Judul Quiz / Paket Soal
              </label>
              <input
                id="qc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Mis: Evaluasi TKA Literasi & Numerasi Bab 2"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] focus:outline-none focus:ring-2 focus:ring-[#8157D9]/30 focus:border-[#8157D9]"
              />
            </div>

            <div>
              <label htmlFor="qc-subject" className="block text-xs font-semibold text-[#172B59] mb-1.5">
                Mata Pelajaran
              </label>
              <select
                id="qc-subject"
                value={mataPelajaran}
                onChange={(e) => setMataPelajaran(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] focus:outline-none focus:ring-2 focus:ring-[#8157D9]/30 focus:border-[#8157D9]"
              >
                {subjectSuggestions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="qc-type" className="block text-xs font-semibold text-[#172B59] mb-1.5">
                Jenis Asesmen
              </label>
              <select
                id="qc-type"
                value={assessmentType}
                onChange={(e) => setAssessmentType(e.target.value as QuizAssessmentCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] focus:outline-none focus:ring-2 focus:ring-[#8157D9]/30"
              >
                <option value="formatif">Asesmen Formatif (Latihan)</option>
                <option value="sumatif">Asesmen Sumatif (Ulangan / Bab)</option>
                <option value="tka">Latihan TKA (Stimulus &amp; Penalaran)</option>
              </select>
            </div>

            <div>
              <label htmlFor="qc-materi" className="block text-xs font-semibold text-[#172B59] mb-1.5">
                Topik / Materi Pokok
              </label>
              <input
                id="qc-materi"
                type="text"
                value={materi}
                onChange={(e) => setMateri(e.target.value)}
                placeholder="Mis: Pecahan Desimal, Teks Eksposisi, dll."
                className="w-full px-3.5 py-2.5 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] focus:outline-none focus:ring-2 focus:ring-[#8157D9]/30 focus:border-[#8157D9]"
              />
            </div>

            <div>
              <label htmlFor="qc-dur" className="block text-xs font-semibold text-[#172B59] mb-1.5">
                Durasi (menit)
              </label>
              <input
                id="qc-dur"
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 15)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] focus:outline-none focus:ring-2 focus:ring-[#8157D9]/30"
              />
            </div>

            <div>
              <label htmlFor="qc-code" className="block text-xs font-semibold text-[#172B59] mb-1.5">
                Kode Quiz
              </label>
              <div className="flex gap-1">
                <input
                  id="qc-code"
                  type="text"
                  maxLength={12}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2.5 text-sm font-mono uppercase bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#172B59] focus:outline-none focus:ring-2 focus:ring-[#8157D9]/30"
                />
                <button
                  type="button"
                  onClick={() => setCode(generateQuizCode(jenjang))}
                  title="Acak kode baru"
                  className="px-2.5 bg-[#E9EFFB] hover:bg-[#BBD4FF]/60 text-[#172B59] rounded-lg cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="qc-desc" className="block text-xs font-semibold text-[#172B59] mb-1.5">
              Deskripsi / Petunjuk Singkat (opsional)
            </label>
            <input
              id="qc-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Bacalah wacana dengan teliti sebelum memilih jawaban."
              className="w-full px-3.5 py-2 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] focus:outline-none focus:ring-2 focus:ring-[#8157D9]/30"
            />
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#172B59] cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="w-4 h-4 rounded accent-[#8157D9]"
            />
            Publikasikan langsung di menu Quiz (agar bisa langsung dibuka siswa &amp; diuji dengan kode)
          </label>

          {/* Daftar Penyusun Butir Soal */}
          <div className="pt-4 border-t border-[#D9E2F2] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#172B59]">
                  Daftar Butir Soal ({questions.length})
                </h3>
                <p className="text-xs text-[#52607A]">
                  Tambahkan stimulus bacaan opsional bila ingin format mirip TKA.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setQuestions((prev) => [...prev, createEmptyQuestion(prev.length)])
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#8157D9] bg-[#8157D9]/10 hover:bg-[#8157D9]/20 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Soal
              </button>
            </div>

            {questions.map((q, qIdx) => (
              <div
                key={q.id}
                className="rounded-xl border border-[#D9E2F2] bg-[#F2F5FC]/60 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D9E2F2]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#172B59] text-white">
                      Soal {qIdx + 1}
                    </span>
                    <select
                      aria-label={`Tipe soal ${qIdx + 1}`}
                      value={q.type}
                      onChange={(e) =>
                        handleTypeChange(qIdx, e.target.value as QuizQuestionType)
                      }
                      className="px-2.5 py-1 text-xs font-semibold bg-[#FFFFFF] border border-[#D9E2F2] rounded-lg text-[#172B59]"
                    >
                      <option value="single_choice">Pilihan Ganda</option>
                      <option value="multi_choice">PG Kompleks (Multi-pilih)</option>
                      <option value="true_false">Benar / Salah</option>
                      <option value="short_answer">Isian Singkat</option>
                    </select>
                    <input
                      type="text"
                      value={q.topicTag}
                      onChange={(e) => updateQuestion(qIdx, { topicTag: e.target.value })}
                      placeholder="Tag kompetensi"
                      className="px-2.5 py-1 text-xs bg-[#FFFFFF] border border-[#D9E2F2] rounded-lg text-[#1C2435] w-36"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={qIdx === 0}
                      onClick={() => moveQuestion(qIdx, -1)}
                      className="p-1.5 text-[#52607A] hover:text-[#172B59] disabled:opacity-35 cursor-pointer"
                      aria-label="Naikkan urutan soal"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={qIdx === questions.length - 1}
                      onClick={() => moveQuestion(qIdx, 1)}
                      className="p-1.5 text-[#52607A] hover:text-[#172B59] disabled:opacity-35 cursor-pointer"
                      aria-label="Turunkan urutan soal"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                        }
                        className="p-1.5 text-[#52607A] hover:text-[#DC2626] cursor-pointer"
                        aria-label="Hapus soal"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Stimulus Wacana Opsional */}
                <details className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-lg p-3">
                  <summary className="text-xs font-semibold text-[#3478F6] cursor-pointer select-none">
                    + Wacana / Stimulus Bacaan Ala TKA (Opsional)
                  </summary>
                  <div className="mt-3 space-y-2.5">
                    <input
                      type="text"
                      value={q.stimulusTitle ?? ''}
                      onChange={(e) =>
                        updateQuestion(qIdx, { stimulusTitle: e.target.value })
                      }
                      placeholder="Judul wacana / tabel (mis: Wacana 1: Ekosistem Laut)"
                      className="w-full px-3 py-2 text-xs bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435]"
                    />
                    <textarea
                      rows={3}
                      value={q.stimulusText ?? ''}
                      onChange={(e) =>
                        updateQuestion(qIdx, { stimulusText: e.target.value })
                      }
                      placeholder="Tempel teks bacaan, kutipan berita, atau data kasus di sini..."
                      className="w-full px-3 py-2 text-xs bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] resize-y"
                    />
                  </div>
                </details>

                {/* Pertanyaan */}
                <div>
                  <label className="block text-xs font-semibold text-[#172B59] mb-1">
                    Teks Pertanyaan
                  </label>
                  <textarea
                    rows={2}
                    value={q.prompt}
                    onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                    placeholder="Tulis pertanyaan dengan jelas..."
                    className="w-full px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#D9E2F2] rounded-lg text-[#1C2435] resize-y"
                  />
                </div>

                {/* Editor Kunci & Opsi */}
                {q.type === 'short_answer' ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#172B59] mb-1">
                      Kunci Jawaban Singkat (pisahkan dengan koma jika ada variasi jawaban benar)
                    </label>
                    <input
                      type="text"
                      value={q.shortAnswerText ?? ''}
                      onChange={(e) =>
                        updateQuestion(qIdx, { shortAnswerText: e.target.value })
                      }
                      placeholder="Contoh: 42 atau 42 cm"
                      className="w-full px-3.5 py-2 text-sm font-mono bg-[#FFFFFF] border border-[#D9E2F2] rounded-lg text-[#172B59]"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#172B59]">
                      Pilihan Jawaban (klik huruf/kotak di kiri untuk menandai kunci jawaban benar):
                    </p>
                    {(q.options ?? ['Benar', 'Salah']).map((opt, optIdx) => {
                      const isCorrect = (q.correctIndices ?? []).includes(optIdx);
                      const labelChar =
                        q.type === 'true_false'
                          ? optIdx === 0
                            ? 'B'
                            : 'S'
                          : String.fromCharCode(65 + optIdx);
                      return (
                        <div key={`${q.id}-opt-${optIdx}`} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleCorrectIndex(qIdx, optIdx)}
                            className={`w-8 h-8 rounded-lg border text-xs font-bold shrink-0 flex items-center justify-center cursor-pointer transition-colors ${
                              isCorrect
                                ? 'bg-[#25B98A] border-[#25B98A] text-white'
                                : 'bg-[#FFFFFF] border-[#D9E2F2] text-[#52607A] hover:border-[#25B98A]'
                            }`}
                            title={isCorrect ? 'Kunci jawaban benar' : 'Jadikan kunci benar'}
                          >
                            {isCorrect ? <Check className="w-4 h-4" /> : labelChar}
                          </button>
                          <input
                            type="text"
                            readOnly={q.type === 'true_false'}
                            value={opt}
                            onChange={(e) => {
                              const nextOpts = [...(q.options ?? ['', '', '', ''])];
                              nextOpts[optIdx] = e.target.value;
                              updateQuestion(qIdx, { options: nextOpts });
                            }}
                            placeholder={`Opsi ${labelChar}`}
                            className="flex-1 px-3 py-2 text-xs bg-[#FFFFFF] border border-[#D9E2F2] rounded-lg text-[#1C2435]"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pembahasan */}
                <div>
                  <label className="block text-xs font-semibold text-[#172B59] mb-1">
                    Pembahasan Singkat (tampil setelah siswa selesai)
                  </label>
                  <input
                    type="text"
                    value={q.explanation}
                    onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                    placeholder="Jelaskan langkah atau alasan jawaban yang benar..."
                    className="w-full px-3.5 py-2 text-xs bg-[#FFFFFF] border border-[#D9E2F2] rounded-lg text-[#1C2435]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#D9E2F2] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                const pack = buildPack();
                if (pack) setPreviewQuiz(pack);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#172B59] bg-[#E9EFFB] hover:bg-[#BBD4FF]/60 rounded-xl cursor-pointer"
            >
              <Eye className="w-4 h-4 text-[#3478F6]" />
              Pratinjau Mode TKA
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {editingId ? 'Perbarui Quiz' : 'Simpan & Aktifkan Quiz'}
            </button>
          </div>
        </form>

        {/* Panel Kanan: Koleksi Quiz Buatan Guru */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#172B59]">
                Quiz Buatan Guru ({teacherQuizzes.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                className="text-xs font-semibold text-[#3478F6] hover:underline cursor-pointer"
              >
                Buka Quiz →
              </button>
            </div>

            {teacherQuizzes.length === 0 ? (
              <div className="py-6 text-center space-y-2 border-t border-[#D9E2F2]">
                <FilePlus2 className="w-7 h-7 text-[#8157D9]/60 mx-auto" />
                <p className="text-xs text-[#52607A] leading-relaxed">
                  Belum ada quiz buatan guru. Susun soal di formulir kiri lalu simpan—kode quiz bisa langsung diujikan di menu <strong>Quiz</strong>.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#D9E2F2] border-t border-[#D9E2F2]">
                {teacherQuizzes.map((pack) => (
                  <div key={pack.id} className="py-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172B59] truncate">
                          {pack.title}
                        </p>
                        <p className="text-[11px] text-[#52607A]">
                          {QUIZ_ASSESSMENT_LABELS[pack.assessmentType ?? 'tka']} ·{' '}
                          {getEducationLevelLabel(pack.jenjang)} ·{' '}
                          {formatClassLabel(pack.jenjang, pack.kelas, pack.programKeahlian)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(pack.code)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F2F5FC] border border-[#D9E2F2] font-mono text-[11px] font-bold text-[#8157D9] hover:border-[#8157D9] shrink-0 cursor-pointer"
                        title="Salin kode quiz"
                      >
                        {copiedCode === pack.code ? (
                          <Check className="w-3 h-3 text-[#25B98A]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {pack.code}
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#52607A]">
                      <span>
                        {pack.questions.length} soal · {pack.durationMinutes} mnt
                      </span>
                      <button
                        type="button"
                        onClick={() => onTogglePublish(pack.id)}
                        className={`font-semibold cursor-pointer ${
                          pack.isPublished ? 'text-[#25B98A]' : 'text-[#52607A]'
                        }`}
                      >
                        {pack.isPublished ? 'Aktif di Quiz' : 'Draf'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPreviewQuiz(pack)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[#172B59] text-white rounded-lg cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Uji
                      </button>
                      <button
                        type="button"
                        onClick={() => loadQuizIntoEditor(pack)}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#E9EFFB] text-[#172B59] rounded-lg cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteQuiz(pack.id)}
                        className="p-1.5 text-[#52607A] hover:text-[#DC2626] ml-auto cursor-pointer"
                        aria-label={`Hapus ${pack.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
