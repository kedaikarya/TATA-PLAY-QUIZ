import { useState } from 'react';
import { ArrowRight, BarChart3, Menu, X } from 'lucide-react';
import { EDUCATION_LEVELS } from '../data/educationLevels';
import {
  BRAND_NAME,
  BRAND_SLOGAN,
  BRAND_TAGLINE,
  ROLE_BENEFITS,
  TATA_IMAGES,
  TATA_MODULES,
} from '../data/tataData';
import { AppRoute, UserRole } from '../types/tata';
import { ResilientImage } from './ResilientImage';

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [audienceTab, setAudienceTab] = useState<UserRole>('guru');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentRoleBenefit = ROLE_BENEFITS[audienceTab];
  const playModule = TATA_MODULES[0];
  const quizModule = TATA_MODULES[1];
  const createModule = TATA_MODULES[2];
  const dashboardModule = TATA_MODULES[3];

  const handleAnchorRole = (role: UserRole) => {
    setAudienceTab(role);
    setMobileMenuOpen(false);
    const el = document.getElementById('manfaat-peran');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#F2F5FC] text-[#1C2435] flex flex-col">
      {/* Top Bar Contract: 3 zona bersih satu baris */}
      <header className="sticky top-0 z-40 bg-[#FFFFFF]/95 backdrop-blur border-b border-[#D9E2F2]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#atas"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg sm:text-xl font-bold tracking-tight text-[#172B59] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3478F6] rounded"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {BRAND_NAME}
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#1C2435]/75"
          >
            <a
              href="#jenjang"
              className="hover:text-[#172B59] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Jenjang
            </a>
            <a
              href="#ekosistem"
              className="hover:text-[#172B59] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Fitur Utama
            </a>
            <button
              type="button"
              onClick={() => handleAnchorRole('guru')}
              className="hover:text-[#172B59] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Untuk Guru
            </button>
            <button
              type="button"
              onClick={() => handleAnchorRole('siswa')}
              className="hover:text-[#172B59] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Untuk Siswa
            </button>
            <button
              type="button"
              onClick={() => onNavigate('akun')}
              className="hover:text-[#172B59] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Paket
            </button>
          </nav>

          <div className="hidden md:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dasbor')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3478F6] focus-visible:ring-offset-2"
            >
              Buka Dashboard
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 -mr-2 text-[#172B59] rounded-lg hover:bg-[#E9EFFB] transition-colors"
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#D9E2F2] bg-[#FFFFFF] px-5 py-4 space-y-2.5">
            <a
              href="#jenjang"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-[#1C2435]/80 hover:text-[#172B59]"
            >
              Jenjang
            </a>
            <a
              href="#ekosistem"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-medium text-[#1C2435]/80 hover:text-[#172B59]"
            >
              Fitur Utama
            </a>
            <button
              type="button"
              onClick={() => handleAnchorRole('guru')}
              className="block w-full text-left py-2 text-sm font-medium text-[#1C2435]/80 hover:text-[#172B59]"
            >
              Untuk Guru
            </button>
            <button
              type="button"
              onClick={() => handleAnchorRole('siswa')}
              className="block w-full text-left py-2 text-sm font-medium text-[#1C2435]/80 hover:text-[#172B59]"
            >
              Untuk Siswa
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('akun');
              }}
              className="block w-full text-left py-2 text-sm font-medium text-[#1C2435]/80 hover:text-[#172B59]"
            >
              Akun &amp; Paket
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('dasbor');
              }}
              className="w-full mt-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg transition-colors"
            >
              Buka Dashboard
            </button>
          </div>
        )}
      </header>

      <main id="atas" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-12 sm:pb-16">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-[#8157D9] mb-3 tracking-wide">
                {BRAND_TAGLINE}
              </p>
              <h1
                className="text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-[#172B59] mb-4"
                style={{ textWrap: 'balance' }}
              >
                {BRAND_SLOGAN}
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-[#1C2435]/80 max-w-[54ch] mb-8">
                {BRAND_NAME} memadukan katalog game edukasi 2D &amp; 3D (Play), asesmen fokus Formatif, Sumatif, &amp; TKA (Quiz), studio penyusun soal guru (Create Quiz), dan Dashboard Insight untuk PAUD/TK hingga SMK.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('play')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Jelajahi Play
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('quiz')}
                  className="px-5 py-3 text-sm font-semibold text-[#172B59] bg-[#FFFFFF] border border-[#D9E2F2] hover:border-[#3478F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Coba Quiz Fokus
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-xl overflow-hidden border border-[#BBD4FF] bg-[#FFFFFF]">
                <ResilientImage
                  src={TATA_IMAGES.heroClassroom}
                  alt="Guru dan siswa berdiskusi menggunakan tablet di ruang kelas modern yang cerah"
                  fallbackLabel={`Suasana belajar interaktif di ${BRAND_NAME}`}
                  className="w-full h-64 sm:h-80 lg:h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="mt-10 pt-8 border-t border-[#D9E2F2] grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8">
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#172B59]">5 jenjang</p>
              <p className="text-sm text-[#1C2435]/75 mt-1">PAUD/TK hingga SMK terpusat</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#3478F6]">Play 2D &amp; 3D</p>
              <p className="text-sm text-[#1C2435]/75 mt-1">Solo, Guru Host &amp; Kode Murid</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#25B98A]">Quiz Fokus</p>
              <p className="text-sm text-[#1C2435]/75 mt-1">Formatif, Sumatif, &amp; Latihan TKA</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#8157D9]">Create Quiz</p>
              <p className="text-sm text-[#1C2435]/75 mt-1">Studio soal mandiri bagi guru</p>
            </div>
          </div>
        </section>

        {/* Cakupan 5 Jenjang Pendidikan */}
        <section id="jenjang" className="bg-[#FFFFFF] border-t border-[#D9E2F2] py-14 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#3478F6] mb-2">
                  Satu sumber data terpusat
                </p>
                <h2
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172B59]"
                  style={{ textWrap: 'balance' }}
                >
                  Mendukung seluruh jenjang pendidikan Indonesia
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('play')}
                className="text-sm font-semibold text-[#3478F6] hover:text-[#2563EB] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka Katalog Play
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {EDUCATION_LEVELS.map((level) => (
                <article
                  key={level.id}
                  className="p-5 rounded-xl bg-[#F2F5FC] border border-[#D9E2F2] flex flex-col justify-between"
                >
                  <div>
                    <p className="font-mono text-[11px] text-[#8157D9] font-medium mb-1.5">
                      {level.id}
                    </p>
                    <h3 className="text-lg font-bold text-[#172B59]">{level.label}</h3>
                    <p className="text-xs font-semibold text-[#3478F6] mt-1">
                      {level.classStructureLabel}
                    </p>
                    <p className="text-xs text-[#1C2435]/75 mt-2.5 leading-relaxed">
                      {level.classStructureDescription}
                    </p>
                  </div>
                  <p className="mt-4 pt-3 border-t border-[#D9E2F2] text-xs text-[#1C2435]/70">
                    {level.classes.length} tingkat
                    {level.vocationalPrograms
                      ? ` · ${level.vocationalPrograms.length} keahlian`
                      : ''}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Ekosistem 4 Pilar TATA Play & Quiz */}
        <section id="ekosistem" className="bg-[#FFFFFF] border-y border-[#D9E2F2] py-16 sm:py-20">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
            <div className="max-w-2xl mb-10 sm:mb-12">
              <p className="text-xs font-semibold text-[#3478F6] mb-2">
                Ekosistem {BRAND_NAME}
              </p>
              <h2
                className="text-2xl sm:text-4xl font-bold tracking-tight text-[#172B59] mb-3"
                style={{ textWrap: 'balance' }}
              >
                Empat ruang utama yang saling terhubung
              </h2>
              <p className="text-base text-[#1C2435]/75 leading-relaxed">
                Dari belajar sambil bermain di Play, latihan fokus berstandar TKA di Quiz, pembuatan kuis guru di Create Quiz, hingga pantauan Insight di Dashboard.
              </p>
            </div>

            <div className="grid md:grid-cols-12 gap-6">
              {/* Play */}
              <article className="md:col-span-7 flex flex-col justify-between bg-[#F2F5FC] border border-[#D9E2F2] rounded-xl overflow-hidden">
                <div className="p-6 sm:p-8 pb-5">
                  <p className="text-xs text-[#1C2435]/65 mb-2">
                    01 · {playModule.statusLabel}
                  </p>
                  <h3 className="text-xl sm:text-2xl font-bold text-[#172B59] mb-2">
                    {playModule.title}
                  </h3>
                  <p className="text-sm sm:text-base text-[#1C2435]/80 leading-relaxed max-w-xl mb-5">
                    {playModule.shortDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('play')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3478F6] hover:text-[#2563EB] transition-colors cursor-pointer"
                  >
                    Buka Play
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="px-6 sm:px-8 pb-6">
                  <div className="rounded-lg overflow-hidden border border-[#BBD4FF] aspect-[16/9]">
                    <ResilientImage
                      src={playModule.imageUrl || TATA_IMAGES.tataPlay}
                      alt={playModule.imageAlt || 'Ilustrasi katalog Play'}
                      fallbackLabel="Katalog permainan Play"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </article>

              {/* Create Quiz */}
              <article className="md:col-span-5 flex flex-col justify-between bg-[#F2F5FC] border border-[#D9E2F2] rounded-xl overflow-hidden">
                <div className="p-6 sm:p-8 pb-5">
                  <p className="text-xs text-[#1C2435]/65 mb-2">
                    02 · {createModule.statusLabel}
                  </p>
                  <h3 className="text-xl sm:text-2xl font-bold text-[#172B59] mb-2">
                    {createModule.title}
                  </h3>
                  <p className="text-sm sm:text-base text-[#1C2435]/80 leading-relaxed mb-5">
                    {createModule.shortDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('create')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8157D9] hover:text-[#6D42C7] transition-colors cursor-pointer"
                  >
                    Buka Create Quiz
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="px-6 sm:px-8 pb-6">
                  <div className="rounded-lg overflow-hidden border border-[#D9E2F2] aspect-[4/3]">
                    <ResilientImage
                      src={createModule.imageUrl || TATA_IMAGES.tataCreate}
                      alt={createModule.imageAlt || 'Ilustrasi Create Quiz'}
                      fallbackLabel="Studio Create Quiz Guru"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </article>

              {/* Quiz (Mode TKA) */}
              <article className="md:col-span-7 grid sm:grid-cols-12 bg-[#F2F5FC] border border-[#D9E2F2] rounded-xl overflow-hidden">
                <div className="sm:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-[#1C2435]/65 mb-2">
                      03 · {quizModule.statusLabel}
                    </p>
                    <h3 className="text-xl sm:text-2xl font-bold text-[#172B59] mb-2">
                      {quizModule.title}
                    </h3>
                    <p className="text-sm text-[#1C2435]/80 leading-relaxed mb-5">
                      {quizModule.shortDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('quiz')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3478F6] hover:text-[#2563EB] transition-colors cursor-pointer self-start"
                  >
                    Buka Quiz Fokus
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="sm:col-span-6 min-h-[200px]">
                  <ResilientImage
                    src={quizModule.imageUrl || TATA_IMAGES.tataClass}
                    alt={quizModule.imageAlt || 'Ilustrasi Quiz TKA'}
                    fallbackLabel="Mode Fokus Quiz TKA"
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>

              {/* Dashboard & Insight */}
              <article className="md:col-span-5 flex flex-col justify-between bg-[#F2F5FC] border border-[#D9E2F2] rounded-xl p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-2">
                    <p className="text-xs text-[#1C2435]/65">
                      04 · {dashboardModule.statusLabel}
                    </p>
                    <BarChart3 className="w-5 h-5 text-[#25B98A] shrink-0" strokeWidth={2} />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-[#172B59] mb-2">
                    {dashboardModule.title}
                  </h3>
                  <p className="text-sm text-[#1C2435]/80 leading-relaxed mb-5">
                    {dashboardModule.shortDesc}
                  </p>
                  <div className="space-y-2.5 pt-4 border-t border-[#D9E2F2] text-sm text-[#1C2435]/80">
                    <div className="flex items-center justify-between tabular-nums">
                      <span>Pengelompokan insight</span>
                      <span className="font-mono font-semibold text-[#172B59]">6 dimensi</span>
                    </div>
                    <div className="flex items-center justify-between tabular-nums">
                      <span>Sumber data</span>
                      <span className="font-semibold text-[#8157D9]">Play + Quiz TKA</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('dasbor')}
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#3478F6] hover:text-[#2563EB] transition-colors cursor-pointer self-start"
                >
                  Buka Dashboard &amp; Insight
                  <ArrowRight className="w-4 h-4" />
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* Manfaat Peran: Guru vs Siswa */}
        <section id="manfaat-peran" className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 sm:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#8157D9] mb-2">Dirancang sesuai peran</p>
              <h2
                className="text-2xl sm:text-4xl font-bold tracking-tight text-[#172B59] mb-2"
                style={{ textWrap: 'balance' }}
              >
                {currentRoleBenefit.headline}
              </h2>
              <p className="text-base text-[#1C2435]/75 leading-relaxed">
                {currentRoleBenefit.subtitle}
              </p>
            </div>

            <div
              className="inline-flex items-center p-1 bg-[#E9EFFB] border border-[#D9E2F2] rounded-lg self-start shrink-0"
              role="tablist"
              aria-label="Pilih sudut pandang pengguna"
            >
              <button
                type="button"
                role="tab"
                aria-selected={audienceTab === 'guru'}
                onClick={() => setAudienceTab('guru')}
                className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  audienceTab === 'guru'
                    ? 'bg-[#FFFFFF] text-[#172B59] shadow-sm'
                    : 'text-[#1C2435]/75 hover:text-[#172B59]'
                }`}
              >
                Untuk Guru
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={audienceTab === 'siswa'}
                onClick={() => setAudienceTab('siswa')}
                className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  audienceTab === 'siswa'
                    ? 'bg-[#FFFFFF] text-[#172B59] shadow-sm'
                    : 'text-[#1C2435]/75 hover:text-[#172B59]'
                }`}
              >
                Untuk Siswa
              </button>
            </div>
          </div>

          <div className="border-t border-[#D9E2F2] divide-y divide-[#D9E2F2]">
            {currentRoleBenefit.steps.map((step) => (
              <div
                key={step.index}
                className="py-7 grid md:grid-cols-12 gap-4 md:gap-8 items-start"
              >
                <div className="md:col-span-4 flex items-baseline gap-4">
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#3478F6]">
                    {step.index}
                  </span>
                  <h3 className="text-lg font-semibold text-[#172B59]">{step.title}</h3>
                </div>
                <p className="md:col-span-5 text-sm sm:text-base text-[#1C2435]/80 leading-relaxed">
                  {step.mechanism}
                </p>
                <p className="md:col-span-3 text-sm font-medium text-[#172B59] leading-relaxed">
                  {step.outcome}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8">
            <button
              type="button"
              onClick={() => onNavigate('dasbor')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buka Dashboard &amp; Insight
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Brand Footer */}
      <footer className="bg-[#172B59] text-white py-10">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-sm">
          <div>
            <p
              className="font-bold text-lg tracking-tight text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {BRAND_NAME}
            </p>
            <p className="text-xs text-[#BBD4FF] mt-1">
              {BRAND_TAGLINE} · {BRAND_SLOGAN}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-[#BBD4FF]">
            <button
              type="button"
              onClick={() => onNavigate('dasbor')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('play')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Play
            </button>
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Quiz
            </button>
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Create Quiz
            </button>
            <button
              type="button"
              onClick={() => onNavigate('akun')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Akun &amp; Paket
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
