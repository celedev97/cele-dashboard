# cele-dashboard

Mini-dashboard Electron: task Jira in sospeso, Toggl di oggi, stato PR (via `gh`).

Stack: electron-vite + Svelte 5 + TypeScript.

## Setup
1. `npm install`
2. Copia `.env.example` in `.env` e compila (Jira, Toggl). `gh auth login` gia' fatto.
3. `npm run dev` (hot reload) oppure `launch.ps1` (build se serve + avvio).

## Struttura
- `src/main/services/` - un file per sorgente (jira, toggl, github), fetch nel main process (i token non arrivano mai al renderer)
- `src/main/index.ts` - finestra + handler IPC (ogni sezione torna `{ok,data}|{ok:false,error}`, un errore non blocca le altre)
- `src/preload/` - bridge `window.api`
- `src/shared/types.ts` - tipi condivisi main/renderer
- `src/renderer/src/components/` - un pannello per sorgente + `Panel.svelte` generico

Aggiungere una sorgente: service in main, handler IPC, voce in preload/types, pannello Svelte.

## Release e aggiornamenti
- La versione e' quella di `package.json` (semver). Per pubblicare: `npm run release:patch` (oppure `:minor` / `:major`) crea il commit di versione e il tag `vX.Y.Z`, poi `git push --follow-tags`.
- Il push del tag fa partire `.github/workflows/release.yml`: typecheck, build con electron-builder su Windows (installer NSIS per utente), macOS (dmg x64 e arm64) e Linux (deb), poi una release GitHub con gli installer. La versione dell'app e' presa dal tag.
- Build locale: `npm run dist` (installer in `dist/`) o `npm run dist:dir` (solo cartella, per provare).
- L'app controlla l'ultima release all'avvio (disattivabile in Impostazioni > Info) e propone di installarla: scarica l'installer giusto per il sistema, lo esegue e si riavvia. "Salta questa versione" la nasconde finche' non ne esce una nuova. Le build di sviluppo non controllano.
- Gli installer non sono firmati: Windows SmartScreen e macOS Gatekeeper possono avvisare al primo avvio.
- I dati (impostazioni, credenziali) stanno in `%APPDATA%\cele-work` e non vengono toccati dagli aggiornamenti. Le credenziali si inseriscono in Impostazioni > Moduli (il `.env` e' solo un ripiego).
