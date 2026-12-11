import { describe, expect, it } from 'vitest';
import {
  NAV_ITEMS,
  findActiveNavItem,
  isNavItemActive,
} from '../../utils/navigation';

describe('Front-End utils/navigation', () => {
  it('définit exactement les 6 entrées SPEC du Shell Desktop & Mobile', () => {
    // Assert
    expect(NAV_ITEMS).toHaveLength(6);
    expect(
      NAV_ITEMS.map((item) => ({
        id: item.id,
        label: item.label,
        to: item.to,
      })),
    ).toEqual([
      { id: 'cockpit', label: 'Cockpit', to: '/' },
      { id: 'editorial', label: 'Pipeline Vidéos', to: '/editorial' },
      { id: 'calendar', label: 'Planning', to: '/calendar' },
      { id: 'rushes', label: 'Tournages & Rushs', to: '/rushes' },
      { id: 'gear', label: 'Matos & Budget', to: '/gear' },
      { id: 'goals', label: 'Objectifs', to: '/goals' },
    ]);

    const ids = new Set(NAV_ITEMS.map((item) => item.id));
    const paths = new Set(NAV_ITEMS.map((item) => item.to));
    expect(ids.size).toBe(6);
    expect(paths.size).toBe(6);

    for (const item of NAV_ITEMS) {
      expect(item.shortLabel.trim().length).toBeGreaterThan(0);
      expect(item.description.trim().length).toBeGreaterThan(0);
    }

    expect(NAV_ITEMS.map((item) => item.shortLabel)).toEqual([
      'Cockpit',
      'Vidéos',
      'Planning',
      'Tournages',
      'Matos',
      'Objectifs',
    ]);
  });

  describe('isNavItemActive', () => {
    it('active "/" uniquement sur la racine exacte et jamais sur les autres modules', () => {
      // Act & Assert
      expect(isNavItemActive('/', '/')).toBe(true);
      expect(isNavItemActive('/editorial', '/')).toBe(false);
      expect(isNavItemActive('/login', '/')).toBe(false);
      expect(isNavItemActive('/goals', '/')).toBe(false);
    });

    it('active un module sur sa route exacte ou ses sous-routes sans faux positifs par préfixe', () => {
      // Act & Assert
      expect(isNavItemActive('/editorial', '/editorial')).toBe(true);
      expect(isNavItemActive('/editorial/123', '/editorial')).toBe(true);
      expect(isNavItemActive('/editorial-archive', '/editorial')).toBe(false);
      expect(isNavItemActive('/rushes/session-piste', '/rushes')).toBe(true);
    });
  });

  describe('findActiveNavItem', () => {
    it('retrouve l’entrée active pour chacune des 6 routes et leurs sous-chemins', () => {
      // Act & Assert
      expect(findActiveNavItem('/')?.id).toBe('cockpit');
      expect(findActiveNavItem('/editorial')?.id).toBe('editorial');
      expect(findActiveNavItem('/editorial/video-42')?.id).toBe('editorial');
      expect(findActiveNavItem('/calendar')?.id).toBe('calendar');
      expect(findActiveNavItem('/rushes')?.id).toBe('rushes');
      expect(findActiveNavItem('/gear')?.id).toBe('gear');
      expect(findActiveNavItem('/goals')?.id).toBe('goals');
    });

    it('retourne undefined pour /login, /settings (hors bottom bar) ou une route hors navigation', () => {
      // Act & Assert
      expect(findActiveNavItem('/login')).toBeUndefined();
      expect(findActiveNavItem('/settings')).toBeUndefined();
      expect(findActiveNavItem('/unknown')).toBeUndefined();
      expect(isNavItemActive('/settings', '/settings')).toBe(true);
    });
  });
});
