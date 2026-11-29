import { useState } from 'react';
import { bi, useLang } from '../i18n/index.tsx';
import { newId } from '../lib/usage.ts';
import { CCRIS_TYPES, validateAccount, toAccount, type AccountInput } from '../lib/ccris.ts';
import { PdfReadError, parseCcrisLines, readPdfLines, type ReadError } from '../lib/ccrisPdf.ts';
import type { CcrisAccount, CcrisType } from '../state/types.ts';
import { Button, Callout, Spinner, inputClass } from './ui.tsx';

interface Row extends AccountInput { include: boolean; source: string[] }

const MESSAGES: Record<ReadError, ReturnType<typeof bi>> = {
  'password-needed': bi('This PDF is password protected. Type its password below.', 'PDF ini dilindungi kata laluan. Taip kata laluannya di bawah.'),
  'wrong-password': bi('That password did not open the PDF. Check it and try again.', 'Kata laluan itu tidak membuka PDF. Semak dan cuba lagi.'),
  'unreadable': bi('We could not open this file. Download the report from eCCRIS again and try once more.', 'Kami tidak dapat membuka fail ini. Muat turun laporan dari eCCRIS semula dan cuba sekali lagi.'),
  'no-text': bi('This PDF has no readable text (it may be a scan or a photo). Type the facilities in below instead.', 'PDF ini tiada teks yang boleh dibaca (mungkin imbasan atau gambar). Taip kemudahan di bawah sebaliknya.'),
  'not-pdf': bi('That is not a PDF file. Please choose the PDF you downloaded from eCCRIS.', 'Itu bukan fail PDF. Sila pilih PDF yang anda muat turun daripada eCCRIS.'),
};

const fmt = (n: number | null) => (n === null ? '' : String(n));

/** Reads a CCRIS PDF in the browser. The file and password never leave the device and are not stored. */
export function CcrisUpload({ onAdd }: { onAdd: (accounts: CcrisAccount[]) => void }) {
  const { t } = useLang();
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReadError | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  // Changing the key gives a fresh file box, so it does not keep showing a file we have let go of.
  const [pickerKey, setPickerKey] = useState(0);

  async function read() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setRows(null);
    try {
      const data = await file.arrayBuffer();
      const got = await readPdfLines(data, password || undefined);
      setLines(got);
      const drafts = parseCcrisLines(got);
      setRows(drafts.map((d) => ({
        include: true,
        source: d.source,
        lender: d.lender,
        type: d.type,
        limit: fmt(d.limit),
        outstanding: fmt(d.outstanding),
        monthly: fmt(d.monthly ?? 0),
        lateMonths: String(d.lateMonths),
      })));
      setPassword('');
    } catch (e) {
      setError(e instanceof PdfReadError ? e.kind : 'unreadable');
    } finally {
      setBusy(false);
    }
  }

  const patch = (i: number, p: Partial<Row>) => setRows((rs) => (rs ? rs.map((r, k) => (k === i ? { ...r, ...p } : r)) : rs));
  const problems = rows ? rows.map((r) => (r.include ? validateAccount(r) : {})) : [];
  const chosen = rows ? rows.filter((r) => r.include).length : 0;
  const canAdd = rows !== null && chosen > 0 && problems.every((p) => Object.keys(p).length === 0);

  function addAll() {
    if (!rows || !canAdd) return;
    onAdd(rows.filter((r) => r.include).map((r) => toAccount(r, newId('cc'))));
    setRows(null);
    setFile(null);
    setLines([]);
    setPickerKey((k) => k + 1);
  }

  return (
    <section aria-label={t(bi('Upload your CCRIS PDF', 'Muat naik PDF CCRIS anda'))} className="space-y-4 rounded-2xl bg-white/60 p-4">
      <div>
        <h3 className="text-lg font-bold">{t(bi('Upload your CCRIS PDF', 'Muat naik PDF CCRIS anda'))}</h3>
        <p className="text-base text-slate-700">{t(bi('The file is read in your browser. It is not sent anywhere, and we do not keep the file or its password.', 'Fail dibaca dalam pelayar anda. Ia tidak dihantar ke mana-mana, dan kami tidak menyimpan fail atau kata laluannya.'))}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ccris-file" className="block text-lg font-semibold">{t(bi('PDF file', 'Fail PDF'))}</label>
          <input
            key={pickerKey}
            id="ccris-file"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); setRows(null); }}
            className="mt-1 block w-full min-h-12 rounded-xl border-2 border-slate-400 bg-white p-2 text-base file:mr-3 file:min-h-9 file:rounded-full file:border-0 file:bg-cyan-700 file:px-4 file:font-semibold file:text-white"
          />
        </div>
        <div>
          <label htmlFor="ccris-pw" className="block text-lg font-semibold">{t(bi('PDF password', 'Kata laluan PDF'))}</label>
          <input id="ccris-pw" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="ccris-pw-hint" className={`${inputClass(false)} mt-1`} />
          <p id="ccris-pw-hint" className="mt-1 text-sm text-slate-600">{t(bi('Usually the date you downloaded it, then the first 3 letters of your eCCRIS user ID. For example 21Aug2026Nur. Leave blank if it opens without one.', 'Biasanya tarikh anda memuat turun, kemudian 3 huruf pertama ID pengguna eCCRIS anda. Contohnya 21Aug2026Nur. Biarkan kosong jika ia terbuka tanpa kata laluan.'))}</p>
        </div>
      </div>

      <Button onClick={() => void read()} disabled={!file || busy}>
        {busy ? <Spinner label={t(bi('Reading…', 'Membaca…'))} /> : t(bi('Read my report', 'Baca laporan saya'))}
      </Button>

      {error && <Callout tone={error === 'password-needed' || error === 'wrong-password' ? 'warn' : 'bad'}>{t(MESSAGES[error])}</Callout>}

      {rows !== null && rows.length === 0 && (
        <Callout tone="warn" title={t(bi('We could not find any facilities', 'Kami tidak menjumpai sebarang kemudahan'))}>
          {t(bi('The PDF opened, but we could not pick out loans or cards from it. Type them in below. You can open "What we read" to see the text we found.', 'PDF berjaya dibuka, tetapi kami tidak dapat mengenal pasti pinjaman atau kad daripadanya. Taip di bawah. Anda boleh buka "Apa yang kami baca" untuk melihat teks yang kami jumpa.'))}
        </Callout>
      )}

      {rows !== null && rows.length > 0 && (
        <div className="space-y-4">
          <Callout tone="warn" title={t(bi('This is a draft. Please check every number against your report.', 'Ini draf. Sila semak setiap nombor dengan laporan anda.'))}>
            {t(bi('We guess from the labels in the PDF, and a guess can be wrong. Fix anything that is off, untick what is not a real facility, then add them.', 'Kami meneka daripada label dalam PDF, dan tekaan boleh salah. Betulkan apa yang tidak tepat, nyahtanda yang bukan kemudahan sebenar, kemudian tambah.'))}
          </Callout>
          <ul className="space-y-4">
            {rows.map((r, i) => {
              const e = problems[i] as ReturnType<typeof validateAccount>;
              return (
                <li key={i} className={`rounded-2xl border p-3 ${r.include ? 'border-cyan-700/40 bg-white' : 'border-slate-300 bg-slate-100 opacity-70'}`}>
                  <label className="flex min-h-11 items-center gap-3 font-semibold">
                    <input type="checkbox" checked={r.include} onChange={(ev) => patch(i, { include: ev.target.checked })} className="h-6 w-6 accent-cyan-700" />
                    {t(bi(`Facility ${i + 1}`, `Kemudahan ${i + 1}`))}
                  </label>
                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor={`u-l-${i}`} className="block text-sm font-semibold">{t(bi('Bank or lender', 'Bank atau pemberi pinjaman'))}</label>
                      <input id={`u-l-${i}`} value={r.lender} aria-invalid={!!e.lender} onChange={(ev) => patch(i, { lender: ev.target.value })} className={inputClass(!!e.lender)} />
                      {e.lender && <p role="alert" className="text-sm font-semibold text-rose-700">{t(e.lender)}</p>}
                    </div>
                    <div>
                      <label htmlFor={`u-t-${i}`} className="block text-sm font-semibold">{t(bi('Type', 'Jenis'))}</label>
                      <select id={`u-t-${i}`} value={r.type} onChange={(ev) => patch(i, { type: ev.target.value as CcrisType })} className={inputClass(false)}>
                        {CCRIS_TYPES.map((x) => <option key={x.key} value={x.key}>{t(x.label)}</option>)}
                      </select>
                    </div>
                    {([['limit', bi('Limit (RM)', 'Had (RM)')], ['outstanding', bi('Outstanding (RM)', 'Tertunggak (RM)')], ['monthly', bi('Monthly (RM)', 'Sebulan (RM)')], ['lateMonths', bi('Late months', 'Bulan lewat')]] as const).map(([k, label]) => (
                      <div key={k}>
                        <label htmlFor={`u-${k}-${i}`} className="block text-sm font-semibold">{t(label)}</label>
                        <input id={`u-${k}-${i}`} inputMode="decimal" value={r[k]} aria-invalid={!!e[k]} onChange={(ev) => patch(i, { [k]: ev.target.value })} className={inputClass(!!e[k])} />
                        {e[k] && <p role="alert" className="text-sm font-semibold text-rose-700">{t(e[k]!)}</p>}
                      </div>
                    ))}
                  </div>
                  <details className="mt-2 text-sm text-slate-700">
                    <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t(bi('Where this came from', 'Dari mana ini datang'))}</summary>
                    <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-100 p-2 text-xs">{r.source.join('\n')}</pre>
                  </details>
                </li>
              );
            })}
          </ul>
          <Button onClick={addAll} disabled={!canAdd}>{t(bi(`Add ${chosen} to my summary`, `Tambah ${chosen} ke ringkasan saya`))}</Button>
        </div>
      )}

      {lines.length > 0 && (
        <details className="text-sm text-slate-700">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t(bi('What we read from the PDF', 'Apa yang kami baca daripada PDF'))}</summary>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-100 p-2 text-xs">{lines.join('\n')}</pre>
        </details>
      )}
    </section>
  );
}