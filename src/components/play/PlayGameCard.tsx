import { Clock, Heart, Lock, Play, Users } from 'lucide-react';
import { getEducationLevelLabel } from '../../data/educationLevels';
import { PlayGameStatus, TataPlayGame } from '../../types/play';
import { CATEGORY_META, STATUS_META } from '../../utils/playScoring';
import { ResilientImage } from '../ResilientImage';

interface PlayGameCardProps {
  game: TataPlayGame;
  effectiveStatus: PlayGameStatus;
  isFavorite: boolean;
  onViewDetail: (game: TataPlayGame) => void;
  onPlay: (game: TataPlayGame) => void;
  onToggleFavorite: (gameId: string) => void;
}

export function PlayGameCard({
  game,
  effectiveStatus,
  isFavorite,
  onViewDetail,
  onPlay,
  onToggleFavorite,
}: PlayGameCardProps) {
  const category = CATEGORY_META[game.gameType];
  const levelLabels = game.educationLevels.map(getEducationLevelLabel);
  const compactLevels =
    levelLabels.length <= 2
      ? levelLabels.join(', ')
      : `${levelLabels[0]} – ${levelLabels[levelLabels.length - 1]}`;
  const isOfficial = game.sourceType === 'official';
  const isPremium = game.accessType === 'premium';
  const statusInfo = STATUS_META[effectiveStatus];

  return (
    <article
      className={`group flex flex-col bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#172B59]/10 dark:hover:shadow-black/40 ${category.tileGlowClass}`}
    >
      {/* Thumbnail dengan gradient overlay lembut & tombol favorit */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#E9EFFB] dark:bg-[#0B132B]">
        <button
          type="button"
          onClick={() => onViewDetail(game)}
          className="block w-full h-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3478F6]"
          aria-label={`Lihat detail ${game.title}`}
        >
          <ResilientImage
            src={game.thumbnail}
            alt={`Sampul permainan ${game.title}`}
            fallbackLabel={game.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/80 via-[#0B132B]/15 to-transparent pointer-events-none"
            aria-hidden="true"
          />
        </button>

        {/* Kategori game dengan warna khas (termasuk kategori tambahan bila ada) */}
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5 pointer-events-none">
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide shadow-sm ${category.chipClass}`}
          >
            {category.label}
          </span>
          {game.extraCategories
            ?.filter((extra) => extra !== game.gameType)
            .map((extra) => {
              const extraMeta = CATEGORY_META[extra];
              return (
                <span
                  key={extra}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide shadow-sm ${extraMeta.chipClass}`}
                >
                  {extraMeta.label}
                </span>
              );
            })}
        </div>

        {/* Tombol Favorit di sudut atas */}
        <button
          type="button"
          onClick={() => onToggleFavorite(game.id)}
          aria-label={
            isFavorite ? `Hapus ${game.title} dari favorit` : `Tambahkan ${game.title} ke favorit`
          }
          aria-pressed={isFavorite}
          className={`absolute top-3 right-3 w-9 h-9 rounded-xl flex items-center justify-center backdrop-blur-md border transition-all cursor-pointer ${
            isFavorite
              ? 'bg-[#8157D9] border-[#A78BFA]/70 text-white shadow-md'
              : 'bg-[#0B132B]/55 border-white/20 text-white/90 hover:bg-[#8157D9] hover:border-[#A78BFA]/60 hover:text-white'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Konten Kartu */}
      <div className="flex-1 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          {/* Baris Sumber & Akses */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#172B59] dark:text-[#E5ECFA]">
              <span className={isOfficial ? 'text-[#3478F6] dark:text-[#93C5FD]' : 'text-[#8157D9] dark:text-[#C4B5FD]'}>
                {isOfficial ? 'Official' : 'Game Guru'}
              </span>
              {!isOfficial && (
                <>
                  <span className="text-[#1C2435]/30 dark:text-[#9FB0D4]/40 mx-1.5" aria-hidden="true">·</span>
                  <span className={statusInfo.textClass}>{statusInfo.label}</span>
                </>
              )}
            </span>

            <span
              className={`font-semibold inline-flex items-center gap-1 ${
                isPremium ? 'text-[#8157D9] dark:text-[#C4B5FD]' : 'text-[#059669] dark:text-[#6EE7B7]'
              }`}
            >
              {isPremium && <Lock className="w-3 h-3" />}
              {isPremium ? 'Terkunci' : 'Gratis'}
            </span>
          </div>

          {/* Judul & Deskripsi */}
          <div>
            <h3 className="text-base font-bold text-[#172B59] dark:text-white leading-snug line-clamp-1">
              <button
                type="button"
                onClick={() => onViewDetail(game)}
                className="text-left hover:text-[#3478F6] dark:hover:text-[#93C5FD] transition-colors cursor-pointer"
              >
                {game.title}
              </button>
            </h3>
            <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] mt-1 leading-relaxed line-clamp-2">
              {game.description}
            </p>
          </div>

          {/* Metadata ringkas */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2.5 border-t border-[#D9E2F2] dark:border-[#263663] text-[11px] font-medium text-[#52607A] dark:text-[#9FB0D4]">
            <span className="text-[#172B59] dark:text-[#E5ECFA] font-semibold">{compactLevels}</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="w-3 h-3 text-[#3478F6] dark:text-[#93C5FD]" />
              {game.duration} mnt
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3 text-[#8157D9] dark:text-[#C4B5FD]" />
              {game.playerCountLabel}
            </span>
          </div>
        </div>

        {/* Tombol Aksi */}
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onPlay(game)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl transition-all shadow-sm hover:shadow-md hover:shadow-[#3478F6]/25 whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Mainkan
          </button>
          <button
            type="button"
            onClick={() => onViewDetail(game)}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#172B59] dark:text-[#E5ECFA] bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/60 dark:hover:bg-[#263663] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Detail
          </button>
        </div>
      </div>
    </article>
  );
}
