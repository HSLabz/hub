export type NavIconKey =
  | 'dashboard'
  | 'editorial'
  | 'calendar'
  | 'rushes'
  | 'gear'
  | 'goals';

export interface NavItem {
  id: 'cockpit' | 'editorial' | 'calendar' | 'rushes' | 'gear' | 'goals';
  label: string;
  shortLabel: string;
  to: string;
  icon: NavIconKey;
  description: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'cockpit',
    label: 'Cockpit',
    shortLabel: 'Cockpit',
    to: '/',
    icon: 'dashboard',
    description: 'Vue d’ensemble du studio et activité du duo',
  },
  {
    id: 'editorial',
    label: 'Pipeline Vidéos',
    shortLabel: 'Vidéos',
    to: '/editorial',
    icon: 'editorial',
    description: 'Idées, scripts, tournage et montage multi-plateformes',
  },
  {
    id: 'calendar',
    label: 'Planning',
    shortLabel: 'Planning',
    to: '/calendar',
    icon: 'calendar',
    description: 'Calendrier éditorial Instagram, TikTok et YouTube',
  },
  {
    id: 'rushes',
    label: 'Tournages & Rushs',
    shortLabel: 'Tournages',
    to: '/rushes',
    icon: 'rushes',
    description: 'Sessions terrain, shot lists et check-list matériel',
  },
  {
    id: 'gear',
    label: 'Matos & Budget',
    shortLabel: 'Matos',
    to: '/gear',
    icon: 'gear',
    description: 'Inventaire studio, achats partagés et balance du duo',
  },
  {
    id: 'goals',
    label: 'Objectifs',
    shortLabel: 'Objectifs',
    to: '/goals',
    icon: 'goals',
    description: 'Jalons de croissance et relevés manuels de métriques',
  },
];

export function isNavItemActive(currentPath: string, itemTo: string): boolean {
  if (itemTo === '/') {
    return currentPath === '/';
  }
  return currentPath === itemTo || currentPath.startsWith(`${itemTo}/`);
}

export function findActiveNavItem(currentPath: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => isNavItemActive(currentPath, item.to));
}
