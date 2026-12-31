import { ArrowLeft, Clock, Code2, ExternalLink, Heart, Layers, Lock, Play, Send, ShieldCheck, Users } from 'lucide-react';
import { getEducationLevelLabel } from '../../data/educationLevels';
import { DEMO_CURRENT_USER_ID } from '../../data/playGames';
import { loadLynkStoreUrl, normalizeLynkUrl } from '../../data/tataData';
import { PlayGameStatus, TataPlayGame } from '../../types/play';
import {
  CATEGORY_META,
  DIFFICULTY_LABEL,
  formatShortDate,
  STATUS_META,
} from '../../utils/playScoring';
import { ResilientImage } from '../ResilientImage';

interface PlayDetailViewProps {
  game: TataPlayGame;
  effectiveStatus: PlayGameStatus;
  isFavorite: boolean;
  globalLynkFallback?: string;
  onBack: () => void;
  onStartPlay: (game: TataPlayGame) => void;
  onToggleFavorite: (gameId: string) => void;
  onUpdateStatus: (gameId: string, nextStatus: PlayGameStatus) => void;
  onToast?: (message: string) => void;
}

export function PlayDetailView({
  game,
  effectiveStatus,
  isFavorite,
  globalLynkFallback,
  onBack,
  onStartPlay,
  onToggleFavorite,
  onUpdateStatus,
  onToast,
}: PlayDetailViewProps) {
  const category = CATEGORY_META[game.gameType];
  const statusInfo = STATUS_META[effectiveStatus];
  const isOwner = game.ownerId === DEMO_CURRENT_USER_ID;
  const isCreatorGame = game.sourceType === 'creator';
  const isPremium = game.accessType === 'premium';
  const lynkTargetUrl =
    normalizeLynkUrl(game.lynkIdUrl) ??
    normalizeLynkUrl(globalLynkFallback) ??
    normalizeLynkUrl(loadLynkStoreUrl());

  const handleMissingLynkUrl = () => {
    onToast?.('Tautan Kode HTML di Lynk.id untuk game ini belum tersedia saat ini.');
  };

  return (
    <div className="space-y-6 tp-fade-in">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali ke Katalog Play
      </button>

      {/* Hero detail */}
      <section className="grid lg:grid-cols-12 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl overflow-hidden items-stretch shadow-sm">
        <div className="relative lg:col-span-5 bg-[#0B132B] min-h-[250px] overflow-hidden">
          <ResilientImage
            src={game.thumbnail}
            alt={`Sampul permainan ${game.title}`}
            fallbackLabel={game.title}
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/75 via-transparent to-transparent"
            aria-hidden="true"
          />
          <span
            className={`absolute bottom-4 left-4 px-3 py-1 rounded-md text-xs font-bold shadow-md ${category.chipClass}`}
          >
            {category.label}
          </span>
        </div>

        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={isCreatorGame ? 'text-[#8157D9] dark:text-[#C4B5FD]' : 'text-[#3478F6] dark:text-[#93C5FD]'}>
                {isCreatorGame ? 'Game Guru' : 'Official Games'}
              </span>
              <span className="text-[#1C2435]/30 dark:text-[#9FB0D4]/40" aria-hidden="true">·</span>
              <span className={isPremium ? 'text-[#8157D9] dark:text-[#C4B5FD]' : 'text-[#059669] dark:text-[#6EE7B7]'}>
                {isPremium ? 'Terkunci (Paket)' : 'Gratis'}
              </span>
              <span className="text-[#1C2435]/30 dark:text-[#9FB0D4]/40" aria-hidden="true">·</span>
              <span className={statusInfo.textClass}>{statusInfo.label}</span>
            </p>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172B59] dark:text-white">
              {game.title}
            </h1>
            <p className="text-sm sm:text-base text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
              {game.description}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-semibold text-[#172B59] dark:text-[#E5ECFA]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#3478F6] dark:text-[#93C5FD]" />
                {game.duration} menit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#8157D9] dark:text-[#C4B5FD]" />
                {game.playerCountLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#25B98A]" />
                {DIFFICULTY_LABEL[game.difficulty]}
              </span>
            </div>

            <p className="text-xs text-[#52607A] dark:text-[#9FB0D4]">
              Pembuat: {game.creatorName} · Versi {game.version} · Diperbarui{' '}
              {formatShortDate(game.updatedAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartPlay(game)}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl transition-all shadow-md shadow-[#3478F6]/25 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Mulai Bermain
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(game.id)}
              className={`inline-flex items-center gap-2 min-h-[46px] px-4 py-3 text-sm font-semibold rounded-xl border transition-colors cursor-pointer ${
                isFavorite
                  ? 'bg-[#8157D9]/15 border-[#8157D9] text-[#8157D9] dark:text-[#C4B5FD]'
                  : 'bg-[#FFFFFF] dark:bg-[#1C2A52] border-[#D9E2F2] dark:border-[#263663] text-[#172B59] dark:text-white hover:border-[#8157D9]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              {isFavorite ? 'Tersimpan di Favorit' : 'Simpan ke Favorit'}
            </button>

            {lynkTargetUrl ? (
              <a
                href={lynkTargetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 min-h-[46px] px-4 py-3 text-sm font-semibold rounded-xl border border-[#D9E2F2] dark:border-[#263663] bg-[#F2F5FC] dark:bg-[#1C2A52] text-[#172B59] dark:text-white hover:border-[#8157D9] hover:text-[#8157D9] dark:hover:text-[#C4B5FD] transition-colors"
              >
                <Code2 className="w-4 h-4 text-[#8157D9] dark:text-[#C4B5FD]" />
                <span>Kode HTML · Lynk.id</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleMissingLynkUrl}
                className="inline-flex items-center gap-2 min-h-[46px] px-4 py-3 text-sm font-semibold rounded-xl border border-[#D9E2F2] dark:border-[#263663] bg-[#F2F5FC] dark:bg-[#1C2A52] text-[#172B59] dark:text-white hover:border-[#8157D9] hover:text-[#8157D9] dark:hover:text-[#C4B5FD] transition-colors cursor-pointer"
              >
                <Code2 className="w-4 h-4 text-[#8157D9] dark:text-[#C4B5FD]" />
                <span>Kode HTML · Lynk.id</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Metadata + Tujuan + Petunjuk */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#172B59] dark:text-white">Tujuan pembelajaran</h2>
            <ul className="space-y-2.5 text-sm text-[#52607A] dark:text-[#CBD5F0]">
              {game.learningObjectives.map((obj) => (
                <li key={obj} className="flex items-start gap-2.5">
                  <span className="text-[#25B98A] font-bold mt-0.5" aria-hidden="true">
                    –
                  </span>
                  <span className="leading-relaxed">{obj}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#172B59] dark:text-white">Petunjuk bermain</h2>
            <ol className="space-y-2.5 text-sm text-[#52607A] dark:text-[#CBD5F0]">
              {game.instructions.map((step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="font-mono tabular-nums text-xs font-bold text-[#3478F6] dark:text-[#93C5FD] bg-[#E9EFFB] dark:bg-[#1C2A52] rounded-md px-2.5 py-0.5 mt-0.5 shrink-0">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="lg:col-span-5 space-y-6">
          <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#172B59] dark:text-white">Informasi permainan</h2>
            <dl className="space-y-3 text-sm divide-y divide-[#D9E2F2] dark:divide-[#263663]">
              <div className="pt-0 flex justify-between gap-4">
                <dt className="text-[#52607A] dark:text-[#9FB0D4]">Jenjang</dt>
                <dd className="font-semibold text-[#172B59] dark:text-white text-right">
                  {game.educationLevels.map(getEducationLevelLabel).join(', ')}
                </dd>
              </div>
              <div className="pt-3 flex justify-between gap-4">
                <dt className="text-[#52607A] dark:text-[#9FB0D4]">Kelas / Kelompok</dt>
                <dd className="font-semibold text-[#172B59] dark:text-white text-right">
                  {game.grades.join(', ')}
                </dd>
              </div>
              <div className="pt-3 flex justify-between gap-4">
                <dt className="text-[#52607A] dark:text-[#9FB0D4]">Mata pelajaran</dt>
                <dd className="font-semibold text-[#172B59] dark:text-white text-right">{game.subject}</dd>
              </div>
              <div className="pt-3 flex justify-between gap-4">
                <dt className="text-[#52607A] dark:text-[#9FB0D4]">Topik</dt>
                <dd className="font-semibold text-[#172B59] dark:text-white text-right">{game.topic}</dd>
              </div>
              <div className="pt-3 flex justify-between gap-4">
                <dt className="text-[#52607A] dark:text-[#9FB0D4]">Tingkat kesulitan</dt>
                <dd className="font-semibold text-[#172B59] dark:text-white">
                  {DIFFICULTY_LABEL[game.difficulty]}
                </dd>
              </div>
              <div className="pt-3 flex justify-between gap-4">
                <dt className="text-[#52607A] dark:text-[#9FB0D4]">Durasi</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#172B59] dark:text-white">
                  {game.duration} menit
                </dd>
              </div>
              <div className="pt-3 flex justify-between gap-4">
                <dt className="text-[#52607A] dark:text-[#9FB0D4]">Jumlah pemain & mode</dt>
                <dd className="font-semibold text-[#172B59] dark:text-white text-right">
                  {game.playerCountLabel} · {game.playerMode}
                </dd>
              </div>
            </dl>
          </section>

          {/* Kartu Kode HTML Kreator (Lynk.id) */}
          <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#8157D9] dark:text-[#C4B5FD] inline-flex items-center gap-1.5">
                  <Code2 className="w-4 h-4" />
                  Kode HTML Kreator (Lynk.id)
                </p>
                <h3 className="text-sm font-bold text-[#172B59] dark:text-white">
                  Bawa &amp; Edit Kode Game di AI Lain
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#8157D9]/10 text-[#8157D9] dark:text-[#C4B5FD] shrink-0">
                File .html
              </span>
            </div>

            <p className="text-xs text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
              Mode Solo dan gabung kode murid di web tetap gratis. Jika Anda ingin file HTML mandiri untuk diedit ulang dengan AI lain atau dipakai offline, tersedia di etalase Lynk.id.
            </p>

            {lynkTargetUrl ? (
              <a
                href={lynkTargetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-xs font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl transition-colors shadow-sm shadow-[#8157D9]/20"
              >
                <Code2 className="w-4 h-4" />
                <span>Dapatkan Kode HTML di Lynk.id</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleMissingLynkUrl}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-xs font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl transition-colors shadow-sm shadow-[#8157D9]/20 cursor-pointer"
              >
                <Code2 className="w-4 h-4" />
                <span>Dapatkan Kode HTML di Lynk.id</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </section>

          {/* Simulasi akses Premium */}
          {isPremium && (
            <section className="bg-[#E9EFFB] dark:bg-[#1C2A52] border border-[#BBD4FF] dark:border-[#3478F6]/40 rounded-2xl p-5 space-y-2">
              <p className="text-xs font-bold text-[#8157D9] dark:text-[#C4B5FD] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Label Premium (Simulasi Tahap 2)
              </p>
              <p className="text-xs text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                Sistem pembayaran dan pembatasan paket berlangganan belum diaktifkan pada tahap ini, sehingga Anda tetap dapat mencoba memainkan permainan ini secara langsung.
              </p>
            </section>
          )}

          {/* Panel aturan Creator Games (Simulasi Status) */}
          {isCreatorGame && (
            <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-5 space-y-3">
              <p className="text-xs font-bold text-[#172B59] dark:text-white inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#8157D9] dark:text-[#C4B5FD]" />
                Status Publikasi Game Guru (Simulasi)
              </p>
              <p className="text-xs text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                Permainan buatan guru berstatus <strong>Private</strong> secara default dan hanya dapat dimainkan pemiliknya. Status saat ini:{' '}
                <strong className={statusInfo.textClass}>{statusInfo.label}</strong>.
              </p>

              {isOwner && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {effectiveStatus === 'private' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(game.id, 'pending_review')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Ajukan Publikasi
                    </button>
                  )}
                  {effectiveStatus === 'pending_review' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(game.id, 'private')}
                      className="px-3.5 py-2 text-xs font-semibold text-[#172B59] dark:text-white bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/50 dark:hover:bg-[#263663] rounded-xl cursor-pointer"
                    >
                      Batalkan Pengajuan (Kembali ke Private)
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
