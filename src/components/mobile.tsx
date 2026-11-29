import { useState } from 'react';
import { bi, useLang } from '../i18n/index.tsx';
import { useApp } from '../state/store.tsx';
import { href, type Route } from '../lib/router.ts';
import { Sidebar, STAGES, useJourneyGuard } from './layout.tsx';
import { HeroCard } from './HeroCard.tsx';

/** Phones: under 768px wide. The layout switches to a top bar, a floating tab bar and a card-style home. */
export const MOBILE_QUERY = '(max-width: 767px)';

type Bi = ReturnType<typeof bi>;

const ICONS: Record<string, string> = {
  home: 'M4 11l8-7 8 7v9H4z',
  compare: 'M4 6h16M4 12h10M4 18h16',
  apply: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  track: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  account: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  ready: 'M5 12l4 4 10-10',
  cost: 'M12 3v18M16 7H10a3 3 0 000 6h4a3 3 0 010 6H8',
  use: 'M3 7h18v12H3zM3 11h18',
  menu: 'M4 7h16M4 12h16M4 17h16',
  chevron: 'M9 6l6 6-6 6',
  guide: 'M12 17v.01M9.5 9a2.5 2.5 0 115 0c0 1.5-2.5 2-2.5 4',
};

function Icon({ name, className = 'h-6 w-6' }: { name: keyof typeof ICONS | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

const Logo = () => (
  <svg viewBox="0 0 24 24" className="h-7 w-7 text-cyan-700" fill="currentColor" aria-hidden="true">
    <path d="M12 1c.6 5.6 5.4 10.4 11 11-5.6.6-10.4 5.4-11 11-.6-5.6-5.4-10.4-11-11C6.6 11.4 11.4 6.6 12 1z" />
  </svg>
);

/** Top bar: menu, logo, language and profile. */
export function MobileHeader({ route }: { route: Route }) {
  const { t } = useLang();
  const { state, patch } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const soft = 'grid min-h-11 min-w-11 place-items-center rounded-2xl bg-white text-[#1c1412] shadow-[0_4px_14px_rgba(20,20,40,0.08)]';
  return (
    <header className="sticky top-0 z-30 bg-[#f1f1f4]/90 px-4 py-3 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" aria-expanded={menuOpen} aria-label={t(bi('Open menu', 'Buka menu'))} className={soft}>
          <Icon name="menu" />
        </button>
        <a href={href('home')} className="flex min-h-11 items-center gap-1.5 text-lg font-extrabold tracking-wide text-[#1c1412]">
          <Logo />
          KAF
        </a>
        <div className="flex items-center gap-2">
          <div role="group" aria-label={t(bi('Language', 'Bahasa'))} className="flex overflow-hidden rounded-2xl bg-white shadow-[0_4px_14px_rgba(20,20,40,0.08)]">
            {(['en', 'ms'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={state.lang === l} onClick={() => patch({ lang: l })} className={`min-h-11 min-w-11 px-2 text-sm font-bold ${state.lang === l ? 'bg-cyan-700 text-white' : 'text-[#1c1412]'}`}>
                {l === 'en' ? 'EN' : 'BM'}
              </button>
            ))}
          </div>
          <a href={href('account')} className={soft} aria-label={state.account ? `${t(bi('Profile', 'Profil'))}: ${state.account.name}` : t(bi('Log in or sign up', 'Log masuk atau daftar'))}>
            <Icon name="account" />
          </a>
        </div>
      </div>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} route={route} />
    </header>
  );
}

/** Floating bottom tab bar with the main action (Apply) in the middle. */
export function MobileTabBar({ route }: { route: Route }) {
  const { t } = useLang();
  const { state } = useApp();
  const guard = useJourneyGuard();
  const apply = route === 'ready' || route === 'cost' || route === 'apply';
  const tab = (to: Route, icon: string, label: Bi, active: boolean, target: Route = to) => (
    <a
      href={href(target)}
      onClick={(e) => guard(to, e)}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold ${active ? 'text-cyan-700' : 'text-slate-700'}`}
    >
      <Icon name={icon} className="h-6 w-6" />
      {t(label)}
    </a>
  );
  return (
    <nav aria-label={t(bi('Main tabs', 'Tab utama'))} className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-5 items-end rounded-[2rem] bg-white px-2 pb-1.5 pt-1.5 shadow-[0_10px_34px_rgba(20,20,40,0.18)]">
      {tab('home', 'home', bi('Home', 'Utama'), route === 'home')}
      {tab('compare', 'compare', bi('Compare', 'Banding'), route === 'compare')}
      <a
        href={href(state.lastStage)}
        aria-current={apply ? 'page' : undefined}
        className="flex flex-col items-center gap-0.5 text-xs font-semibold text-cyan-700"
      >
        <span className="-mt-9 grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[#d9441c] to-[#b83212] text-white shadow-[0_8px_20px_rgba(198,58,20,0.45)] ring-4 ring-white">
          <Icon name="apply" className="h-7 w-7" />
        </span>
        {t(bi('Apply', 'Mohon'))}
      </a>
      {tab('track', 'track', bi('Track', 'Jejak'), route === 'track' || route === 'use')}
      {tab('account', 'account', bi('Profile', 'Profil'), route === 'account')}
    </nav>
  );
}

const HINTS: Record<string, Bi> = {
  ready: bi('Check if you are likely to qualify', 'Semak jika anda mungkin layak'),
  cost: bi('See what it really costs', 'Lihat kos sebenar'),
  apply: bi('About 5 minutes. No payslip needed', 'Kira-kira 5 minit. Tiada slip gaji'),
  track: bi('See where your application is', 'Lihat status permohonan anda'),
  use: bi('Your first 3 months', '3 bulan pertama anda'),
};

/** Home for phones: an orange hero card, two quick actions and the five stages as a list. */
export function MobileHome() {
  const { t } = useLang();
  const { state, update } = useApp();
  const guard = useJourneyGuard();
  const first = state.account?.name.trim().split(/\s+/)[0];
  const tile = 'flex min-h-16 items-center gap-3 rounded-3xl bg-white p-3 text-left font-semibold shadow-[0_6px_18px_rgba(20,20,40,0.07)]';
  const iconBox = 'grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#fff1e8] text-cyan-700';

  return (
    <div className="space-y-6">
      <section aria-labelledby="mh-title" className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#b83212] via-[#c63a14] to-[#d9441c] p-5 text-white shadow-[0_14px_34px_rgba(198,58,20,0.35)]">
        <div aria-hidden="true" className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10" />
        <div aria-hidden="true" className="absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-black/10" />
        <p className="relative text-sm font-semibold text-white/90">{first ? `${t(bi('Hello', 'Hai'))}, ${first}` : t(bi('For first-time cardholders', 'Untuk pemegang kad kali pertama'))}</p>
        <h1 id="mh-title" tabIndex={-1} style={{ textTransform: 'none', letterSpacing: 'normal', fontWeight: 600 }} className="relative mt-1 text-3xl leading-tight">
          {t(bi('Your first card,|made simple.', 'Kad pertama anda,|dipermudahkan.')).split('|').map((l, i) => <span key={i} className="block">{l}</span>)}
        </h1>
        <div aria-hidden="true" className="relative mx-auto my-3 w-44 opacity-95"><HeroCard /></div>
        <a href={href(state.lastStage)} className="relative flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-base font-bold text-[#1c1412]">
          {t(bi('Get started', 'Mulakan'))} <span aria-hidden="true">→</span>
        </a>
        <p className="relative mt-3 text-center text-sm text-white/95">{t(bi('No payslip needed. No hidden fees.', 'Tiada slip gaji. Tiada yuran tersembunyi.'))}</p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <a href={href('compare')} className={tile}>
          <span className={iconBox}><Icon name="compare" /></span>
          {t(bi('Compare cards', 'Banding kad'))}
        </a>
        <a href={href('cost')} onClick={(e) => guard('cost', e)} className={tile}>
          <span className={iconBox}><Icon name="cost" /></span>
          {t(bi('What it costs', 'Kosnya'))}
        </a>
      </div>

      <section aria-labelledby="mh-journey">
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 id="mh-journey" className="text-base font-bold normal-case tracking-normal" style={{ letterSpacing: 'normal' }}>{t(bi('Your journey', 'Perjalanan anda'))}</h2>
          <button type="button" onClick={() => update((s) => ({ ...s, demo: true, walkStep: 0 }))} className="min-h-11 px-2 text-sm font-semibold text-cyan-700 underline">{t(bi('How to use this site', 'Cara guna laman ini'))}</button>
        </div>
        <ol className="space-y-2">
          {STAGES.map((s, i) => {
            const done = state.done[s.key];
            return (
              <li key={s.key}>
                <a href={href(s.route)} onClick={(e) => guard(s.route, e)} className="flex min-h-16 items-center gap-3 rounded-3xl bg-white p-3 shadow-[0_6px_18px_rgba(20,20,40,0.07)]">
                  <span className={iconBox}><Icon name={s.key} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{i + 1}. {t(s.label)}</span>
                    <span className="block text-sm text-slate-600">{t(HINTS[s.key])}</span>
                  </span>
                  {done ? (
                    <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900">{t(bi('Done', 'Siap'))}</span>
                  ) : (
                    <span className="shrink-0 text-slate-500"><Icon name="chevron" className="h-5 w-5" /></span>
                  )}
                </a>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <a href={href('learn')} className={tile}>
          <span className={iconBox}><Icon name="guide" /></span>
          {t(bi('Learn', 'Belajar'))}
        </a>
        <a href={href('trust')} className={tile}>
          <span className={iconBox}><Icon name="ready" /></span>
          {t(bi('Trust and data', 'Kepercayaan'))}
        </a>
      </div>
    </div>
  );
}
