import { PlayGameStatus, PlayHistoryEntry, TataPlayLocalState } from '../types/play';

const PLAY_STORAGE_KEY = 'tata_gim_play_state_v1';
const MAX_HISTORY_ITEMS = 40;

export const DEFAULT_PLAY_STATE: TataPlayLocalState = {
  favorites: ['official-quiz-master', 'official-adventure-misi'],
  history: [],
  statusOverrides: {},
  muted: false,
};

export function loadPlayState(): TataPlayLocalState {
  try {
    const raw = window.localStorage.getItem(PLAY_STORAGE_KEY);
    if (!raw) return DEFAULT_PLAY_STATE;
    const parsed = JSON.parse(raw) as Partial<TataPlayLocalState>;
    return {
      favorites: Array.isArray(parsed.favorites)
        ? parsed.favorites.filter((id): id is string => typeof id === 'string')
        : [],
      history: Array.isArray(parsed.history)
        ? parsed.history.filter(
            (item): item is PlayHistoryEntry =>
              Boolean(item && typeof item.id === 'string' && typeof item.gameId === 'string')
          )
        : [],
      statusOverrides:
        parsed.statusOverrides && typeof parsed.statusOverrides === 'object'
          ? (parsed.statusOverrides as Record<string, PlayGameStatus>)
          : {},
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
    };
  } catch {
    return DEFAULT_PLAY_STATE;
  }
}

export function savePlayState(state: TataPlayLocalState): void {
  try {
    const trimmed: TataPlayLocalState = {
      ...state,
      history: state.history.slice(0, MAX_HISTORY_ITEMS),
    };
    window.localStorage.setItem(PLAY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

export function getEffectiveGameStatus(
  gameId: string,
  defaultStatus: PlayGameStatus,
  overrides: Record<string, PlayGameStatus>
): PlayGameStatus {
  return overrides[gameId] ?? defaultStatus;
}
