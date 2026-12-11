# Design System : The Social Manager

## 1. Direction Visuelle
- **Ambiance** : Éditorial Sportif Épuré — sobre, monochrome et haute lisibilité (1 seule couleur d'accent forte + neutres chauds + statuts sémantiques discrets uniquement quand une action ou attention est requise).
- **Mode** : Light par défaut (cookie `sm_theme = 'light'`), avec toggle Light & Dark (`html.dark`).
- **Cible prioritaire** : Responsive équilibré (`AppTopNav` unique ~60px sur Desktop `md+` ; `AppMobileNav` compacte sur Mobile `< md`).

## 2. Palette de Couleurs (1 Accent Unique + Neutres)
### Light Mode (Par défaut)
- **Primary (Accent unique)** : `#D9261C` (CTA, navigation active, barres de progression)
- **Primary Hover** : `#B91C1C`
- **Background** : `#F7F7F5`
- **Surface / Card** : `#FFFFFF`
- **Surface Elevated** : `#F1F0EC`
- **Text Primary** : `#141414`
- **Text Muted** : `#6B6862`
- **Border** : `#E4E2DD`

### Dark Mode (Toggle)
- **Primary (Accent unique)** : `#EF4444`
- **Primary Hover** : `#DC2626`
- **Background** : `#0D0F14`
- **Surface / Card** : `#151821`
- **Surface Elevated** : `#1E222D`
- **Text Primary** : `#F4F5F7`
- **Text Muted** : `#939AA8`
- **Border** : `#2A2F3D`

### Sémantique (strictement réservée aux statuts & alertes)
- **Success** : `#16A34A` / `#22C55E` (Prêt, Publié, Tourné, Terminé, Possédé, 100%)
- **Warning** : `#D97706` / `#F59E0B` (Attention, Manque, À refaire, Relevé > 7j)
- **Error** : `#DC2626` / `#EF4444` (Erreur, Suppression, Annulé)
- **Badges Plateformes** : surface neutre uniforme (`bg-surface-elevated border-border text-text-primary`) avec simple point indicateur discret (`dot`).

## 3. Typographie
- **Titres** : `Plus Jakarta Sans` (poids 600–700, tracking `-0.02em`)
- **Corps** : `Inter` (poids 400–500)
- **Chiffres / Budgets / KPIs** : `JetBrains Mono` avec `font-variant-numeric: tabular-nums`.

## 4. Librairie UI & Styling
- **Framework CSS / Lib** : Tailwind CSS + composants UI maison (`AppButton`, `AppCard`, `AppBadge`, `AppModal`, `AppEmptyState`, `AppErrorState`, `AppSkeleton`) + `lucide-vue-next`.
- **Conventions** : 4 états (`Loading`, `Empty`, `Error`, `Success`), validation Zod sous chaque champ, `aria-label` sur boutons icônes, fermeture modale par `Escape`.
