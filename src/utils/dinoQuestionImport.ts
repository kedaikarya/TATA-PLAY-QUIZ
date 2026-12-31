import { DinoBricksQuestion } from '../types/play';

export interface DinoQuestionImportResult {
  items: DinoBricksQuestion[];
  skippedCount: number;
  duplicateCount: number;
  errors: string[];
}

const SAMPLE_QUESTIONS: DinoBricksQuestion[] = [
  {
    question: 'Berapa hasil dari 8 × 9?',
    options: ['64', '72', '81', '68'],
    correctIndex: 1,
  },
  {
    question: 'Ibu kota negara Indonesia adalah...',
    options: ['Bandung', 'Jakarta', 'Surabaya', 'Medan'],
    correctIndex: 1,
  },
  {
    question: 'Hewan pemakan daging disebut...',
    options: ['Herbivora', 'Karnivora', 'Omnivora', 'Insektivora'],
    correctIndex: 1,
  },
];

const LETTER_INDEX_MAP: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
};

function escapeCsvCell(value: string): string {
  if (/[",\n;]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadDinoTemplateCsv(questions?: DinoBricksQuestion[]): void {
  const source = questions && questions.length > 0 ? questions : SAMPLE_QUESTIONS;
  const letters = ['A', 'B', 'C', 'D'];
  const header = 'pertanyaan,opsi_a,opsi_b,opsi_c,opsi_d,jawaban_benar';
  const rows = source.map((q) => {
    const a = escapeCsvCell(q.options[0] ?? '');
    const b = escapeCsvCell(q.options[1] ?? '');
    const c = escapeCsvCell(q.options[2] ?? '');
    const d = escapeCsvCell(q.options[3] ?? '');
    const ans = letters[q.correctIndex] ?? 'A';
    return `${escapeCsvCell(q.question)},${a},${b},${c},${d},${ans}`;
  });
  // UTF-8 BOM agar Excel membuka kolom & aksen Bahasa Indonesia dengan benar
  const csvContent = `\uFEFF${[header, ...rows].join('\n')}`;
  triggerDownload(csvContent, 'template-soal-dino-bricks.csv', 'text/csv;charset=utf-8;');
}

export function downloadDinoTemplateJson(questions?: DinoBricksQuestion[]): void {
  const source = questions && questions.length > 0 ? questions : SAMPLE_QUESTIONS;
  const jsonContent = JSON.stringify(
    source.map((q) => ({
      pertanyaan: q.question,
      opsi: q.options.slice(0, 4),
      jawabanBenar: q.correctIndex,
    })),
    null,
    2
  );
  triggerDownload(
    jsonContent,
    'template-soal-dino-bricks.json',
    'application/json;charset=utf-8;'
  );
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 5).join('\n');
  const semicolons = (sample.match(/;/g) || []).length;
  const tabs = (sample.match(/\t/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  if (tabs > commas && tabs > semicolons) return '\t';
  if (semicolons > commas) return ';';
  return ',';
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCorrectIndex(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 3) {
    return raw;
  }
  const key = String(raw ?? '').trim().toUpperCase();
  if (key in LETTER_INDEX_MAP) return LETTER_INDEX_MAP[key];
  return null;
}

function normalizeQuestionEntry(
  rawQuestion: string,
  rawOptions: string[],
  rawCorrect: unknown
): { item?: DinoBricksQuestion; error?: string } {
  const question = rawQuestion.trim();
  const options = rawOptions.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 4);
  const correctIndex = parseCorrectIndex(rawCorrect);

  if (!question) {
    return { error: 'Teks pertanyaan kosong' };
  }
  if (options.length < 2) {
    return { error: 'Minimal harus memiliki 2 pilihan jawaban' };
  }
  if (correctIndex === null || correctIndex >= options.length) {
    return { error: 'Jawaban benar harus A/B/C/D (atau indeks 0–3) sesuai jumlah opsi' };
  }

  return {
    item: {
      question,
      options,
      correctIndex,
    },
  };
}

export function parseDinoQuestionImport(
  rawText: string,
  fileName: string,
  existingQuestions: DinoBricksQuestion[] = []
): DinoQuestionImportResult {
  const cleanedText = rawText.replace(/^\uFEFF/, '').trim();
  const seen = new Set(existingQuestions.map((q) => q.question.trim().toLowerCase()));
  const items: DinoBricksQuestion[] = [];
  const errors: string[] = [];
  let skippedCount = 0;
  let duplicateCount = 0;

  if (!cleanedText) {
    return {
      items: [],
      skippedCount: 0,
      duplicateCount: 0,
      errors: ['File kosong, tidak ada soal yang dapat diimpor.'],
    };
  }

  const pushEntry = (
    question: string,
    options: string[],
    correct: unknown,
    rowLabel: string
  ) => {
    const result = normalizeQuestionEntry(question, options, correct);
    if (!result.item) {
      skippedCount++;
      if (errors.length < 3 && result.error) {
        errors.push(`${rowLabel}: ${result.error}`);
      }
      return;
    }
    const key = result.item.question.toLowerCase();
    if (seen.has(key)) {
      duplicateCount++;
      return;
    }
    seen.add(key);
    items.push(result.item);
  };

  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith('.json') || cleanedText.startsWith('[')) {
    try {
      const parsed = JSON.parse(cleanedText);
      if (!Array.isArray(parsed)) {
        return {
          items: [],
          skippedCount: 0,
          duplicateCount: 0,
          errors: ['Format JSON harus berupa array daftar soal.'],
        };
      }

      parsed.forEach((row, index) => {
        if (!row || typeof row !== 'object') {
          skippedCount++;
          if (errors.length < 3) errors.push(`Data #${index + 1}: format tidak valid`);
          return;
        }
        const record = row as Record<string, unknown>;
        const qVal = String(record.question ?? record.pertanyaan ?? record.soal ?? '');
        const rawOpts = record.options ?? record.opsi;
        const optList = Array.isArray(rawOpts)
          ? rawOpts.map((v) => String(v ?? ''))
          : [
              String(record.opsi_a ?? ''),
              String(record.opsi_b ?? ''),
              String(record.opsi_c ?? ''),
              String(record.opsi_d ?? ''),
            ];
        const correctVal = record.correctIndex ?? record.jawabanBenar ?? record.jawaban_benar ?? 0;
        pushEntry(qVal, optList, correctVal, `Data #${index + 1}`);
      });

      return { items, skippedCount, duplicateCount, errors };
    } catch {
      return {
        items: [],
        skippedCount: 0,
        duplicateCount: 0,
        errors: ['File JSON tidak valid atau rusak. Periksa kembali formatnya.'],
      };
    }
  }

  const lines = cleanedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const delimiter = detectDelimiter(lines);

  lines.forEach((line, index) => {
    const cells = splitDelimitedLine(line, delimiter);
    const firstLower = (cells[0] ?? '').toLowerCase();
    // Lewati baris header jika ada
    if (
      index === 0 &&
      (firstLower === 'pertanyaan' || firstLower === 'question' || firstLower === 'soal')
    ) {
      return;
    }

    if (cells.length >= 6) {
      pushEntry(cells[0], [cells[1], cells[2], cells[3], cells[4]], cells[5], `Baris ${index + 1}`);
    } else if (cells.length >= 4) {
      // Format ringkas: pertanyaan,opsi_a,opsi_b,jawaban_benar
      const ans = cells[cells.length - 1];
      const opts = cells.slice(1, cells.length - 1);
      pushEntry(cells[0], opts, ans, `Baris ${index + 1}`);
    } else {
      skippedCount++;
      if (errors.length < 3) {
        errors.push(
          `Baris ${index + 1}: gunakan format pertanyaan,opsi_a,opsi_b,opsi_c,opsi_d,jawaban_benar`
        );
      }
    }
  });

  return { items, skippedCount, duplicateCount, errors };
}
