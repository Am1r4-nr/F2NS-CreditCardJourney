import type { Bi } from './eligibility.ts';
import type { CcrisAccount, CcrisType } from '../state/types.ts';
import { bandOf } from './usage.ts';

/**
 * Summary of a CCRIS report. The data is what the user typed in from their own report.
 * Nothing here talks to Bank Negara Malaysia or a credit bureau.
 */
export const CCRIS_TYPES: { key: CcrisType; label: Bi }[] = [
  { key: 'card', label: { en: 'Credit card', ms: 'Kad kredit' } },
  { key: 'personal', label: { en: 'Personal loan', ms: 'Pinjaman peribadi' } },
  { key: 'housing', label: { en: 'Housing loan', ms: 'Pinjaman rumah' } },
  { key: 'car', label: { en: 'Car loan', ms: 'Pinjaman kereta' } },
  { key: 'education', label: { en: 'Education loan (for example PTPTN)', ms: 'Pinjaman pendidikan (contohnya PTPTN)' } },
  { key: 'bnpl', label: { en: 'Buy now, pay later', ms: 'Beli sekarang, bayar kemudian' } },
  { key: 'other', label: { en: 'Other', ms: 'Lain-lain' } },
];

export const typeLabel = (k: CcrisType): Bi => CCRIS_TYPES.find((x) => x.key === k)!.label;

export interface AccountInput {
  lender: string;
  type: CcrisType;
  limit: string;
  outstanding: string;
  monthly: string;
  lateMonths: string;
}

const num = (s: string) => Number(s.replace(/,/g, '').trim());

export type AccountErrors = Partial<Record<keyof AccountInput, Bi>>;

export function validateAccount(i: AccountInput): AccountErrors {
  const e: AccountErrors = {};
  if (i.lender.trim().length < 2) e.lender = { en: 'Please type the bank or lender name.', ms: 'Sila taip nama bank atau pemberi pinjaman.' };
  for (const k of ['limit', 'outstanding', 'monthly'] as const) {
    const s = i[k].trim();
    if (s === '' || !Number.isFinite(num(s)) || num(s) < 0) e[k] = { en: 'Please type an amount in RM, 0 or more.', ms: 'Sila taip jumlah dalam RM, 0 atau lebih.' };
  }
  const late = Number(i.lateMonths);
  if (i.lateMonths.trim() === '' || !Number.isInteger(late) || late < 0 || late > 12) e.lateMonths = { en: 'Type a whole number from 0 to 12.', ms: 'Taip nombor bulat dari 0 hingga 12.' };
  return e;
}

export function toAccount(i: AccountInput, id: string): CcrisAccount {
  return {
    id,
    lender: i.lender.trim(),
    type: i.type,
    limit: num(i.limit),
    outstanding: num(i.outstanding),
    monthly: num(i.monthly),
    lateMonths: Number(i.lateMonths),
    settled: false,
  };
}

export interface Finding {
  tone: 'good' | 'warn' | 'bad';
  text: Bi;
}

export interface CcrisSummary {
  open: CcrisAccount[];
  settled: CcrisAccount[];
  totalOutstanding: number;
  totalMonthly: number;
  byType: { type: CcrisType; count: number; outstanding: number; monthly: number }[];
  /** Card balances as a percent of card limits, or null when there is no card limit. */
  cardUtilisation: number | null;
  /** Monthly repayments as a percent of monthly income, or null when income is unknown. */
  debtToIncome: number | null;
  /** Total late months across open facilities in the last 12 months. */
  lateMonths: number;
  accountsWithLate: number;
  findings: Finding[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function summariseCcris(accounts: CcrisAccount[], applications: number, monthlyIncome: number | null): CcrisSummary {
  const open = accounts.filter((a) => !a.settled);
  const settled = accounts.filter((a) => a.settled);
  const sum = (xs: CcrisAccount[], k: 'outstanding' | 'monthly') => Math.round(xs.reduce((a, x) => a + x[k], 0) * 100) / 100;

  const byType = (['card', 'personal', 'housing', 'car', 'education', 'bnpl', 'other'] as CcrisType[])
    .map((type) => {
      const xs = open.filter((a) => a.type === type);
      return { type, count: xs.length, outstanding: sum(xs, 'outstanding'), monthly: sum(xs, 'monthly') };
    })
    .filter((x) => x.count > 0);

  const cards = open.filter((a) => a.type === 'card');
  const cardLimit = cards.reduce((a, x) => a + x.limit, 0);
  const cardUtilisation = cardLimit > 0 ? round1((cards.reduce((a, x) => a + x.outstanding, 0) / cardLimit) * 100) : null;

  const totalMonthly = sum(open, 'monthly');
  const debtToIncome = monthlyIncome && monthlyIncome > 0 ? round1((totalMonthly / monthlyIncome) * 100) : null;
  const lateMonths = open.reduce((a, x) => a + x.lateMonths, 0);
  const accountsWithLate = open.filter((x) => x.lateMonths > 0).length;

  const findings: Finding[] = [];
  if (open.length === 0) {
    findings.push({ tone: 'good', text: { en: 'No open facilities. You have no debt on this report.', ms: 'Tiada kemudahan terbuka. Anda tiada hutang dalam laporan ini.' } });
  } else if (lateMonths === 0) {
    findings.push({ tone: 'good', text: { en: 'No late payments in the last 12 months. This is the most important thing lenders look at.', ms: 'Tiada bayaran lewat dalam 12 bulan lepas. Ini perkara paling penting yang dilihat pemberi pinjaman.' } });
  } else {
    findings.push({ tone: lateMonths >= 3 ? 'bad' : 'warn', text: { en: `${lateMonths} late month${lateMonths === 1 ? '' : 's'} across ${accountsWithLate} facilit${accountsWithLate === 1 ? 'y' : 'ies'} in the last 12 months. Pay on time from now on, and the record rolls off after 12 months.`, ms: `${lateMonths} bulan lewat merentasi ${accountsWithLate} kemudahan dalam 12 bulan lepas. Bayar tepat masa mulai sekarang, dan rekod ini gugur selepas 12 bulan.` } });
  }
  if (cardUtilisation !== null) {
    const band = bandOf(cardUtilisation);
    findings.push(band === 'good'
      ? { tone: 'good', text: { en: `Your cards use ${cardUtilisation}% of their limits. Under about 30% looks healthy.`, ms: `Kad anda menggunakan ${cardUtilisation}% daripada had. Di bawah kira-kira 30% kelihatan sihat.` } }
      : { tone: band === 'high' ? 'warn' : 'bad', text: { en: `Your cards use ${cardUtilisation}% of their limits. Paying them down below about 30% helps.`, ms: `Kad anda menggunakan ${cardUtilisation}% daripada had. Menurunkannya di bawah kira-kira 30% membantu.` } });
  }
  if (debtToIncome !== null) {
    findings.push(debtToIncome <= 40
      ? { tone: 'good', text: { en: `Monthly repayments are ${debtToIncome}% of your income. Many lenders like this under about 40%.`, ms: `Bayaran bulanan ialah ${debtToIncome}% daripada pendapatan anda. Ramai pemberi pinjaman suka ini di bawah kira-kira 40%.` } }
      : { tone: debtToIncome <= 60 ? 'warn' : 'bad', text: { en: `Monthly repayments are ${debtToIncome}% of your income. That is high, and a new card may be harder to get.`, ms: `Bayaran bulanan ialah ${debtToIncome}% daripada pendapatan anda. Ini tinggi, dan kad baharu mungkin lebih sukar diperoleh.` } });
  }
  if (applications >= 3) {
    findings.push({ tone: 'warn', text: { en: `${applications} applications in the last 12 months. Many at once can look like you are chasing credit. Space them out.`, ms: `${applications} permohonan dalam 12 bulan lepas. Banyak sekaligus boleh nampak seperti anda mengejar kredit. Jarakkan permohonan.` } });
  }

  return { open, settled, totalOutstanding: sum(open, 'outstanding'), totalMonthly, byType, cardUtilisation, debtToIncome, lateMonths, accountsWithLate, findings };
}

/** A made-up report so a visitor can see what the summary looks like. */
export function sampleAccounts(): CcrisAccount[] {
  return [
    { id: 'ex1', lender: 'Example Bank', type: 'card', limit: 3000, outstanding: 1800, monthly: 90, lateMonths: 1, settled: false },
    { id: 'ex2', lender: 'Example Bank Islamic', type: 'car', limit: 45000, outstanding: 31200, monthly: 720, lateMonths: 0, settled: false },
    { id: 'ex3', lender: 'PTPTN', type: 'education', limit: 18000, outstanding: 14500, monthly: 120, lateMonths: 0, settled: false },
    { id: 'ex4', lender: 'Example Finance', type: 'personal', limit: 5000, outstanding: 0, monthly: 0, lateMonths: 0, settled: true },
  ];
}
