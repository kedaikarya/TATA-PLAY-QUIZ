import {
  AppRoute,
  CreateDraftPreview,
  CreateTemplateItem,
  GameRoomItem,
  InsightParticipantRecord,
  LearningActivity,
  LocalWorkspaceState,
  ModuleDefinition,
  PlayCatalogItem,
  SubscriptionTier,
  UserRole,
} from '../types/tata';
import { isEducationLevelFilter } from './educationLevels';

export const BRAND_NAME = 'TATA PLAY';
export const BRAND_TAGLINE = 'Game • Quiz Fokus & Game • Create Quiz AI';
export const BRAND_SLOGAN = 'Menata Pembelajaran, Menghidupkan Permainan & Asesmen.';

export const TATA_IMAGES = {
  heroClassroom: '/src/assets/images/hero_tata_classroom_1798419327513.jpg',
  tataPlay: '/src/assets/images/module_tata_play_1798419327950.jpg',
  tataCreate: '/src/assets/images/module_tata_create_1798419328809.jpg',
  tataClass: '/src/assets/images/module_tata_class_1798419328857.jpg',
} as const;

export const TATA_MODULES: ModuleDefinition[] = [
  {
    key: 'PLAY',
    route: 'play',
    title: 'Play (Game & Quiz)',
    shortDesc:
      'Katalog permainan edukasi 2D & 3D sekaligus kategori Quiz terpadu: mode serius (Formatif, Sumatif, & TKA) maupun bentuk game seru.',
    releasePhase: 'Aktif',
    statusLabel: 'Game & Quiz Terpadu',
    imageUrl: TATA_IMAGES.tataPlay,
    imageAlt: 'Balok geometri kayu, tablet teka-teki belajar, dan kompas di meja cerah',
    highlights: [
      'Game 2D & 3D (Pulau Pancing, Menara Warna, Lebah Kata, Dino Bricks, dll.)',
      'Kategori Quiz menyatukan Quiz Fokus (Formatif, Sumatif, TKA) & Quiz Mode Game',
      'Mode Solo, Guru Host Multiplayer, dan Murid Input Kode tetap utuh',
    ],
  },
  {
    key: 'QUIZ',
    route: 'quiz',
    title: 'Quiz Fokus (di dalam Play)',
    shortDesc:
      'Asesmen serius dan fokus untuk evaluasi Formatif harian, Sumatif akhir bab, maupun latihan TKA lengkap dengan timer, penanda ragu-ragu, dan pembahasan.',
    releasePhase: 'Aktif',
    statusLabel: 'Formatif · Sumatif · TKA',
    imageUrl: TATA_IMAGES.tataClass,
    imageAlt: 'Siswa fokus mengerjakan asesmen Formatif, Sumatif, dan TKA di ruang belajar modern',
    highlights: [
      'Mendukung asesmen Formatif, Sumatif, serta latihan bernalar model TKA',
      'Tipe soal Pilihan Ganda, PG Kompleks, Benar/Salah, dan Isian Singkat',
      'Masuk dengan Kode Quiz buatan guru atau kerjakan paket resmi siap pakai',
    ],
  },
  {
    key: 'CREATE',
    route: 'create',
    title: 'Create Quiz',
    shortDesc:
      'Studio khusus guru untuk menyusun paket soal dan kuis TKA sendiri lengkap dengan wacana, variasi tipe soal, dan kode berbagi.',
    releasePhase: 'Aktif',
    statusLabel: 'Studio Guru',
    imageUrl: TATA_IMAGES.tataCreate,
    imageAlt: 'Meja studio guru menyusun soal evaluasi dan materi ajar',
    highlights: [
      'Susun soal PG, PG Kompleks, Benar/Salah, dan Isian Singkat beserta pembahasan',
      'Otomatis menghasilkan Kode Quiz yang langsung bisa diujikan di menu Quiz',
      'Siap disinkronkan ke Firebase Firestore per akun guru pada Tahap 2',
    ],
  },
  {
    key: 'DASHBOARD',
    route: 'dasbor',
    title: 'Dashboard & Insight',
    shortDesc:
      'Ringkasan aktivitas belajar terpadu dengan analitik hasil Play dan Quiz TKA menurut jenjang, mapel, materi, dan peserta.',
    releasePhase: 'Aktif',
    statusLabel: 'Analitik terpadu',
    highlights: [
      'Menyatukan ringkasan harian dan Insight analitik dalam satu layar',
      'Pengelompokan skor latihan menurut jenjang, kelas, mapel, materi, & peserta',
      'Catatan evaluasi tegas bahwa skor latihan bukan otomatis nilai resmi rapor',
    ],
  },
];

export const INITIAL_ACTIVITIES: LearningActivity[] = [
  {
    id: 'act-paud-1',
    title: 'Tebak Warna & Bentuk di Sekitar',
    module: 'PLAY',
    jenjang: 'paud_tk',
    kelas: 'Kelompok A (4–5 thn)',
    mataPelajaran: 'Numerasi Dini',
    materi: 'Bentuk Dasar & Warna Primer',
    durasiMenit: 8,
    statusGuru: 'Siap digunakan',
    statusSiswa: 'Belum dimainkan',
    updatedAt: 'Diperbarui hari ini',
    description:
      'Permainan pengenalan lingkaran, persegi, segitiga, dan warna dasar melalui benda harian ramah anak.',
  },
  {
    id: 'act-sd-1',
    title: 'TKA Numerasi & Penalaran Kontekstual SD/MI',
    module: 'QUIZ',
    jenjang: 'sd_mi',
    kelas: 'Kelas 6',
    mataPelajaran: 'Matematika & Numerasi',
    materi: 'Pecahan, Skala, & Pengolahan Data',
    durasiMenit: 15,
    statusGuru: 'Siap diujikan',
    statusSiswa: 'Tersedia di Quiz',
    updatedAt: 'Diperbarui hari ini',
    description:
      'Paket latihan TKA dengan stimulus wacana panen kebun sekolah, denah skala, dan pengolahan data.',
  },
  {
    id: 'act-sd-2',
    title: 'Menara Warna 3D & Pulau Pancing Ceria',
    module: 'PLAY',
    jenjang: 'sd_mi',
    kelas: 'Kelas 5',
    mataPelajaran: 'Tematik & Geometri Spasial',
    materi: 'Bangun Ruang 3D & Kuis Kelas',
    durasiMenit: 15,
    statusGuru: 'Gratis sementara',
    statusSiswa: 'Siap dimainkan',
    updatedAt: 'Hari ini',
    description:
      'Game interaktif 3D dengan dukungan mode Solo, Host Kode Guru, dan Gabung Kode Murid.',
  },
  {
    id: 'act-smp-1',
    title: 'TKA Literasi Membaca & Penalaran Sains SMP/MTs',
    module: 'QUIZ',
    jenjang: 'smp_mts',
    kelas: 'Kelas 9',
    mataPelajaran: 'Literasi & IPA Terpadu',
    materi: 'Inferensi Teks & Ekologi Karbon Biru',
    durasiMenit: 20,
    statusGuru: 'Siap diujikan',
    statusSiswa: 'Tersedia di Quiz',
    updatedAt: 'Hari ini',
    description:
      'Latihan fokus model CBT TKA memadukan teks eksposisi lingkungan dan perhitungan energi listrik.',
  },
  {
    id: 'act-smp-2',
    title: 'Susun Kuis Teks Prosedur (Template Guru)',
    module: 'CREATE',
    jenjang: 'smp_mts',
    kelas: 'Kelas 8',
    mataPelajaran: 'Bahasa Indonesia',
    materi: 'Struktur Teks Prosedur',
    durasiMenit: 18,
    statusGuru: 'Studio Create Quiz',
    statusSiswa: 'Menunggu kode guru',
    updatedAt: 'Kemarin',
    description:
      'Contoh paket soal buatan guru yang dapat langsung dijalankan di menu Quiz menggunakan kode kuis.',
  },
  {
    id: 'act-sma-1',
    title: 'TKA Penalaran Matematika & Literasi Kritis SMA/MA',
    module: 'QUIZ',
    jenjang: 'sma_ma',
    kelas: 'Kelas 12',
    mataPelajaran: 'Penalaran Matematika & Literasi',
    materi: 'Fungsi, Peluang, & Evaluasi Argumen',
    durasiMenit: 25,
    statusGuru: 'Siap diujikan',
    statusSiswa: 'Tersedia di Quiz',
    updatedAt: 'Hari ini',
    description:
      'Evaluasi fokus berstandar TKA dengan soal Pilihan Ganda Kompleks, Isian Singkat, dan pembahasan.',
  },
  {
    id: 'act-smk-1',
    title: 'TKA Numerasi Terapan & Logika Industri SMK',
    module: 'QUIZ',
    jenjang: 'smk',
    kelas: 'Kelas 12',
    programKeahlian: 'Lintas Program Keahlian',
    mataPelajaran: 'Matematika & Kompetensi Terapan',
    materi: 'Efisiensi Biaya & Rasio Teknis',
    durasiMenit: 20,
    statusGuru: 'Siap diujikan',
    statusSiswa: 'Tersedia di Quiz',
    updatedAt: 'Hari ini',
    description:
      'Studi kasus unit produksi SMK, transfer jaringan Mbps, dan persentase quality control.',
  },
];

export const PLAY_CATALOG_ITEMS: PlayCatalogItem[] = [
  {
    id: 'play-paud-1',
    title: 'Tebak Warna & Bentuk',
    jenjang: 'paud_tk',
    kelas: 'Kelompok A (4–5 thn)',
    mataPelajaran: 'Numerasi Dini',
    materi: 'Warna Primer & Bangun Datar',
    tujuanPembelajaran: 'Anak mampu mengenali lingkaran, segitiga, persegi serta tiga warna dasar.',
    kategoriGame: 'Teka-teki Visual',
    jumlahPemain: '1–15 anak',
    durasiMenit: 8,
    modePermainan: 'Mandiri',
  },
  {
    id: 'play-paud-2',
    title: 'Pasangkan Bunyi Hewan',
    jenjang: 'paud_tk',
    kelas: 'Kelompok Bermain (3–4 thn)',
    mataPelajaran: 'Mengenal Alam',
    materi: 'Hewan Sekitar & Ciri Suara',
    tujuanPembelajaran: 'Anak mampu mencocokkan nama hewan jinak dengan gambar dan cirinya.',
    kategoriGame: 'Kartu Cocokkan',
    jumlahPemain: '1–12 anak',
    durasiMenit: 10,
    modePermainan: 'Kelompok',
  },
  {
    id: 'play-sd-1',
    title: 'Balap Hitung Pecahan',
    jenjang: 'sd_mi',
    kelas: 'Kelas 5',
    mataPelajaran: 'Matematika',
    materi: 'Pecahan Senilai & Penjumlahan',
    tujuanPembelajaran: 'Peserta didik dapat menyederhanakan pecahan dan menjumlahkan penyebut sama.',
    kategoriGame: 'Tantangan Cepat',
    jumlahPemain: '1–40 siswa',
    durasiMenit: 12,
    modePermainan: 'Kelas Langsung',
  },
  {
    id: 'play-sd-2',
    title: 'Pasangkan Organ Tubuh',
    jenjang: 'sd_mi',
    kelas: 'Kelas 6',
    mataPelajaran: 'IPAS',
    materi: 'Sistem Pernapasan & Pencernaan',
    tujuanPembelajaran: 'Peserta didik memahami fungsi dasar organ pernapasan dan pencernaan manusia.',
    kategoriGame: 'Kartu Cocokkan',
    jumlahPemain: '1–36 siswa',
    durasiMenit: 12,
    modePermainan: 'Mandiri',
  },
  {
    id: 'play-smp-1',
    title: 'Jejak Kalimat Efektif',
    jenjang: 'smp_mts',
    kelas: 'Kelas 8',
    mataPelajaran: 'Bahasa Indonesia',
    materi: 'Kalimat Efektif & Ejaan',
    tujuanPembelajaran: 'Siswa mampu memperbaiki struktur kalimat tidak baku menjadi padat dan jelas.',
    kategoriGame: 'Susun Urutan',
    jumlahPemain: '1–40 siswa',
    durasiMenit: 15,
    modePermainan: 'Mandiri',
  },
  {
    id: 'play-smp-2',
    title: 'Misi Peta ASEAN',
    jenjang: 'smp_mts',
    kelas: 'Kelas 7',
    mataPelajaran: 'IPS',
    materi: 'Geografis Kawasan Asia Tenggara',
    tujuanPembelajaran: 'Siswa mengidentifikasi ibu kota, letak geografis, dan kerja sama negara ASEAN.',
    kategoriGame: 'Teka-teki Wilayah',
    jumlahPemain: '2–40 siswa',
    durasiMenit: 14,
    modePermainan: 'Kelompok',
  },
  {
    id: 'play-sma-1',
    title: 'Simulasi Stoikiometri',
    jenjang: 'sma_ma',
    kelas: 'Kelas 11',
    mataPelajaran: 'Kimia',
    materi: 'Konsep Mol & Pereaksi Pembatas',
    tujuanPembelajaran: 'Siswa mampu menghitung perbandingan mol serta menentukan pereaksi pembatas.',
    kategoriGame: 'Latihan Terpandu',
    jumlahPemain: '1–36 siswa',
    durasiMenit: 20,
    modePermainan: 'Mandiri',
  },
  {
    id: 'play-sma-2',
    title: 'Reading Comprehension Arena',
    jenjang: 'sma_ma',
    kelas: 'Kelas 12',
    mataPelajaran: 'Bahasa Inggris',
    materi: 'Analytical Exposition Text',
    tujuanPembelajaran: 'Siswa menemukan gagasan utama, argumen pendukung, dan inferensi bacaan.',
    kategoriGame: 'Tantangan Cepat',
    jumlahPemain: '1–40 siswa',
    durasiMenit: 18,
    modePermainan: 'Kelas Langsung',
  },
  {
    id: 'play-smk-1',
    title: 'Arena Subnetting IPv4',
    jenjang: 'smk',
    kelas: 'Kelas 11',
    programKeahlian: 'Teknik Komputer & Jaringan',
    mataPelajaran: 'Konsentrasi Keahlian',
    materi: 'Pengalamatan IP & CIDR',
    tujuanPembelajaran: 'Peserta didik dapat membagi prefix /24 menjadi subnet sesuai kebutuhan host.',
    kategoriGame: 'Latihan Terpandu',
    jumlahPemain: '1–36 siswa',
    durasiMenit: 20,
    modePermainan: 'Kelas Langsung',
  },
  {
    id: 'play-smk-2',
    title: 'Cocokkan Akun Debit & Kredit',
    jenjang: 'smk',
    kelas: 'Kelas 10',
    programKeahlian: 'Akuntansi & Keuangan Lembaga',
    mataPelajaran: 'Dasar Program Keahlian',
    materi: 'Persamaan Dasar Akuntansi',
    tujuanPembelajaran: 'Peserta didik mampu mengklasifikasikan transaksi aset, liabilitas, dan ekuitas.',
    kategoriGame: 'Kartu Cocokkan',
    jumlahPemain: '1–36 siswa',
    durasiMenit: 16,
    modePermainan: 'Kelompok',
  },
];

export const CREATE_TEMPLATES: CreateTemplateItem[] = [
  {
    id: 'tpl-1',
    title: 'Kuis Pilihan Cepat',
    format: 'Pilihan Ganda',
    suitableFor: 'PAUD/TK sampai SMK',
    questionCount: '5–25 soal',
    description: 'Cocok untuk evaluasi harian, pemanasan awal pelajaran, atau kuis penutup.',
  },
  {
    id: 'tpl-2',
    title: 'Pasangkan Konsep',
    format: 'Kartu Pasangan',
    suitableFor: 'Warna, kosakata, sains, istilah vokasi',
    questionCount: '4–16 pasang',
    description: 'Membantu peserta didik mengaitkan istilah dengan definisi, rumus, atau gambar.',
  },
  {
    id: 'tpl-3',
    title: 'Urutkan Langkah',
    format: 'Susun Urutan',
    suitableFor: 'Prosedur, kronologi, SOP praktik SMK',
    questionCount: '4–10 langkah',
    description: 'Melatih penalaran runtut dari tahapan eksperimen hingga standar kerja vokasi.',
  },
  {
    id: 'tpl-4',
    title: 'Benar / Salah Interaktif',
    format: 'Klasifikasi Cepat',
    suitableFor: 'Review kilat sebelum ujian',
    questionCount: '6–20 pernyataan',
    description: 'Menyaring miskonsepsi utama dengan tempo permainan ringan dan ringkas.',
  },
];

export const INITIAL_GAME_ROOMS: GameRoomItem[] = [
  {
    id: 'room-1',
    namaRuang: 'Pemanasan Pagi Kelompok B',
    jenjang: 'paud_tk',
    kelas: 'Kelompok B (5–6 thn)',
    mataPelajaran: 'Numerasi Dini',
    materi: 'Warna Primer & Bangun Datar',
    game: 'Tebak Warna & Bentuk',
    modePermainan: 'Kelompok',
    kodeRuang: 'TGKB01',
    waktuPermainan: 'Senin, 08.30 WIB · 10 mnt',
    jumlahPeserta: 14,
  },
  {
    id: 'room-2',
    namaRuang: 'Sesi Pecahan Kelas 5A',
    jenjang: 'sd_mi',
    kelas: 'Kelas 5',
    mataPelajaran: 'Matematika',
    materi: 'Pecahan Senilai & Penjumlahan',
    game: 'Balap Hitung Pecahan',
    modePermainan: 'Kelas Langsung',
    kodeRuang: 'TGSD5A',
    waktuPermainan: 'Senin, 09.15 WIB · 15 mnt',
    jumlahPeserta: 28,
  },
  {
    id: 'room-3',
    namaRuang: 'Latihan ASEAN Kelas 7B',
    jenjang: 'smp_mts',
    kelas: 'Kelas 7',
    mataPelajaran: 'IPS',
    materi: 'Geografis Kawasan Asia Tenggara',
    game: 'Misi Peta ASEAN',
    modePermainan: 'Kelompok',
    kodeRuang: 'TGSMP7',
    waktuPermainan: 'Selasa, 10.30 WIB · 20 mnt',
    jumlahPeserta: 32,
  },
  {
    id: 'room-4',
    namaRuang: 'Uji Cepat Exposition Text',
    jenjang: 'sma_ma',
    kelas: 'Kelas 12',
    mataPelajaran: 'Bahasa Inggris',
    materi: 'Analytical Exposition Text',
    game: 'Reading Comprehension Arena',
    modePermainan: 'Mandiri',
    kodeRuang: 'TGSMA2',
    waktuPermainan: 'Rabu, 13.00 WIB · 18 mnt',
    jumlahPeserta: 34,
  },
  {
    id: 'room-5',
    namaRuang: 'Praktik Subnet Lab TKJ',
    jenjang: 'smk',
    kelas: 'Kelas 11',
    programKeahlian: 'Teknik Komputer & Jaringan',
    mataPelajaran: 'Konsentrasi Keahlian',
    materi: 'Pengalamatan IP & CIDR',
    game: 'Arena Subnetting IPv4',
    modePermainan: 'Kelas Langsung',
    kodeRuang: 'TGSMK1',
    waktuPermainan: 'Kamis, 08.00 WIB · 25 mnt',
    jumlahPeserta: 30,
  },
];

export const INSIGHT_PARTICIPANT_RECORDS: InsightParticipantRecord[] = [
  {
    id: 'ir-1',
    peserta: 'Alya Putri',
    jenjang: 'paud_tk',
    kelas: 'Kelompok A (4–5 thn)',
    mataPelajaran: 'Numerasi Dini',
    materi: 'Warna Primer & Bangun Datar',
    permainan: 'Tebak Warna & Bentuk',
    skorPermainan: 90,
    ketuntasanPersen: 100,
    statusLatihan: 'Sangat baik',
    tanggal: '2026-12-27',
  },
  {
    id: 'ir-2',
    peserta: 'Bima Saputra',
    jenjang: 'paud_tk',
    kelas: 'Kelompok A (4–5 thn)',
    mataPelajaran: 'Numerasi Dini',
    materi: 'Warna Primer & Bangun Datar',
    permainan: 'Tebak Warna & Bentuk',
    skorPermainan: 75,
    ketuntasanPersen: 85,
    statusLatihan: 'Baik',
    tanggal: '2026-12-27',
  },
  {
    id: 'ir-3',
    peserta: 'Citra Lestari',
    jenjang: 'sd_mi',
    kelas: 'Kelas 5',
    mataPelajaran: 'Matematika',
    materi: 'Pecahan Senilai & Penjumlahan',
    permainan: 'Balap Hitung Pecahan',
    skorPermainan: 86,
    ketuntasanPersen: 92,
    statusLatihan: 'Baik',
    tanggal: '2026-12-26',
  },
  {
    id: 'ir-4',
    peserta: 'Dimas Pratama',
    jenjang: 'sd_mi',
    kelas: 'Kelas 5',
    mataPelajaran: 'Matematika',
    materi: 'Pecahan Senilai & Penjumlahan',
    permainan: 'Balap Hitung Pecahan',
    skorPermainan: 62,
    ketuntasanPersen: 68,
    statusLatihan: 'Perlu penguatan',
    tanggal: '2026-12-26',
  },
  {
    id: 'ir-5',
    peserta: 'Eka Rahmawati',
    jenjang: 'sd_mi',
    kelas: 'Kelas 6',
    mataPelajaran: 'IPAS',
    materi: 'Sistem Pernapasan & Pencernaan',
    permainan: 'Pasangkan Organ Tubuh',
    skorPermainan: 92,
    ketuntasanPersen: 96,
    statusLatihan: 'Sangat baik',
    tanggal: '2026-12-25',
  },
  {
    id: 'ir-6',
    peserta: 'Fajar Nugroho',
    jenjang: 'smp_mts',
    kelas: 'Kelas 8',
    mataPelajaran: 'Bahasa Indonesia',
    materi: 'Kalimat Efektif & Ejaan',
    permainan: 'Jejak Kalimat Efektif',
    skorPermainan: 88,
    ketuntasanPersen: 94,
    statusLatihan: 'Sangat baik',
    tanggal: '2026-12-26',
  },
  {
    id: 'ir-7',
    peserta: 'Gita Maharani',
    jenjang: 'smp_mts',
    kelas: 'Kelas 7',
    mataPelajaran: 'IPS',
    materi: 'Geografis Kawasan Asia Tenggara',
    permainan: 'Misi Peta ASEAN',
    skorPermainan: 70,
    ketuntasanPersen: 74,
    statusLatihan: 'Perlu penguatan',
    tanggal: '2026-12-24',
  },
  {
    id: 'ir-8',
    peserta: 'Hendra Wijaya',
    jenjang: 'sma_ma',
    kelas: 'Kelas 11',
    mataPelajaran: 'Kimia',
    materi: 'Konsep Mol & Pereaksi Pembatas',
    permainan: 'Simulasi Stoikiometri',
    skorPermainan: 68,
    ketuntasanPersen: 72,
    statusLatihan: 'Perlu penguatan',
    tanggal: '2026-12-25',
  },
  {
    id: 'ir-9',
    peserta: 'Intan Kusuma',
    jenjang: 'sma_ma',
    kelas: 'Kelas 12',
    mataPelajaran: 'Bahasa Inggris',
    materi: 'Analytical Exposition Text',
    permainan: 'Reading Comprehension Arena',
    skorPermainan: 89,
    ketuntasanPersen: 95,
    statusLatihan: 'Sangat baik',
    tanggal: '2026-12-27',
  },
  {
    id: 'ir-10',
    peserta: 'Joko Santoso',
    jenjang: 'smk',
    kelas: 'Kelas 11',
    programKeahlian: 'Teknik Komputer & Jaringan',
    mataPelajaran: 'Konsentrasi Keahlian',
    materi: 'Pengalamatan IP & CIDR',
    permainan: 'Arena Subnetting IPv4',
    skorPermainan: 84,
    ketuntasanPersen: 88,
    statusLatihan: 'Baik',
    tanggal: '2026-12-27',
  },
  {
    id: 'ir-11',
    peserta: 'Kaila Amanda',
    jenjang: 'smk',
    kelas: 'Kelas 10',
    programKeahlian: 'Akuntansi & Keuangan Lembaga',
    mataPelajaran: 'Dasar Program Keahlian',
    materi: 'Persamaan Dasar Akuntansi',
    skorPermainan: 79,
    permainan: 'Cocokkan Akun Debit & Kredit',
    ketuntasanPersen: 82,
    statusLatihan: 'Baik',
    tanggal: '2026-12-26',
  },
];

export const SUBSCRIPTION_TIERS: SubscriptionTier[] = [
  {
    id: 'tier-gratis',
    name: 'Gratis (Solo & Murid)',
    audience: 'Terbuka untuk seluruh siswa & uji coba guru',
    priceLabel: 'Rp0',
    cadence: 'Gratis selamanya untuk Mode Solo & Masuk Kode',
    limits: [
      { label: 'Semua game Play (Solo)', value: 'Gratis tanpa batas' },
      { label: 'Murid masuk kode kelas', value: 'Gratis 100%' },
      { label: 'Quiz latihan dasar', value: 'Terbuka penuh' },
    ],
  },
  {
    id: 'tier-pendidik',
    name: 'Paket Guru (Buat Kode)',
    audience: 'Untuk guru yang login Google & membuat kode kelas',
    priceLabel: 'Paket Guru',
    cadence: 'Aktivasi via Login Google (Tahap 2)',
    highlight: true,
    limits: [
      { label: 'Buat kode multiplayer Play', value: 'Tanpa batas kelas' },
      { label: 'Create Quiz & kode kuis', value: 'Tersimpan di cloud' },
      { label: 'Rekap Dashboard Insight', value: 'Pantau nilai & ketuntasan' },
    ],
  },
  {
    id: 'tier-kreator',
    name: 'Kode HTML Kreator (Lynk.id)',
    audience: 'Beli putus file HTML mandiri untuk diedit di AI lain',
    priceLabel: 'Via Lynk.id',
    cadence: 'Per game / paket bundel file .html',
    limits: [
      { label: 'Format produk', value: 'Single-file HTML siap pakai' },
      { label: 'Kustomisasi materi', value: 'Bebas diedit lewat AI lain' },
      { label: 'Pengiriman file', value: 'Otomatis lewat Lynk.id' },
    ],
  },
];

const LYNK_STORE_KEY = 'tata_play_quiz_lynk_url_v1';

export function loadLynkStoreUrl(): string {
  try {
    return window.localStorage.getItem(LYNK_STORE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveLynkStoreUrl(url: string): void {
  try {
    const cleaned = url.trim();
    if (!cleaned) {
      window.localStorage.removeItem(LYNK_STORE_KEY);
    } else {
      window.localStorage.setItem(LYNK_STORE_KEY, cleaned);
    }
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

export function normalizeLynkUrl(raw?: string): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;

  const candidate =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : trimmed.includes(':')
        ? ''
        : `https://${trimmed}`;

  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const ROLE_BENEFITS: Record<
  UserRole,
  {
    headline: string;
    subtitle: string;
    steps: { index: string; title: string; mechanism: string; outcome: string }[];
  }
> = {
  guru: {
    headline: 'Menyiapkan game kelas dan asesmen TKA dalam satu alur kerja',
    subtitle:
      'Guru dapat langsung menjalankan game multiplayer di Play, menyusun soal serius di Create Quiz, dan memantau Insight di Dashboard.',
    steps: [
      {
        index: '01',
        title: 'Mainkan & hos game di Play',
        mechanism:
          'Buka game 2D maupun 3D seperti Pulau Pancing Ceria, Menara Warna 3D, atau Lebah Kata 3D lalu buat kode ruang untuk murid.',
        outcome: 'Aktivitas kelas lebih seru tanpa mengubah cara main tiap game.',
      },
      {
        index: '02',
        title: 'Susun soal sendiri di Create Quiz',
        mechanism:
          'Buat kuis Pilihan Ganda, PG Kompleks, Benar/Salah, atau Isian Singkat dengan wacana TKA dan dapatkan Kode Quiz otomatis.',
        outcome: 'Soal siap diujikan di menu Quiz dan siap tersimpan ke Firestore di Tahap 2.',
      },
      {
        index: '03',
        title: 'Pantau Dashboard & Insight',
        mechanism:
          'Gabungkan hasil latihan Play dan Quiz TKA menurut jenjang, kelas, mapel, materi, aktivitas, dan peserta.',
        outcome: 'Guru melihat topik yang perlu penguatan dengan lebih akurat.',
      },
    ],
  },
  siswa: {
    headline: 'Belajar lewat game seru sekaligus siap menghadapi ujian TKA',
    subtitle:
      'Peserta didik dari PAUD/TK hingga SMK bebas memilih game interaktif di Play atau berlatih fokus di Quiz mode TKA.',
    steps: [
      {
        index: '01',
        title: 'Main Solo atau Gabung Kode Guru di Play',
        mechanism:
          'Pilih game favorit di katalog Play atau masukkan kode multiplayer dari guru langsung di dalam permainan.',
        outcome: 'Belajar konsep sekolah terasa menyenangkan dan kolaboratif.',
      },
      {
        index: '02',
        title: 'Latihan Fokus di Quiz Mode TKA',
        mechanism:
          'Kerjakan soal dengan panel bacaan, timer, penanda ragu-ragu, dan navigasi nomor soal seperti asesmen komputer sesungguhnya.',
        outcome: 'Terbiasa membaca wacana panjang dan menyelesaikan soal analitis.',
      },
      {
        index: '03',
        title: 'Evaluasi Mandiri di Dashboard',
        mechanism:
          'Lihat riwayat skor, akurasi, dan pembahasan setiap selesai bermain maupun mengerjakan kuis TKA.',
        outcome: 'Belajar lebih terarah pada materi yang masih perlu diperkuat.',
      },
    ],
  },
};

export const ROUTE_META: Record<AppRoute, { label: string; breadcrumb: string }> = {
  beranda: { label: 'Beranda', breadcrumb: 'Beranda' },
  dasbor: { label: 'Dashboard', breadcrumb: 'Dashboard · Data Pemain' },
  play: { label: 'Play', breadcrumb: 'Play · Game & Quiz' },
  quiz: { label: 'Quiz', breadcrumb: 'Play · Quiz Fokus & Game' },
  create: { label: 'Create Quiz', breadcrumb: 'Create Quiz · Studio Guru & AI' },
  login: { label: 'Login', breadcrumb: 'Pengelolaan / Login' },
  akun: { label: 'Akun & Paket', breadcrumb: 'Pengelolaan / Akun & Paket' },
};

const STORAGE_KEY = 'tata_gim_foundation_state_v2';

export const DEFAULT_WORKSPACE_STATE: LocalWorkspaceState = {
  activeRoute: 'dasbor',
  activeRole: 'guru',
  reviewedPhases: [1],
  savedNote: '',
  selectedLevelFilter: 'semua',
  savedDrafts: [],
  simulatedRooms: INITIAL_GAME_ROOMS,
};

export function loadWorkspaceState(): LocalWorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WORKSPACE_STATE;
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;

    const migratedRooms: GameRoomItem[] = Array.isArray(parsed.simulatedRooms)
      ? parsed.simulatedRooms.filter((r): r is GameRoomItem => Boolean(r && r.id && r.kodeRuang))
      : INITIAL_GAME_ROOMS;

    const migratedDrafts: CreateDraftPreview[] = Array.isArray(parsed.savedDrafts)
      ? parsed.savedDrafts.filter((d): d is CreateDraftPreview => Boolean(d && d.id && d.title))
      : [];

    return {
      activeRoute:
        isValidRoute(parsed.activeRoute) && parsed.activeRoute !== 'beranda'
          ? parsed.activeRoute
          : 'dasbor',
      activeRole: parsed.activeRole === 'siswa' ? 'siswa' : 'guru',
      reviewedPhases: Array.isArray(parsed.reviewedPhases)
        ? parsed.reviewedPhases.filter((item): item is number => typeof item === 'number')
        : [1],
      savedNote: typeof parsed.savedNote === 'string' ? parsed.savedNote : '',
      selectedLevelFilter: isEducationLevelFilter(parsed.selectedLevelFilter)
        ? parsed.selectedLevelFilter
        : 'semua',
      savedDrafts: migratedDrafts,
      simulatedRooms: migratedRooms.length > 0 ? migratedRooms : INITIAL_GAME_ROOMS,
    };
  } catch {
    return DEFAULT_WORKSPACE_STATE;
  }
}

export function saveWorkspaceState(state: LocalWorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

function isValidRoute(value: unknown): value is AppRoute {
  return (
    value === 'beranda' ||
    value === 'dasbor' ||
    value === 'play' ||
    value === 'quiz' ||
    value === 'create' ||
    value === 'login' ||
    value === 'akun'
  );
}
