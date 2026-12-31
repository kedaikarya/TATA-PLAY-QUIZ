import { Monitor, Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../../utils/theme';

interface ThemeSwitcherProps {
  mode: ThemeMode;
  onChange: (mode: ThemeMode) => void;
}

const OPTIONS: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export function ThemeSwitcher({ mode, onChange }: ThemeSwitcherProps) {
  return (
    <div
      className="inline-flex items-center p-1 rounded-xl bg-[#E9EFFB] dark:bg-[#1C2A52] border border-[#D9E2F2] dark:border-[#263663]"
      role="group"
      aria-label="Pengaturan tema tampilan"
    >
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = mode === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={active}
            title={`Tema ${option.label}`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-[#FFFFFF] dark:bg-[#3478F6] text-[#172B59] dark:text-white shadow-sm'
                : 'text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" strokeWidth={2} />
            <span className="hidden sm:inline">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
