import { LebahKataWordItem } from '../types/play';

export interface WordImportResult {
  items: LebahKataWordItem[];
  skippedCount: number;
  duplicateCount: number;
  errors: string[];
}

const SAMPLE_ROWS: LebahKataWordItem[] = [
  {
    word: 'OKSIGEN',
    category: 'IPA',
    clue: 'Gas yang dibutuhkan manusia untuk bernapas',
  },
  {
    word: 'SUNGAI',
    category: 'Geografi',
    clue: 'Aliran air alami yang mengalir menuju ke laut',
  },
  {
    word: 'PELANGI',
    category: 'Alam',
    clue: 'Lengkungan tujuh warna yang muncul setelah hujan',
  },
];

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

export function downloadLebahWordTemplateCsv(): void {
  const header = 'kata,kategori,petunjuk';
  const rows = SAMPLE_ROWS.map(
    (row) =>
      `${escapeCsvCell(row.word)},${escapeCsvCell(row.category)},${escapeCsvCell(row.clue)}`
  );
  // UTF-8 BOM agar Excel membuka kolom & aksen Bahasa Indonesia dengan benar
  const csvContent = `\uFEFF${[header, ...rows].join('\n')}`;
  triggerDownload(csvContent, 'template-soal-lebah-kata.csv', 'text/csv;charset=utf-8;');
}

export function downloadLebahWordTemplateJson(): void {
  const jsonContent = JSON.stringify(
    SAMPLE_ROWS.map((row) => ({
      kata: row.word,
      kategori: row.category,
      petunjuk: row.clue,
    })),
    null,
    2
  );
  triggerDownload(
    jsonContent,
    'template-soal-lebah-kata.json',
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

function normalizeWordEntry(
  rawWord: string,
  rawCategory: string,
  rawClue: string
): { item?: LebahKataWordItem; error?: string } {
  const cleanWord = rawWord.trim().toUpperCase().replace(/[^A-Z]/g, '');
  const cleanCategory = (rawCategory.trim() || 'Materi Guru').slice(0, 18);
  const cleanClue = rawClue.trim().slice(0, 80);

  if (cleanWord.length < 3 || cleanWord.length > 9) {
    return { error: `Kata "${rawWord.trim() || '-'}" harus 3–9 huruf (A–Z)` };
  }
  if (!cleanClue) {
    return { error: `Petunjuk untuk "${cleanWord}" kosong` };
  }
  return {
    item: {
      word: cleanWord,
      category: cleanCategory,
      clue: cleanClue,
    },
  };
}

export function parseLebahWordImport(
  rawText: string,
  fileName: string,
  existingWords: LebahKataWordItem[]
): WordImportResult {
  const cleanedText = rawText.replace(/^\uFEFF/, '').trim();
  const seen = new Set(existingWords.map((item) => item.word.toUpperCase()));
  const items: LebahKataWordItem[] = [];
  const errors: string[] = [];
  let skippedCount = 0;
  let duplicateCount = 0;

  if (!cleanedText) {
    return {
      items: [],
      skippedCount: 0,
      duplicateCount: 0,
      errors: ['File kosong, tidak ada soal yang bisa diimpor.'],
    };
  }

  const pushEntry = (word: string, category: string, clue: string, rowLabel: string) => {
    const result = normalizeWordEntry(word, category, clue);
    if (!result.item) {
      skippedCount++;
      if (errors.length < 3 && result.error) {
        errors.push(`${rowLabel}: ${result.error}`);
      }
      return;
    }
    if (seen.has(result.item.word)) {
      duplicateCount++;
      return;
    }
    seen.add(result.item.word);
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
          if (errors.length < 3) errors.push(`Baris ${index + 1}: format tidak valid`);
          return;
        }
        const record = row as Record<string, unknown>;
        const wordVal = String(record.word ?? record.kata ?? record.jawaban ?? '');
        const catVal = String(record.category ?? record.kategori ?? record.mapel ?? '');
        const clueVal = String(record.clue ?? record.petunjuk ?? record.soal ?? '');
        pushEntry(wordVal, catVal, clueVal, `Data #${index + 1}`);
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
      (firstLower === 'kata' || firstLower === 'word' || firstLower === 'jawaban')
    ) {
      return;
    }

    if (cells.length >= 3) {
      pushEntry(cells[0], cells[1], cells.slice(2).join(' '), `Baris ${index + 1}`);
    } else if (cells.length === 2) {
      // Dukungan format ringkas: kata,petunjuk
      pushEntry(cells[0], 'Materi Guru', cells[1], `Baris ${index + 1}`);
    } else {
      skippedCount++;
      if (errors.length < 3) {
        errors.push(`Baris ${index + 1}: gunakan format kata,kategori,petunjuk`);
      }
    }
  });

  return { items, skippedCount, duplicateCount, errors };
}
