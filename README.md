# cele_work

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
