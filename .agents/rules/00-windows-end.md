---
trigger: always_on
---
# Environnement Système : Windows (PowerShell)
- Tu tournes sur Windows. Utilise EXCLUSIVEMENT la syntaxe **PowerShell** dans `run_command`.
- Pour chaîner des commandes dans un seul appel, utilise `;` (ou `if ($?) { ... }`) au lieu de `&&` si le shell est PowerShell 5.1.
- N'utilise jamais `grep`, `cat`, `head`, `tail` ou `rm -rf` dans le terminal : utilise les outils natifs d'Antigravity (`grep_search`, `view_file`, `find_by_name`).
- Pour exécuter des wrappers de build, utilise `.\mvnw.cmd` (pas `./mvnw`) ou `npm.cmd` / `npx.cmd`.