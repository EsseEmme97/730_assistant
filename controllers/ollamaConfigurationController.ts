import { $, type BunRequest } from "bun";
import Database from "bun:sqlite";
const db = new Database("./data/db.sqlite");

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

class ollamaConfigurationController {
	private static readonly ollamaUrl = "https://ollama.com/download";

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
		const result = statement.get() as {
			id: number;
			model: string;
			created_at: string;
			is_configured: number | boolean;
		} | null;

		if (!result) {
			return Response.json({ error: "Nessuna configurazione trovata" }, { status: 404 });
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