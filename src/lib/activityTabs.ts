import { bi } from '../i18n/index.tsx';
import type { ActivityTab } from '../components/ProfileOverview.tsx';

/** The pages under "My activity" in the profile. The same list feeds the profile page and the sidebar. */
export const ACTIVITY_TABS: { key: ActivityTab; label: ReturnType<typeof bi>; icon: string }[] = [
  { key: 'all', label: bi('All activity', 'Semua aktiviti'), icon: 'M4 6h16M4 12h16M4 18h16' },
  { key: 'payments', label: bi('Spending and payments', 'Perbelanjaan dan bayaran'), icon: 'M3 7h18v12H3zM3 11h18' },
  { key: 'application', label: bi('Application', 'Permohonan'), icon: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7' },
  { key: 'score', label: bi('Credit score', 'Skor kredit'), icon: 'M4 18l5-6 4 3 7-9' },
  { key: 'ccris', label: bi('CCRIS summary', 'Ringkasan CCRIS'), icon: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5' },
];

export const isActivityTab = (v: string): v is ActivityTab => ACTIVITY_TABS.some((x) => x.key === v);

/** Link to one activity page inside the profile, for example #/account/payments. */
export const activityHref = (tab: ActivityTab) => `#/account/${tab}`;
