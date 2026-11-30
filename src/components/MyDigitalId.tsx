import { useEffect, useState } from 'react';
import { bi, useLang } from '../i18n/index.tsx';
import type { Identity } from '../state/types.ts';
import { verifyMyDigitalId } from '../lib/mockApi.ts';
import { useDialog } from '../lib/useDialog.ts';
import { Button, Spinner } from './ui.tsx';

const SHARED = [
  bi('Full name', 'Nama penuh'),
  bi('IC number (masked sample)', 'Nombor IC (sampel bertopeng)'),
  bi('Date of birth', 'Tarikh lahir'),
  bi('Home address', 'Alamat rumah'),
  bi('Proof that your face matched your MyKad', 'Bukti wajah anda sepadan dengan MyKad'),
];
const NOT_SHARED = [
  bi('Your income or bank details', 'Pendapatan atau butiran bank anda'),
  bi('Your PIN or password', 'PIN atau kata laluan anda'),
  bi('Anything about your other apps', 'Apa-apa tentang aplikasi anda yang lain'),
];

type Phase = 'consent' | 'working' | 'done' | 'failed';

/** A pretend MyDigital ID approval screen. Not the real app, and nothing is sent anywhere. */
function MyDigitalIdDialog({ onClose, onVerified }: { onClose: () => void; onVerified: (id: Identity) => void }) {
  const { t } = useLang();
  const ref = useDialog<HTMLDivElement>(true, onClose);
  const [phase, setPhase] = useState<Phase>('consent');
  const [identity, setIdentity] = useState<Identity | null>(null);

  async function approve() {
    setPhase('working');
    try {
      setIdentity(await verifyMyDigitalId());
      setPhase('done');
    } catch {
      setPhase('failed');
    }
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/50 p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="mdid-h" tabIndex={-1} className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white shadow-xl">
        <div className="flex items-center gap-3 rounded-t-3xl bg-indigo-900 px-5 py-4 text-white">
          <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 text-xl">🔐</span>
          <div>
            <p className="text-lg font-extrabold">MyDigital ID</p>
            <p className="text-xs opacity-90">{t(bi('Prototype mock-up, not the real app', 'Olok-olok prototaip, bukan aplikasi sebenar'))}</p>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {phase === 'consent' && (
            <>
              <h2 id="mdid-h" className="text-xl font-extrabold">{t(bi('KAF First Card wants to confirm who you are', 'KAF First Card mahu mengesahkan siapa anda'))}</h2>
              <div>
                <p className="mb-1 text-sm font-bold text-emerald-800">{t(bi('Will be shared', 'Akan dikongsi'))}</p>
                <ul className="space-y-1">
                  {SHARED.map((s) => <li key={s.en} className="flex gap-2 text-base"><span aria-hidden="true" className="text-emerald-700">✓</span>{t(s)}</li>)}
                </ul>
              </div>
              <div>
                <p className="mb-1 text-sm font-bold text-rose-800">{t(bi('Will not be shared', 'Tidak akan dikongsi'))}</p>
                <ul className="space-y-1">
                  {NOT_SHARED.map((s) => <li key={s.en} className="flex gap-2 text-base"><span aria-hidden="true" className="text-rose-700">✕</span>{t(s)}</li>)}
                </ul>
              </div>
              <p className="text-sm text-slate-600">{t(bi('In this prototype the approval is simulated and fills in a fake sample person.', 'Dalam prototaip ini kelulusan disimulasikan dan mengisi seorang individu sampel palsu.'))}</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button data-autofocus variant="secondary" onClick={onClose}>{t(bi('Cancel', 'Batal'))}</Button>
                <Button onClick={() => void approve()}>{t(bi('Approve with face or PIN (simulated)', 'Lulus dengan wajah atau PIN (simulasi)'))}</Button>
              </div>
            </>
          )}

          {phase === 'working' && (
            <div className="py-6 text-center" aria-live="polite">
              <h2 id="mdid-h" className="sr-only">{t(bi('Checking with MyDigital ID', 'Menyemak dengan MyDigital ID'))}</h2>
              <Spinner label={t(bi('Checking with MyDigital ID…', 'Menyemak dengan MyDigital ID…'))} />
            </div>
          )}

          {phase === 'done' && identity && (
            <>
              <h2 id="mdid-h" className="text-xl font-extrabold">✓ {t(bi('You are verified', 'Anda telah disahkan'))}</h2>
              <p className="text-base text-slate-700">{t(bi('We filled in your identity. You do not need to scan your MyKad or take a selfie.', 'Kami telah mengisi identiti anda. Anda tidak perlu mengimbas MyKad atau mengambil swafoto.'))}</p>
              <div className="flex justify-end">
                <Button data-autofocus onClick={() => onVerified(identity)}>{t(bi('Continue', 'Teruskan'))}</Button>
              </div>
            </>
          )}

          {phase === 'failed' && (
            <>
              <h2 id="mdid-h" className="text-xl font-extrabold">{t(bi('We could not reach MyDigital ID', 'Kami tidak dapat menghubungi MyDigital ID'))}</h2>
              <p className="text-base text-slate-700">{t(bi('Try again, or use your MyKad and a selfie instead.', 'Cuba lagi, atau guna MyKad dan swafoto anda.'))}</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button data-autofocus variant="secondary" onClick={onClose}>{t(bi('Close', 'Tutup'))}</Button>
                <Button onClick={() => setPhase('consent')}>{t(bi('Try again', 'Cuba lagi'))}</Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Button that opens the MyDigital ID mock-up and reports the verified identity. */
export function MyDigitalIdButton({ onVerified, variant = 'primary', className = '' }: { onVerified: (id: Identity) => void; variant?: 'primary' | 'secondary'; className?: string }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  useEffect(() => () => setOpen(false), []);
  return (
    <>
      <Button variant={variant} className={className} onClick={() => setOpen(true)}>
        🔐 {t(bi('Verify with MyDigital ID (simulated)', 'Sahkan dengan MyDigital ID (simulasi)'))}
      </Button>
      {open && <MyDigitalIdDialog onClose={() => setOpen(false)} onVerified={(id) => { setOpen(false); onVerified(id); }} />}
    </>
  );
}
