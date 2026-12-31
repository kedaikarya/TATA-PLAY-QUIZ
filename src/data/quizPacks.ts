import { TkaQuizPack } from '../types/quiz';

export const OFFICIAL_TKA_QUIZZES: TkaQuizPack[] = [
  {
    id: 'tka-sd-numerasi-01',
    code: 'TKASD01',
    title: 'TKA Numerasi & Penalaran Kontekstual SD/MI',
    description:
      'Latihan Asesmen Kemampuan Akademik SD/MI berbasis wacana sehari-hari, tabel data, pecahan senilai, dan penalaran logis.',
    assessmentType: 'tka',
    sourceType: 'official_tka',
    creatorName: 'Tim Akademik TATA',
    jenjang: 'sd_mi',
    kelas: 'Kelas 6',
    mataPelajaran: 'Matematika & Numerasi',
    materi: 'Pecahan, Skala, & Pengolahan Data',
    durationMinutes: 15,
    isPublished: true,
    createdAt: '2026-12-28T08:00:00Z',
    updatedAt: '2026-12-28T08:00:00Z',
    questions: [
      {
        id: 'tka-sd-q1',
        type: 'single_choice',
        topicTag: 'Pecahan & Persentase',
        stimulusTitle: 'Wacana 1: Panen Kebun Sekolah',
        stimulusText:
          'Siswa Kelas 6 SD Harapan memanen 60 kg tomat dari kebun hidroponik sekolah.\n\n• 1/4 bagian tomat disumbangkan ke dapur umum desa.\n• 25% bagian dibagikan kepada warga sekitar sekolah.\n• Sisanya dijual ke koperasi sekolah seharga Rp12.000 per kg.',
        prompt: 'Berapa kilogram tomat yang dijual ke koperasi sekolah?',
        options: ['15 kg', '20 kg', '30 kg', '45 kg'],
        correctIndices: [2],
        explanation:
          '1/4 dari 60 kg = 15 kg. 25% dari 60 kg = 15 kg. Sisa yang dijual = 60 - (15 + 15) = 30 kg.',
        weight: 20,
      },
      {
        id: 'tka-sd-q2',
        type: 'multi_choice',
        topicTag: 'Penalaran Data',
        stimulusTitle: 'Wacana 1: Panen Kebun Sekolah',
        stimulusText:
          'Siswa Kelas 6 SD Harapan memanen 60 kg tomat dari kebun hidroponik sekolah.\n\n• 1/4 bagian tomat disumbangkan ke dapur umum desa.\n• 25% bagian dibagikan kepada warga sekitar sekolah.\n• Sisanya dijual ke koperasi sekolah seharga Rp12.000 per kg.',
        prompt:
          'Pilih DUA pernyataan yang BENAR berdasarkan data panen kebun sekolah di atas:',
        options: [
          'Berat tomat yang disumbangkan ke dapur umum sama dengan yang dibagikan ke warga.',
          'Total hasil penjualan tomat ke koperasi sekolah adalah Rp360.000.',
          'Tomat yang dijual ke koperasi lebih sedikit dibanding tomat yang disumbangkan.',
          'Jumlah tomat yang dibagikan ke warga mencapai 20 kg.',
        ],
        correctIndices: [0, 1],
        explanation:
          '1/4 = 25% = 15 kg (sama banyak), dan 30 kg × Rp12.000 = Rp360.000.',
        weight: 25,
      },
      {
        id: 'tka-sd-q3',
        type: 'true_false',
        topicTag: 'Perbandingan & Skala',
        stimulusTitle: 'Denah Perpustakaan Mini',
        stimulusText:
          'Sebuah denah ruang baca digambar menggunakan skala 1 : 200. Pada denah tersebut, panjang ruang baca tercatat 4 cm dan lebarnya 3 cm.',
        prompt: 'Pernyataan: Luas sebenarnya ruang baca tersebut adalah 48 meter persegi.',
        options: ['Benar', 'Salah'],
        correctIndices: [0],
        explanation:
          'Panjang sebenarnya = 4 × 200 cm = 800 cm = 8 m. Lebar sebenarnya = 3 × 200 cm = 600 cm = 6 m. Luas = 8 × 6 = 48 m² (Benar).',
        weight: 20,
      },
      {
        id: 'tka-sd-q4',
        type: 'short_answer',
        topicTag: 'Rata-rata Data',
        stimulusTitle: 'Catatan Peminjaman Buku',
        stimulusText:
          'Selama 5 hari sekolah (Senin hingga Jumat), jumlah buku yang dipinjam siswa berturut-turut adalah: 18, 22, 15, 25, dan 20 buku.',
        prompt: 'Berapakah rata-rata buku yang dipinjam per hari? (Tulis angkanya saja)',
        shortAnswerText: '20',
        explanation:
          'Total = 18 + 22 + 15 + 25 + 20 = 100 buku. Rata-rata = 100 : 5 = 20 buku/hari.',
        weight: 20,
      },
      {
        id: 'tka-sd-q5',
        type: 'single_choice',
        topicTag: 'Geometri & Volume',
        prompt:
          'Sebuah akuarium berbentuk balok memiliki panjang 50 cm, lebar 30 cm, dan tinggi 40 cm. Jika diisi air setengah bagian, berapa liter volume air di dalamnya?',
        options: ['20 liter', '30 liter', '45 liter', '60 liter'],
        correctIndices: [1],
        explanation:
          'Volume penuh = 50 × 30 × 40 = 60.000 cm³ = 60 liter. Setengah bagian = 30 liter.',
        weight: 15,
      },
    ],
  },
  {
    id: 'tka-smp-literasi-01',
    code: 'TKASMP01',
    title: 'TKA Literasi Membaca & Penalaran Sains SMP/MTs',
    description:
      'Simulasi soal TKA tingkat SMP/MTs memadukan teks eksposisi lingkungan, inferensi ide pokok, dan analisis data ilmiah.',
    assessmentType: 'tka',
    sourceType: 'official_tka',
    creatorName: 'Tim Akademik TATA',
    jenjang: 'smp_mts',
    kelas: 'Kelas 9',
    mataPelajaran: 'Literasi & IPA Terpadu',
    materi: 'Inferensi Teks & Ekologi Karbon Biru',
    durationMinutes: 20,
    isPublished: true,
    createdAt: '2026-12-28T09:00:00Z',
    updatedAt: '2026-12-28T09:00:00Z',
    questions: [
      {
        id: 'tka-smp-q1',
        type: 'single_choice',
        topicTag: 'Ide Pokok & Inferensi',
        stimulusTitle: 'Teks Bacaan: Sabuk Karbon Biru Pesisir Nusantara',
        stimulusText:
          'Indonesia memiliki sekitar 23% dari total luas hutan mangrove dunia. Selain menahan abrasi pantai, ekosistem mangrove dan padang lamun dikenal sebagai penyimpan "karbon biru" (blue carbon) yang sangat efisien.\n\nPenelitian menunjukkan satu hektare hutan mangrove yang terjaga mampu menyerap dan menyimpan karbon hingga 4 kali lebih banyak dibanding hutan tropis daratan pada luasan yang sama, karena sebagian besar karbon terkunci rapat di dalam sedimen lumpur yang miskin oksigen.',
        prompt:
          'Mengapa hutan mangrove mampu menyimpan karbon lebih lama dibanding hutan daratan?',
        options: [
          'Daun mangrove berukuran lebih lebar dibanding pohon hutan tropis.',
          'Sebagian besar karbon tersimpan di dalam sedimen lumpur yang miskin oksigen sehingga lambat terurai.',
          'Air laut melarutkan seluruh gas karbon dioksida sebelum mencapai akar pohon.',
          'Pohon mangrove tidak memerlukan cahaya matahari untuk berfotosintesis.',
        ],
        correctIndices: [1],
        explanation:
          'Sesuai paragraf kedua, sedimen lumpur pesisir yang miskin oksigen memperlambat penguraian bahan organik sehingga karbon tersimpan lebih stabil.',
        weight: 25,
      },
      {
        id: 'tka-smp-q2',
        type: 'multi_choice',
        topicTag: 'Evaluasi Informasi Teks',
        stimulusTitle: 'Teks Bacaan: Sabuk Karbon Biru Pesisir Nusantara',
        stimulusText:
          'Indonesia memiliki sekitar 23% dari total luas hutan mangrove dunia. Selain menahan abrasi pantai, ekosistem mangrove dan padang lamun dikenal sebagai penyimpan "karbon biru" (blue carbon) yang sangat efisien.\n\nPenelitian menunjukkan satu hektare hutan mangrove yang terjaga mampu menyerap dan menyimpan karbon hingga 4 kali lebih banyak dibanding hutan tropis daratan pada luasan yang sama, karena sebagian besar karbon terkunci rapat di dalam sedimen lumpur yang miskin oksigen.',
        prompt:
          'Pilih DUA simpulan yang paling sesuai dengan informasi dalam bacaan:',
        options: [
          'Pelestarian mangrove berdampak ganda: mitigasi abrasi sekaligus pengendalian emisi karbon.',
          'Indonesia memegang peran strategis dalam ekosistem karbon biru global.',
          'Hutan tropis daratan tidak lagi memiliki peran dalam penyerapan karbon.',
          'Padang lamun hanya ditemukan di perairan tawar pegunungan.',
        ],
        correctIndices: [0, 1],
        explanation:
          'Bacaan menegaskan fungsi ganda mangrove (menahan abrasi + menyimpan karbon biru) dan porsi besar Indonesia (23% mangrove dunia).',
        weight: 25,
      },
      {
        id: 'tka-smp-q3',
        type: 'true_false',
        topicTag: 'Fisika — Energi & Daya',
        stimulusTitle: 'Penggunaan Panel Surya Sekolah',
        stimulusText:
          'Sebuah ruang laboratorium SMP memakai 4 lampu LED masing-masing berdaya 15 Watt dan 1 proyektor berdaya 240 Watt selama 3 jam penuh.',
        prompt:
          'Pernyataan: Total energi listrik yang digunakan seluruh perangkat tersebut adalah 0,9 kWh.',
        options: ['Benar', 'Salah'],
        correctIndices: [0],
        explanation:
          'Total daya = (4 × 15 W) + 240 W = 60 W + 240 W = 300 Watt = 0,3 kW. Energi selama 3 jam = 0,3 kW × 3 jam = 0,9 kWh (Benar).',
        weight: 25,
      },
      {
        id: 'tka-smp-q4',
        type: 'short_answer',
        topicTag: 'Aljabar Linear',
        prompt:
          'Jika 3x - 7 = 2x + 5, berapakah nilai dari x + 3? (Tulis angkanya saja)',
        shortAnswerText: '15',
        explanation: '3x - 2x = 5 + 7 → x = 12. Maka nilai x + 3 = 12 + 3 = 15.',
        weight: 25,
      },
    ],
  },
  {
    id: 'tka-sma-penalaran-01',
    code: 'TKASMA01',
    title: 'TKA Penalaran Matematika & Literasi Kritis SMA/MA',
    description:
      'Paket persiapan TKA SMA/MA mencakup penalaran kuantitatif, peluang, fungsi, serta analisis argumen bacaan kritis.',
    assessmentType: 'tka',
    sourceType: 'official_tka',
    creatorName: 'Tim Akademik TATA',
    jenjang: 'sma_ma',
    kelas: 'Kelas 12',
    mataPelajaran: 'Penalaran Matematika & Literasi',
    materi: 'Fungsi, Peluang, & Evaluasi Argumen',
    durationMinutes: 25,
    isPublished: true,
    createdAt: '2026-12-28T10:00:00Z',
    updatedAt: '2026-12-28T10:00:00Z',
    questions: [
      {
        id: 'tka-sma-q1',
        type: 'single_choice',
        topicTag: 'Penalaran Logis & Kuantitatif',
        stimulusTitle: 'Analisis Jadwal Produksi Kereta',
        stimulusText:
          'Sebuah jalur kereta komuter mengoperasikan 2 tipe rangkaian:\n• Tipe Ekspres berangkat setiap 18 menit sekali.\n• Tipe Reguler berangkat setiap 24 menit sekali.\n\nKedua tipe kereta berangkat bersamaan pertama kali pada pukul 06.00 WIB dari Stasiun Pusat.',
        prompt:
          'Pada pukul berapa kedua tipe kereta akan berangkat bersamaan untuk ketiga kalinya (terhitung pukul 06.00 sebagai yang pertama)?',
        options: ['07.12 WIB', '08.00 WIB', '08.24 WIB', '09.36 WIB'],
        correctIndices: [2],
        explanation:
          'KPK dari 18 dan 24 adalah 72 menit (1 jam 12 menit). Bersamaan ke-1: 06.00; ke-2: 07.12; ke-3: 08.24 WIB.',
        weight: 25,
      },
      {
        id: 'tka-sma-q2',
        type: 'multi_choice',
        topicTag: 'Peluang & Kombinatorika',
        prompt:
          'Dari 5 siswa putra dan 3 siswa putri akan dipilih tim debat berisi 3 orang. Pilih DUA pernyataan yang BENAR:',
        options: [
          'Banyak cara memilih tim tanpa syarat apa pun adalah 56 cara.',
          'Banyak cara memilih tim dengan tepat 2 putra dan 1 putri adalah 30 cara.',
          'Peluang terpilihnya seluruh anggota tim putra lebih besar dari 25%.',
          'Banyak cara memilih tim yang seluruhnya putri adalah 3 cara.',
        ],
        correctIndices: [0, 1],
        explanation:
          'C(8,3) = 56 cara. Tepat 2 putra & 1 putri: C(5,2)×C(3,1) = 10 × 3 = 30 cara. Semua putra = C(5,3) = 10, peluang 10/56 ≈ 17,86% (<25%). Semua putri = C(3,3) = 1 cara.',
        weight: 25,
      },
      {
        id: 'tka-sma-q3',
        type: 'single_choice',
        topicTag: 'Literasi Kritis',
        stimulusTitle: 'Kutipan Opini: AI dan Kreativitas Siswa',
        stimulusText:
          'Penggunaan perangkat kecerdasan buatan generatif di ruang kelas kerap memicu kekhawatiran menurunnya orisinalitas tugas siswa. Namun, riset pedagogi terbaru menunjukkan bahwa apabila guru mengubah bentuk tugas dari sekadar "merangkum fakta" menjadi "mengaudit argumen dan membandingkan sumber primer", siswa justru terlatih berpikir lebih kritis.',
        prompt: 'Gagasan utama yang ingin disampaikan penulis pada kutipan tersebut adalah ...',
        options: [
          'Kecerdasan buatan harus dilarang total di lingkungan sekolah menengah.',
          'Kualitas berpikir kritis siswa ditentukan oleh desain tugas guru dalam memanfaatkan AI.',
          'Tugas merangkum fakta merupakan metode evaluasi paling akurat di era digital.',
          'Siswa tidak lagi membutuhkan sumber primer saat menggunakan teknologi modern.',
        ],
        correctIndices: [1],
        explanation:
          'Penulis menekankan pentingnya perubahan desain tugas guru agar penggunaan AI mendorong berpikir kritis, bukan sekadar melarangnya.',
        weight: 25,
      },
      {
        id: 'tka-sma-q4',
        type: 'short_answer',
        topicTag: 'Barisan & Deret',
        prompt:
          'Suatu barisan aritmetika memiliki suku ke-3 = 14 dan suku ke-7 = 30. Berapakah nilai suku ke-10? (Tulis angkanya saja)',
        shortAnswerText: '42',
        explanation:
          'Beda b = (30 - 14) / (7 - 3) = 16 / 4 = 4. Maka U10 = U7 + 3b = 30 + 12 = 42.',
        weight: 25,
      },
    ],
  },
  {
    id: 'tka-smk-terapan-01',
    code: 'TKASMK01',
    title: 'TKA Numerasi Terapan & Logika Industri SMK',
    description:
      'Asesmen TKA kontekstual SMK berisi studi kasus efisiensi produksi, rasio jaringan/logistik, dan analisis laporan operasional.',
    assessmentType: 'tka',
    sourceType: 'official_tka',
    creatorName: 'Tim Akademik TATA',
    jenjang: 'smk',
    kelas: 'Kelas 12',
    programKeahlian: 'Lintas Program Keahlian',
    mataPelajaran: 'Matematika & Kompetensi Terapan',
    materi: 'Efisiensi Biaya, Rasio Teknis, & Logika',
    durationMinutes: 20,
    isPublished: true,
    createdAt: '2026-12-28T11:00:00Z',
    updatedAt: '2026-12-28T11:00:00Z',
    questions: [
      {
        id: 'tka-smk-q1',
        type: 'single_choice',
        topicTag: 'Aritmetika Sosial & Usaha',
        stimulusTitle: 'Studi Kasus Unit Produksi SMK',
        stimulusText:
          'Unit produksi tata boga SMK memproduksi 120 kotak kue per hari dengan biaya bahan baku Rp12.500 per kotak dan biaya operasional harian tetap Rp300.000. Seluruh kotak dijual seharga Rp20.000 per kotak.',
        prompt: 'Berapa keuntungan bersih harian yang diperoleh jika seluruh produk terjual habis?',
        options: ['Rp450.000', 'Rp600.000', 'Rp750.000', 'Rp900.000'],
        correctIndices: [1],
        explanation:
          'Total biaya = (120 × 12.500) + 300.000 = 1.500.000 + 300.000 = Rp1.800.000. Omzet = 120 × 20.000 = Rp2.400.000. Laba bersih = Rp600.000.',
        weight: 35,
      },
      {
        id: 'tka-smk-q2',
        type: 'true_false',
        topicTag: 'Rasio & Pengukuran Teknis',
        prompt:
          'Pernyataan: Sebuah server lab mentransfer berkas berukuran 600 MB melalui jaringan lokal berkecepatan stabil 80 Mbps. Waktu transfer teoritisnya adalah 1 menit (60 detik).',
        options: ['Benar', 'Salah'],
        correctIndices: [0],
        explanation:
          '600 MB = 600 × 8 = 4.800 Megabit. Pada kecepatan 80 Mbps, waktu = 4.800 / 80 = 60 detik = 1 menit (Benar).',
        weight: 35,
      },
      {
        id: 'tka-smk-q3',
        type: 'short_answer',
        topicTag: 'Persentase Cacat Mutu',
        prompt:
          'Dari 250 komponen yang diperiksa tim Quality Control, ditemukan 15 komponen tidak lolos uji. Berapa persen tingkat kelulusan (lolos uji) komponen tersebut? (Tulis angkanya saja tanpa tanda %)',
        shortAnswerText: '94',
        explanation:
          'Komponen lolos = 250 - 15 = 235. Persentase = (235 / 250) × 100% = 94%.',
        weight: 30,
      },
    ],
  },
  {
    id: 'fmt-sd-ipas-01',
    code: 'FMTSD05',
    title: 'Asesmen Formatif: Ekosistem & Rantai Makanan',
    description:
      'Cek pemahaman harian setelah pembelajaran IPAS Kelas 5 tentang peran produsen, konsumen, dan keseimbangan ekosistem.',
    assessmentType: 'formatif',
    sourceType: 'official_tka',
    creatorName: 'Tim Akademik TATA',
    jenjang: 'sd_mi',
    kelas: 'Kelas 5',
    mataPelajaran: 'IPAS',
    materi: 'Ekosistem & Rantai Makanan',
    durationMinutes: 10,
    isPublished: true,
    createdAt: '2026-12-29T08:00:00Z',
    updatedAt: '2026-12-29T08:00:00Z',
    questions: [
      {
        id: 'fmt-sd-q1',
        type: 'single_choice',
        topicTag: 'Peran Organisme',
        prompt:
          'Dalam rantai makanan di sawah: Padi → Belalang → Katak → Ular → Elang. Organisme yang berperan sebagai konsumen tingkat II adalah ...',
        options: ['Padi', 'Belalang', 'Katak', 'Ular'],
        correctIndices: [2],
        explanation:
          'Padi = produsen, Belalang = konsumen I, Katak = konsumen II.',
        weight: 35,
      },
      {
        id: 'fmt-sd-q2',
        type: 'true_false',
        topicTag: 'Keseimbangan Ekosistem',
        prompt:
          'Pernyataan: Jika populasi ular sawah menurun drastis, maka populasi tikus sawah cenderung meningkat dalam waktu singkat.',
        options: ['Benar', 'Salah'],
        correctIndices: [0],
        explanation:
          'Benar. Ular adalah predator alami tikus sehingga berkurangnya ular membuat populasi tikus meningkat.',
        weight: 35,
      },
      {
        id: 'fmt-sd-q3',
        type: 'short_answer',
        topicTag: 'Pengurai',
        prompt:
          'Organisme seperti bakteri dan jamur yang menguraikan sisa makhluk hidup mati disebut ...',
        shortAnswerText: 'dekomposer,pengurai',
        explanation:
          'Bakteri dan jamur berperan sebagai pengurai (dekomposer) yang mengembalikan zat hara ke tanah.',
        weight: 30,
      },
    ],
  },
  {
    id: 'sum-smp-indo-01',
    code: 'SUMSMP8',
    title: 'Asesmen Sumatif Akhir Bab: Teks Laporan & Persuasi',
    description:
      'Evaluasi sumatif akhir bab Bahasa Indonesia Kelas 8 untuk menguji penguasaan struktur teks, kebahasaan, dan simpulan.',
    assessmentType: 'sumatif',
    sourceType: 'official_tka',
    creatorName: 'Tim Akademik TATA',
    jenjang: 'smp_mts',
    kelas: 'Kelas 8',
    mataPelajaran: 'Bahasa Indonesia',
    materi: 'Teks Laporan Hasil Observasi & Persuasi',
    durationMinutes: 15,
    isPublished: true,
    createdAt: '2026-12-29T09:00:00Z',
    updatedAt: '2026-12-29T09:00:00Z',
    questions: [
      {
        id: 'sum-smp-q1',
        type: 'single_choice',
        topicTag: 'Struktur Teks LHO',
        prompt:
          'Bagian teks laporan hasil observasi yang berisi definisi umum atau klasifikasi objek yang diamati disebut ...',
        options: [
          'Deskripsi bagian',
          'Pernyataan umum',
          'Deskripsi manfaat',
          'Orientasi alur',
        ],
        correctIndices: [1],
        explanation:
          'Pernyataan umum memuat gambaran pembuka dan pengelompokan umum objek observasi.',
        weight: 35,
      },
      {
        id: 'sum-smp-q2',
        type: 'multi_choice',
        topicTag: 'Ciri Kalimat Persuasi',
        prompt:
          'Pilih DUA ciri kebahasaan yang sering digunakan dalam teks persuasi:',
        options: [
          'Menggunakan kata ajakan seperti ayo, mari, atau hendaklah.',
          'Menyertakan data atau alasan logis untuk memperkuat ajakan.',
          'Selalu menggunakan dialog antar tokoh imajinatif.',
          'Menghindari sudut pandang penulis sama sekali.',
        ],
        correctIndices: [0, 1],
        explanation:
          'Teks persuasi bersifat membujuk pembaca memakai kata ajakan yang didukung fakta atau argumen logis.',
        weight: 35,
      },
      {
        id: 'sum-smp-q3',
        type: 'true_false',
        topicTag: 'Objektivitas Laporan',
        prompt:
          'Pernyataan: Teks laporan hasil observasi disusun berdasarkan fakta pengamatan nyata, bukan opini pribadi tanpa dasar.',
        options: ['Benar', 'Salah'],
        correctIndices: [0],
        explanation:
          'Benar. Laporan hasil observasi bersifat objektif, faktual, dan sistematis.',
        weight: 30,
      },
    ],
  },
];
