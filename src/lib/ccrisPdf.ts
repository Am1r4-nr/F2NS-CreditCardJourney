import type { CcrisType } from '../state/types.ts';

/**
 * Reads the text of a CCRIS PDF in the browser and guesses the facilities in it.
 * The guess is a DRAFT. The layout of the report was not available while this was written, so the
 * reader looks for labels (Limit, Outstanding, Instalment ...) rather than fixed positions, and the
 * user always checks and edits the result before anything is used.
 */

export type ReadError = 'password-needed' | 'wrong-password' | 'unreadable' | 'no-text' | 'not-pdf';

export class PdfReadError extends Error {
  kind: ReadError;
  constructor(kind: ReadError) {
    super(kind);
    this.kind = kind;
  }
}

interface TextItem { str: string; transform: number[]; width?: number }

/** Joins the text items of one page into lines, top to bottom, left to right. */
export function itemsToLines(items: TextItem[]): string[] {
  const rows = new Map<number, TextItem[]>();
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const y = Math.round(it.transform[5] / 3) * 3; // items within 3 units sit on the same line
    const row = rows.get(y);
    if (row) row.push(it); else rows.set(y, [it]);
  }
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, row]) => {
      row.sort((a, b) => a.transform[4] - b.transform[4]);
      let out = '';
      let prevEnd: number | null = null;
      for (const it of row) {
        const x = it.transform[4];
        // a wide gap between cells becomes two spaces, so columns stay apart
        if (prevEnd !== null) out += x - prevEnd > 12 ? '  ' : ' ';
        out += it.str.trim();
        prevEnd = x + (it.width ?? it.str.length * 5);
      }
      return out.replace(/[ \t]+$/g, '');
    })
    .filter((l) => l.length > 0);
}

/** Opens the PDF with pdf.js (loaded only when needed) and returns its text lines. */
export async function readPdfLines(data: ArrayBuffer, password?: string): Promise<string[]> {
  const head = new Uint8Array(data.slice(0, 5));
  if (String.fromCharCode(...head) !== '%PDF-') throw new PdfReadError('not-pdf');
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;

  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data), password }).promise;
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err.name === 'PasswordException') throw new PdfReadError(err.code === 2 ? 'wrong-password' : 'password-needed');
    throw new PdfReadError('unreadable');
  }
  const lines: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    lines.push(...itemsToLines(content.items as unknown as TextItem[]));
  }
  if (lines.join('').trim().length < 20) throw new PdfReadError('no-text');
  return lines;
}

// ---------- Guessing the facilities ----------

export interface Draft {
  lender: string;
  type: CcrisType;
  limit: number | null;
  outstanding: number | null;
  monthly: number | null;
  lateMonths: number;
  /** The lines the guess came from, so the user can check it. */
  source: string[];
}

const TYPE_WORDS: { type: CcrisType; re: RegExp }[] = [
  { type: 'card', re: /credit\s*card|charge\s*card|kad\s*kredit/i },
  { type: 'housing', re: /housing|mortgage|house\s*loan|pinjaman\s*rumah|property/i },
  { type: 'car', re: /hire\s*purchase|vehicle|motor|car\s*(loan|financing)|kereta/i },
  { type: 'education', re: /education|ptptn|study\s*loan|pendidikan/i },
  { type: 'bnpl', re: /\bbnpl\b|buy\s*now/i },
  { type: 'personal', re: /personal\s*(loan|financing)|term\s*(loan|financing)|pembiayaan\s*peribadi|overdraft/i },
];

const AMOUNT = String.raw`(?:RM|MYR)?\s*([\d]{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`;
const LIMIT_RE = new RegExp(String.raw`(?:credit\s*limit|approved\s*(?:limit|amount)|limit|original\s*amount)[^\d\n]{0,25}${AMOUNT}`, 'i');
const OUT_RE = new RegExp(String.raw`outstanding(?:\s*balance)?[^\d\n]{0,25}${AMOUNT}`, 'i');
const INST_RE = new RegExp(String.raw`(?:inst(?:a)?l+ment(?:\s*amount)?|monthly\s*(?:payment|instal+ment|repayment)|minimum\s*payment)[^\d\n]{0,25}${AMOUNT}`, 'i');
const LENDER_RE = /(?:lender|organi[sz]ation|financial\s*institution|bank\s*name|institution)\s*[:\-]?\s{0,4}([A-Za-z][A-Za-z0-9 &.,'()\/-]{2,60}?)(?:\s{2,}|$)/im;

const toNumber = (s: string | undefined): number | null => (s ? Number(s.replace(/,/g, '')) : null);

function typeOf(text: string): CcrisType | null {
  for (const t of TYPE_WORDS) if (t.re.test(text)) return t.type;
  return null;
}

/** Late months from a 12-month grid: a run of 12 or more single-character cells, counting non-zero numbers. */
function lateFromGrid(lines: string[]): number {
  for (const line of lines) {
    const cells = line.trim().split(/\s+/);
    if (cells.length >= 12) {
      const tail = cells.slice(-12);
      if (tail.every((c) => /^[0-9xX\-\/]$/.test(c))) return tail.filter((c) => /^[1-9]$/.test(c)).length;
    }
  }
  return 0;
}

export function parseCcrisLines(lines: string[]): Draft[] {
  const blocks: string[][] = [];
  let cur: string[] | null = null;
  const hasFigures = (b: string[]) => b.some((l) => OUT_RE.test(l) || LIMIT_RE.test(l));

  for (const line of lines) {
    const startsFacility = typeOf(line) !== null && !/^\s*(summary|total)/i.test(line);
    if (startsFacility && (!cur || hasFigures(cur))) {
      cur = [line];
      blocks.push(cur);
    } else if (cur) {
      cur.push(line);
    }
  }

  const out: Draft[] = [];
  for (const b of blocks) {
    const text = b.join('\n');
    const outstanding = toNumber(OUT_RE.exec(text)?.[1]);
    const limit = toNumber(LIMIT_RE.exec(text)?.[1]);
    const monthly = toNumber(INST_RE.exec(text)?.[1]);
    if (outstanding === null && limit === null) continue; // nothing to summarise
    out.push({
      lender: (LENDER_RE.exec(text)?.[1] ?? '').trim(),
      type: typeOf(b[0]) ?? typeOf(text) ?? 'other',
      limit,
      outstanding,
      monthly,
      lateMonths: lateFromGrid(b),
      source: b.slice(0, 12),
    });
  }
  return out;
}
