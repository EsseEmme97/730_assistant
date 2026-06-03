% Rag 730 — Guida al progetto

Questa guida descrive in modo esaustivo come installare, configurare, eseguire e sviluppare il progetto. Contiene istruzioni passo-passo, panoramica dell'architettura, endpoint disponibili e suggerimenti per il troubleshooting.

**Prerequisiti**
- Node runtime alternativo: `bun` (il progetto è pensato per essere eseguito con `bun`).
- `ollama` CLI installata e funzionante (serve per i modelli locali).
- `ripgrep` (`rg`) installato per le funzionalità di ricerca nei documenti.

Se non hai `bun` installato: segui le istruzioni ufficiali su https://bun.sh
Per `ollama` e `ripgrep` vedi le rispettive pagine di download (il progetto verifica la loro presenza a runtime).

## Installazione (locale)

1. Clona il repository.
2. Dalla radice del progetto esegui:

```bash
bun install
```

3. Assicurati che `ollama` sia installato e che esista almeno un modello scaricato. Un esempio di comando per scaricare un modello:

```bash
ollama pull llama3.2:3b
```

4. Verifica che `rg` (ripgrep) sia disponibile nel PATH:

```bash
rg --version
```

## Avvio

Per avviare il server in sviluppo:

```bash
bun start
```

Il server viene avviato su `http://localhost:3000` (porta configurata in `server.ts`).

## Endpoints API

Gli endpoint esposti dal server (visti in `server.ts`):

- `GET /` — pagina frontend (`frontend/index.html`).
- `GET|POST /api/config` — ottenere o salvare la configurazione di Ollama (controller: `controllers/ollamaConfigurationController.ts`).
- `POST /api/chatbot` — invia un messaggio al chatbot; body JSON: `{ "message": string, "history"?: Array }` (controller: `controllers/chatbotController.ts`).
- `GET /api/version` — verifica lo stato di installazione di `ollama`.
- `GET /api/models` — restituisce i modelli installati in Ollama.
- `GET /api/providers` — controllo delle dipendenze di sistema (`ollama`, `ripgrep`).

Esempi rapidi:

Verificare provider:
```bash
curl http://localhost:3000/api/providers
```

Ottenere modelli installati:
```bash
curl http://localhost:3000/api/models
```

Configurare il modello (POST):
```bash
curl -X POST http://localhost:3000/api/config \
	-H "Content-Type: application/json" \
	-d '{"model":"llama3.2:3b"}'
```

Invocare il chatbot:
```bash
curl -X POST http://localhost:3000/api/chatbot \
	-H "Content-Type: application/json" \
	-d '{"message":"Ciao, come funziona il modello 730?"}'
```

## Architettura e flusso principale

- `server.ts`: entrypoint che registra le route e serve `frontend/index.html`.
- `index.ts`: logica principale del motore conversazionale. Si integra con `ollama` (SDK) e definisce la gestione degli "assistant messages", il fallback del modello e la chiamata agli strumenti.
- `controllers/ollamaConfigurationController.ts`: gestisce la configurazione persistente del modello (DB SQLite), controlla la presenza di `ollama` e `ripgrep`, elenca i modelli installati e salva la configurazione scelta.
- `controllers/chatbotController.ts`: riceve richieste dal frontend e invoca `chatWithAgent` (esportato da `index.ts`).
- `tools/`: raccolta di helper per leggere file, costruire l'indice e cercare all'interno dei documenti (`getIndex.ts`, `readFile.ts`, `searchThroughFile.ts`, `tools.ts`). Questi strumenti sono esposti come tool per `ollama`.
- `data/`: contiene il database SQLite (`db.sqlite` creato a runtime) e lo script SQL di inizializzazione `initDatabase.sql`. Contiene anche l'indice e i documenti (`pages/`).
- `frontend/`: singola pagina statica `index.html` e risorse collegate per l'interfaccia utente.

## Database

Il progetto usa `bun:sqlite` per un database SQLite locale in `./data/db.sqlite`.
Al primo avvio, se non esiste una configurazione, il controller cerca `data/initDatabase.sql` e lo esegue per creare la tabella `ollama_configuration`.

Se hai problemi con il DB, puoi rigenerarlo cancellando `data/db.sqlite` e riavviando il server (verifica prima il contenuto di `data/initDatabase.sql`).

## Strumenti e integrazione con Ollama

- Il codice utilizza la CLI `ollama` tramite `bun` shell-commands (`$` importato da `bun`).
- Vengono invocate operazioni come `ollama --version`, `ollama list` e `ollama pull` dal codice per rilevare lo stato.
- I "tool" esposti al motore conversazionale consentono all'assistente di leggere l'indice, cercare nel documento e leggere file, fino a un massimo di step (`maxToolSteps`) configurato in `index.ts`.

## Sviluppo e debug

- Cambiamenti a codice TypeScript: `bun start` ricarica automaticamente a runtime (comportamento di Bun dev server). Se non vedi le modifiche, riavvia `bun start`.
- Log principali: console standard (server prints) e risposte JSON degli endpoint API.
- Se `POST /api/config` fallisce controlla che `ollama` sia installato e che esista almeno un modello installato (vedi `ollama list`).

## Troubleshooting comune

- Errore: "Ollama non risulta installato"
	- Verificare che `ollama` sia nel `PATH` e che `ollama --version` funzioni.

- Errore: "ripgrep non risulta installato"
	- Installa `ripgrep` o assicurati che `rg` sia disponibile (`sudo apt install ripgrep` o equivalente).

- Nessun modello disponibile
	- Esegui: `ollama pull <model>` (es. `ollama pull llama3.2:3b`). Poi riavvia il server o richiama `GET /api/models`.

- Problemi con il DB
	- Controlla che `data/initDatabase.sql` esista e sia leggibile. Puoi cancellare `data/db.sqlite` e lasciare che il controller lo ricrei eseguendo lo script SQL.

## Sicurezza

- Questo progetto è pensato per esecuzione locale con modelli Ollama in esecuzione sulla stessa macchina.


## File importanti (panoramica)
- `server.ts` — registra le route e avvia il server.
- `index.ts` — logica centrale del chatbot, integrazione con Ollama e tools.
- `controllers/ollamaConfigurationController.ts` — gestione configurazione e controlli dei provider.
- `controllers/chatbotController.ts` — endpoint `/api/chatbot`.
- `data/initDatabase.sql` — script di inizializzazione DB.
- `frontend/index.html` — interfaccia utente.
- `tools/*` — helper per ricerca e lettura dei documenti.

## Domande frequenti (FAQ)

- "Posso usare un servizio LLM remoto invece di Ollama?"
	- Il codice è strettamente pensato per l'integrazione locale tramite `ollama`. Per usare un LLM remoto è necessario adattare `index.ts` e la parte che chiama `ollama.chat`.

- "Devo installare dipendenze npm/pnpm?"
	- No: il progetto usa `bun` per la gestione delle dipendenze. Usa `bun install`.

## Contribuire

- Apri una branch, crea una PR e descrivi il cambiamento.
- Mantieni le modifiche mirate e documenta eventuali nuove variabili di configurazione.




