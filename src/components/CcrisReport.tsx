import { useMemo, useState } from 'react';
import { bi, useLang } from '../i18n/index.tsx';
import { useApp } from '../state/store.tsx';
import { money, parseAmount } from '../lib/format.ts';
import { newId } from '../lib/usage.ts';
import { CCRIS_TYPES, sampleAccounts, summariseCcris, toAccount, typeLabel, validateAccount, type AccountErrors, type AccountInput } from '../lib/ccris.ts';
import type { CcrisType } from '../state/types.ts';
import { CcrisUpload } from './CcrisUpload.tsx';
import { Button, Callout, Field, inputClass } from './ui.tsx';

const EMPTY: AccountInput = { lender: '', type: 'card', limit: '', outstanding: '', monthly: '', lateMonths: '0' };

const TONE = {
  good: 'border-emerald-300 bg-emerald-50 text-emerald-950',
  warn: 'border-amber-300 bg-amber-50 text-amber-950',
  bad: 'border-rose-300 bg-rose-50 text-rose-950',
} as const;

/** Turns facilities typed in from the user's own CCRIS report into a plain-words summary. */
export function CcrisReport() {
  const { t } = useLang();
  const { state, update } = useApp();
  const [form, setForm] = useState<AccountInput>(EMPTY);
  const [errors, setErrors] = useState<AccountErrors>({});

  const incomeRaw = state.draft.income || state.ready.income;
  const income = useMemo(() => {
    const n = parseAmount(incomeRaw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [incomeRaw]);
  const s = useMemo(() => summariseCcris(state.ccris, state.ccrisApplications, income), [state.ccris, state.ccrisApplications, income]);

  const set = (k: keyof AccountInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function add(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateAccount(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    update((st) => ({ ...st, ccris: [...st.ccris, toAccount(form, newId('cc'))] }));
    setForm(EMPTY);
  }
  const patchAccount = (id: string, p: { settled?: boolean }) => update((st) => ({ ...st, ccris: st.ccris.map((a) => (a.id === id ? { ...a, ...p } : a)) }));
  const remove = (id: string) => update((st) => ({ ...st, ccris: st.ccris.filter((a) => a.id !== id) }));

  const box = 'rounded-2xl bg-white/60 p-4';

  return (
    <div className="mt-4 space-y-6">
      <Callout tone="info" title={t(bi('Your CCRIS report is free from Bank Negara', 'Laporan CCRIS anda percuma daripada Bank Negara'))}>
        <ol className="mt-1 list-decimal space-y-1 pl-6">
          <li>{t(bi('Go to eccris.bnm.gov.my and register. You confirm who you are with a one-off RM1 transfer, which is refunded within 2 working days.', 'Pergi ke eccris.bnm.gov.my dan daftar. Anda mengesahkan identiti dengan pindahan RM1 sekali sahaja, yang dikembalikan dalam 2 hari bekerja.'))}</li>
          <li>{t(bi('Log in, choose Enquiry, then Self Enquiry, and download your report. It is open Monday to Friday, 6 am to midnight.', 'Log masuk, pilih Enquiry, kemudian Self Enquiry, dan muat turun laporan anda. Ia dibuka Isnin hingga Jumaat, 6 pagi hingga tengah malam.'))}</li>
          <li>{t(bi('Upload the PDF below, or type the facilities in yourself. We turn them into a summary.', 'Muat naik PDF di bawah, atau taip sendiri kemudahan. Kami menukarnya menjadi ringkasan.'))}</li>
        </ol>
        <p className="mt-2">
          <a href="https://eccris.bnm.gov.my" target="_blank" rel="noreferrer" className="font-semibold underline">{t(bi('Open eCCRIS (Bank Negara Malaysia)', 'Buka eCCRIS (Bank Negara Malaysia)'))}</a>
        </p>
        <p className="mt-2 text-sm">{t(bi('Only you can request your own report, so this site cannot fetch it for you. Paid reports from CTOS, Credit Bureau Malaysia or Experian add a credit score on top of the same CCRIS data.', 'Hanya anda boleh meminta laporan anda sendiri, jadi laman ini tidak boleh mengambilnya untuk anda. Laporan berbayar daripada CTOS, Credit Bureau Malaysia atau Experian menambah skor kredit pada data CCRIS yang sama.'))}</p>
      </Callout>

      <CcrisUpload onAdd={(accounts) => update((st) => ({ ...st, ccris: [...st.ccris, ...accounts] }))} />

      {state.ccris.length === 0 ? (
        <div className={`${box} flex flex-wrap items-center justify-between gap-3`}>
          <p className="text-base text-slate-700">{t(bi('No facilities added yet. Add your first one below, or look at an example.', 'Belum ada kemudahan ditambah. Tambah yang pertama di bawah, atau lihat contoh.'))}</p>
          <Button variant="secondary" onClick={() => update((st) => ({ ...st, ccris: sampleAccounts() }))}>{t(bi('Show an example report', 'Tunjuk laporan contoh'))}</Button>
        </div>
      ) : (
        <section aria-label={t(bi('Your CCRIS summary', 'Ringkasan CCRIS anda'))} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: bi('Total you owe', 'Jumlah hutang anda'), value: money(s.totalOutstanding), hint: bi(`${s.open.length} open`, `${s.open.length} terbuka`) },
              { label: bi('Monthly repayments', 'Bayaran bulanan'), value: money(s.totalMonthly), hint: s.debtToIncome !== null ? bi(`${s.debtToIncome}% of income`, `${s.debtToIncome}% daripada pendapatan`) : bi('Add income in Apply to compare', 'Tambah pendapatan di Mohon untuk bandingkan') },
              { label: bi('Card usage', 'Penggunaan kad'), value: s.cardUtilisation === null ? '-' : `${s.cardUtilisation}%`, hint: bi('of your card limits', 'daripada had kad anda') },
              { label: bi('Late months (last 12)', 'Bulan lewat (12 lepas)'), value: String(s.lateMonths), hint: bi(`${s.accountsWithLate} facilit${s.accountsWithLate === 1 ? 'y' : 'ies'}`, `${s.accountsWithLate} kemudahan`) },
            ].map((x) => (
              <div key={x.label.en} className={box}>
                <p className="text-sm text-slate-600">{t(x.label)}</p>
                <p className="text-3xl font-extrabold">{x.value}</p>
                <p className="text-sm text-slate-600">{t(x.hint)}</p>
              </div>
            ))}
          </div>

          <ul className="space-y-2">
            {s.findings.map((f, i) => (
              <li key={i} className={`rounded-2xl border p-3 text-base ${TONE[f.tone]}`}>
                <span aria-hidden="true">{f.tone === 'good' ? '✓ ' : '! '}</span>{t(f.text)}
              </li>
            ))}
          </ul>

          {s.byType.length > 0 && (
            <div className={box}>
              <h3 className="text-lg font-bold">{t(bi('Where your debt is', 'Di mana hutang anda'))}</h3>
              <table className="mt-2 w-full text-left text-base">
                <thead className="text-sm text-slate-600">
                  <tr>
                    <th scope="col" className="py-1 pr-2 font-semibold">{t(bi('Type', 'Jenis'))}</th>
                    <th scope="col" className="py-1 pr-2 text-right font-semibold">{t(bi('Owed', 'Hutang'))}</th>
                    <th scope="col" className="py-1 text-right font-semibold">{t(bi('Per month', 'Sebulan'))}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {s.byType.map((r) => (
                    <tr key={r.type}>
                      <th scope="row" className="py-2 pr-2 font-semibold">{t(typeLabel(r.type))} <span className="font-normal text-slate-600">({r.count})</span></th>
                      <td className="py-2 pr-2 text-right">{money(r.outstanding)}</td>
                      <td className="py-2 text-right">{money(r.monthly)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <h3 className="text-lg font-bold">{t(bi('Your facilities', 'Kemudahan anda'))}</h3>
            <ul className="mt-1 divide-y divide-slate-200">
              {state.ccris.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{a.lender} · {t(typeLabel(a.type))}{a.settled ? ` · ${t(bi('settled', 'selesai'))}` : ''}</span>
                    <span className="block text-sm text-slate-600">
                      {t(bi('Owed', 'Hutang'))} {money(a.outstanding)} · {t(bi('per month', 'sebulan'))} {money(a.monthly)} · {t(bi('late months', 'bulan lewat'))} {a.lateMonths}
                    </span>
                  </span>
                  <button type="button" onClick={() => patchAccount(a.id, { settled: !a.settled })} className="min-h-11 rounded-lg px-3 font-semibold text-cyan-800 underline">
                    {a.settled ? t(bi('Mark open', 'Tanda terbuka')) : t(bi('Mark settled', 'Tanda selesai'))}
                  </button>
                  <button type="button" onClick={() => remove(a.id)} aria-label={`${t(bi('Remove', 'Buang'))} ${a.lender}`} className="min-h-11 rounded-lg px-3 font-semibold text-cyan-800 underline">{t(bi('Remove', 'Buang'))}</button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <form onSubmit={add} noValidate className="grid gap-4 rounded-2xl bg-white/60 p-4 sm:grid-cols-2">
        <h3 className="text-lg font-bold sm:col-span-2">{t(bi('Add a facility from your report', 'Tambah kemudahan daripada laporan anda'))}</h3>
        <Field label={bi('Bank or lender', 'Bank atau pemberi pinjaman')} error={errors.lender}>
          {({ id, describedBy, invalid }) => <input id={id} aria-describedby={describedBy} aria-invalid={invalid} value={form.lender} onChange={set('lender')} className={inputClass(invalid)} />}
        </Field>
        <Field label={bi('Type', 'Jenis')}>
          {({ id }) => (
            <select id={id} value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as CcrisType }))} className={inputClass(false)}>
              {CCRIS_TYPES.map((x) => <option key={x.key} value={x.key}>{t(x.label)}</option>)}
            </select>
          )}
        </Field>
        <Field label={bi('Limit or original amount (RM)', 'Had atau jumlah asal (RM)')} error={errors.limit}>
          {({ id, describedBy, invalid }) => <input id={id} inputMode="decimal" aria-describedby={describedBy} aria-invalid={invalid} value={form.limit} onChange={set('limit')} className={inputClass(invalid)} />}
        </Field>
        <Field label={bi('Outstanding balance (RM)', 'Baki tertunggak (RM)')} error={errors.outstanding}>
          {({ id, describedBy, invalid }) => <input id={id} inputMode="decimal" aria-describedby={describedBy} aria-invalid={invalid} value={form.outstanding} onChange={set('outstanding')} className={inputClass(invalid)} />}
        </Field>
        <Field label={bi('Monthly payment (RM)', 'Bayaran bulanan (RM)')} error={errors.monthly}>
          {({ id, describedBy, invalid }) => <input id={id} inputMode="decimal" aria-describedby={describedBy} aria-invalid={invalid} value={form.monthly} onChange={set('monthly')} className={inputClass(invalid)} />}
        </Field>
        <Field label={bi('Late months in the last 12', 'Bulan lewat dalam 12 lepas')} hint={bi('Count the months with arrears on the report. 0 if none.', 'Kira bulan yang ada tunggakan dalam laporan. 0 jika tiada.')} error={errors.lateMonths}>
          {({ id, describedBy, invalid }) => <input id={id} inputMode="numeric" aria-describedby={describedBy} aria-invalid={invalid} value={form.lateMonths} onChange={set('lateMonths')} className={inputClass(invalid)} />}
        </Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit">{t(bi('Add facility', 'Tambah kemudahan'))}</Button>
          {state.ccris.length > 0 && <Button variant="ghost" onClick={() => update((st) => ({ ...st, ccris: [], ccrisApplications: 0 }))}>{t(bi('Clear all', 'Kosongkan semua'))}</Button>}
        </div>
      </form>

      <div className={box}>
        <label htmlFor="ccris-apps" className="block font-semibold">{t(bi('Applications on the report (last 12 months)', 'Permohonan dalam laporan (12 bulan lepas)'))}</label>
        <input id="ccris-apps" inputMode="numeric" value={state.ccrisApplications} onChange={(e) => update((st) => ({ ...st, ccrisApplications: Math.max(0, Math.min(99, Math.floor(Number(e.target.value.replace(/\D/g, '')) || 0))) }))} className={`${inputClass(false)} mt-1 max-w-[8rem]`} />
        <p className="mt-1 text-sm text-slate-600">{t(bi('Pending and approved applications count. A rejected one is not recorded.', 'Permohonan tertangguh dan diluluskan dikira. Yang ditolak tidak direkodkan.'))}</p>
      </div>
    </div>
  );
}
