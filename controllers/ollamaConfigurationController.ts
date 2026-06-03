import { $, type BunRequest } from "bun";
import Database from "bun:sqlite";
const db = new Database("./data/db.sqlite");

const initSqlPath = "./data/initDatabase.sql";


db.exec(`
CREATE TABLE IF NOT EXISTS ollama_configuration (
  id INTEGER PRIMARY KEY,
  model TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  is_configured INTEGER DEFAULT 1
);
`);

type OllamaStatus = {
  installed: boolean;
  version: string | null;
  message: string | null;
  ollamaUrl: string;
};

type ProviderStatus = {
	id: "ollama" | "ripgrep";
	label: string;
	installed: boolean;
	version: string | null;
	message: string | null;
	installUrl: string | null;
};

class ollamaConfigurationController {
	private static readonly ollamaUrl = "https://ollama.com/download";
	private static readonly ripgrepUrl = "https://github.com/BurntSushi/ripgrep#installation";

	private static async initializeDatabaseFromFile(): Promise<void> {
		const sqlFile = Bun.file(initSqlPath);
		const exists = await sqlFile.exists();
		if (!exists) {
			throw new Error(`File SQL di inizializzazione non trovato: ${initSqlPath}`);
		}

		const sql = (await sqlFile.text()).trim();
		if (!sql) {
			throw new Error("Il file SQL di inizializzazione e' vuoto");
		}

		db.exec(sql);
	}

	private static parseModels(rawOutput: string): string[] {
		return rawOutput
			.split("\n")
			.slice(1)
			.map((line) => line.trim().split(/\s+/)[0])
			.filter((model): model is string => Boolean(model));
	}

	private static async getOllamaStatus(): Promise<OllamaStatus> {
		try {
			const versionOutput = (await $`ollama --version`.text()).trim();
			const version = versionOutput.split(" ").at(-1) ?? null;

			return {
				installed: true,
				version,
				message: null,
				ollamaUrl: ollamaConfigurationController.ollamaUrl,
			};
		} catch {
			return {
				installed: false,
				version: null,
				message: "Ollama non risulta installato. Installa Ollama e riprova.",
				ollamaUrl: ollamaConfigurationController.ollamaUrl,
			};
		}
	}

	private static async getRipgrepStatus(): Promise<ProviderStatus> {
		try {
			const versionOutput = (await $`rg --version`.text()).trim();
			const versionLine = versionOutput.split("\n")[0]?.trim() ?? "";
			const version = versionLine.split(" ").at(-1) ?? null;

			return {
				id: "ripgrep",
				label: "ripgrep",
				installed: true,
				version,
				message: null,
				installUrl: ollamaConfigurationController.ripgrepUrl,
			};
		} catch {
			return {
				id: "ripgrep",
				label: "ripgrep",
				installed: false,
				version: null,
				message: "ripgrep non risulta installato. Installa 'rg' per usare la ricerca nei documenti.",
				installUrl: ollamaConfigurationController.ripgrepUrl,
			};
		}
	}

	public static async checkSystemProviders(): Promise<Response> {
		const [ollamaStatus, ripgrepStatus] = await Promise.all([
			ollamaConfigurationController.getOllamaStatus(),
			ollamaConfigurationController.getRipgrepStatus(),
		]);

		const providers: ProviderStatus[] = [
			{
				id: "ollama",
				label: "Ollama",
				installed: ollamaStatus.installed,
				version: ollamaStatus.version,
				message: ollamaStatus.message,
				installUrl: ollamaStatus.ollamaUrl,
			},
			ripgrepStatus,
		];

		const missingProviders = providers.filter((provider) => !provider.installed);
		const allInstalled = missingProviders.length === 0;

		return Response.json(
			{
				allInstalled,
				providers,
				message: allInstalled
					? "Tutte le dipendenze di sistema richieste sono installate."
					: `Dipendenze mancanti: ${missingProviders.map((provider) => provider.label).join(", ")}`,
			},
			{ status: allInstalled ? 200 : 503 },
		);
	}

	private static async getInstalledModels(): Promise<{ models: string[]; message?: string }> {
		try {
			const modelsResponse = await $`ollama list`.text();
			const models = ollamaConfigurationController.parseModels(modelsResponse);

			if (!models.length) {
				return {
					models: [],
					message: "Nessun modello installato. Esegui ad esempio: ollama pull llama3.2:3b",
				};
			}

			return { models };
		} catch {
			return {
				models: [],
				message: "Ollama installato ma non raggiungibile. Verifica che il servizio sia in esecuzione.",
			};
		}
	}

	public static async handleConfig(req: BunRequest): Promise<Response> {
		if (req.method === "GET") {
			return ollamaConfigurationController.getConfig();
		}

		if (req.method === "POST") {
			return ollamaConfigurationController.saveConfig(req);
		}

		return Response.json({ error: "Metodo non supportato" }, { status: 405 });
	}

	public static async getModels(): Promise<Response> {
		const status = await ollamaConfigurationController.getOllamaStatus();
		if (!status.installed) {
			return Response.json(status, { status: 503 });
		}

		const result = await ollamaConfigurationController.getInstalledModels();
		return Response.json({ ...result, installed: true, ollamaUrl: status.ollamaUrl });
	}

	public static async checkOllamaStatus(): Promise<Response> {
		const status = await ollamaConfigurationController.getOllamaStatus();
		return Response.json(status, { status: status.installed ? 200 : 503 });
	}

	public static async getConfig(): Promise<Response> {
		const statement = db.query("SELECT * FROM ollama_configuration ORDER BY created_at DESC LIMIT 1");
		let result = statement.get() as {
			id: number;
			model: string;
			created_at: string;
			is_configured: number | boolean;
		} | null;

		if (!result) {
			try {
				await ollamaConfigurationController.initializeDatabaseFromFile();
				result = statement.get() as {
					id: number;
					model: string;
					created_at: string;
					is_configured: number | boolean;
				} | null;
			} catch (error) {
				const message =
					error instanceof Error
						? error.message
						: "Errore durante l'inizializzazione del database";
				return Response.json({ error: message }, { status: 500 });
			}

			if (!result) {
				return Response.json(
					{ error: "Nessuna configurazione trovata", initializedFromSql: true },
					{ status: 404 },
				);
			}
		}

		return Response.json({
			config: {
				...result,
				is_configured: Boolean(result.is_configured),
			},
		});
	}

	public static async saveConfig(req: BunRequest): Promise<Response> {
		try {
			const body = (await req.json()) as { model?: unknown };
			const model = typeof body.model === "string" ? body.model.trim() : "";

			if (!model) {
				return Response.json({ error: "Il campo 'model' deve essere una stringa non vuota" }, { status: 400 });
			}

			const status = await ollamaConfigurationController.getOllamaStatus();
			if (!status.installed) {
				return Response.json(status, { status: 503 });
			}

			const { models, message } = await ollamaConfigurationController.getInstalledModels();
			if (!models.length) {
				return Response.json(
					{ error: message ?? "Nessun modello disponibile", suggestion: "ollama pull llama3.2:3b" },
					{ status: 400 },
				);
			}

			if (!models.includes(model)) {
				return Response.json(
					{ error: "Il modello selezionato non è disponibile in Ollama", availableModels: models },
					{ status: 400 },
				);
			}

			db.run("DELETE FROM ollama_configuration");
			db.run("INSERT INTO ollama_configuration (id, model, is_configured) VALUES (?, ?, ?)", [1, model, 1]);

			const statement = db.query("SELECT * FROM ollama_configuration WHERE id = 1 LIMIT 1");
			const saved = statement.get() as {
				id: number;
				model: string;
				created_at: string;
				is_configured: number | boolean;
			};

			return Response.json({
				message: "Configurazione salvata correttamente",
				config: {
					...saved,
					is_configured: Boolean(saved.is_configured),
				},
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : "Errore interno durante il salvataggio";
			return Response.json({ error: message }, { status: 500 });
		}
	}
}

export default ollamaConfigurationController;