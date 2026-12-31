import {
  EDUCATION_LEVELS,
  EDUCATION_LEVEL_FILTER_OPTIONS,
  getClassesForLevel,
  getVocationalProgramsForLevel,
} from '../data/educationLevels';
import { EducationLevelFilter, EducationLevelId } from '../types/tata';

interface LevelFilterBarProps {
  value: EducationLevelFilter;
  onChange: (value: EducationLevelFilter) => void;
  ariaLabel?: string;
}

/**
 * Bilah filter tersegmen reusable untuk seluruh 5 jenjang pendidikan + opsi Semua.
 */
export function LevelFilterBar({
  value,
  onChange,
  ariaLabel = 'Filter jenjang pendidikan',
}: LevelFilterBarProps) {
  return (
    <div
      className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E9EFFB] dark:bg-[#1C2A52] border border-[#D9E2F2] dark:border-[#263663] rounded-lg"
      role="group"
      aria-label={ariaLabel}
    >
      {EDUCATION_LEVEL_FILTER_OPTIONS.map((option) => {
        const isActive = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3478F6] ${
              isActive
                ? 'bg-[#FFFFFF] dark:bg-[#3478F6] text-[#172B59] dark:text-white shadow-sm'
                : 'text-[#1C2435]/75 dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface EducationClassSelectorProps {
  jenjang: EducationLevelId;
  kelas: string;
  programKeahlian: string;
  onChange: (next: {
    jenjang: EducationLevelId;
    kelas: string;
    programKeahlian: string;
  }) => void;
  idPrefix: string;
}

export function EducationClassSelector({
  jenjang,
  kelas,
  programKeahlian,
  onChange,
  idPrefix,
}: EducationClassSelectorProps) {
  const classes = getClassesForLevel(jenjang);
  const vocationalPrograms = getVocationalProgramsForLevel(jenjang);

  const handleJenjangChange = (nextJenjang: EducationLevelId) => {
    const nextClasses = getClassesForLevel(nextJenjang);
    const nextPrograms = getVocationalProgramsForLevel(nextJenjang);
    onChange({
      jenjang: nextJenjang,
      kelas: nextClasses[0] ?? '',
      programKeahlian: nextPrograms[0] ?? '',
    });
  };

  const selectClassName =
    'w-full px-3.5 py-2.5 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-lg text-[#1C2435] dark:text-[#E5ECFA] focus:outline-none focus:ring-2 focus:ring-[#3478F6]/30 focus:border-[#3478F6]';

  return (
    <div className={`grid gap-4 ${jenjang === 'smk' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
      <div>
        <label
          htmlFor={`${idPrefix}-jenjang`}
          className="block text-xs font-semibold text-[#172B59] dark:text-[#E5ECFA] mb-1.5"
        >
          Jenjang Pendidikan
        </label>
        <select
          id={`${idPrefix}-jenjang`}
          value={jenjang}
          onChange={(e) => handleJenjangChange(e.target.value as EducationLevelId)}
          className={selectClassName}
        >
          {EDUCATION_LEVELS.map((lvl) => (
            <option key={lvl.id} value={lvl.id}>
              {lvl.label} ({lvl.classStructureLabel})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-kelas`}
          className="block text-xs font-semibold text-[#172B59] dark:text-[#E5ECFA] mb-1.5"
        >
          {jenjang === 'paud_tk' ? 'Kelompok Usia / Belajar' : 'Kelas'}
        </label>
        <select
          id={`${idPrefix}-kelas`}
          value={kelas}
          onChange={(e) => onChange({ jenjang, kelas: e.target.value, programKeahlian })}
          className={selectClassName}
        >
          {classes.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      {jenjang === 'smk' && (
        <div>
          <label
            htmlFor={`${idPrefix}-prodi`}
            className="block text-xs font-semibold text-[#172B59] dark:text-[#E5ECFA] mb-1.5"
          >
            Program Keahlian (SMK)
          </label>
          <select
            id={`${idPrefix}-prodi`}
            value={programKeahlian}
            onChange={(e) => onChange({ jenjang, kelas, programKeahlian: e.target.value })}
            className={selectClassName}
          >
            {vocationalPrograms.map((program) => (
              <option key={program} value={program}>
                {program}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
