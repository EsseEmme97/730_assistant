import ollama, { type Message } from "ollama";
import { $ } from "bun";
import Database from "bun:sqlite";
import tools from "./tools/tools";
import getIndex from "./tools/getIndex";
import readFile from "./tools/readFile";
import searchThroughFile from "./tools/searchThroughFile";

const maxToolSteps = 8;
const db = new Database("./data/db.sqlite");

type ToolCall = NonNullable<Message["tool_calls"]>[number];

type ConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

async function getAvailableModels(): Promise<string[]> {
  try {
    const output = await $`ollama list`.text();
    return output
      .split("\n")
      .slice(1)
      .map((line) => line.trim().split(/\s+/)[0])
      .filter((model): model is string => Boolean(model));
  } catch {
    return [];
  }
}

function getConfiguredModel(): string | null {
  const statement = db.query("SELECT model FROM ollama_configuration ORDER BY created_at DESC LIMIT 1");
  const result = statement.get() as { model: string } | null;
  return result?.model ?? null;
}

async function resolveChatModel(): Promise<string> {
  const availableModels = await getAvailableModels();
  if (!availableModels.length) {
    throw new Error(
      "Nessun modello Ollama disponibile. Verifica installazione e scarica un modello (es: ollama pull llama3.2:3b).",
    );
  }

  const configuredModel = getConfiguredModel();
  if (configuredModel && availableModels.includes(configuredModel)) {
    return configuredModel;
  }

  const fallbackModel = availableModels[0];
  if (!fallbackModel) {
    throw new Error("Nessun modello utilizzabile trovato in Ollama.");
  }
  db.run("DELETE FROM ollama_configuration");
  db.run("INSERT INTO ollama_configuration (id, model, is_configured) VALUES (?, ?, ?)", [1, fallbackModel, 1]);
  return fallbackModel;
}

function parseArguments(rawArgs: unknown): Record<string, unknown> {
  if (!rawArgs) return {};
  if (typeof rawArgs === "string") {
    try {
      const parsed = JSON.parse(rawArgs);
      return typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof rawArgs === "object") return rawArgs as Record<string, unknown>;
  return {};
}

async function executeToolCall(call: ToolCall): Promise<string> {
  const name = call.function.name;
  const args = parseArguments(call.function.arguments);

  switch (name) {
    case "get_index":
      return await getIndex();
    case "search_through_file": {
      const pattern = args.pattern;
      if (typeof pattern !== "string" || !pattern.trim()) {
        throw new Error("search_through_file richiede un parametro 'pattern' non vuoto");
      }
      const result = await searchThroughFile(pattern);
      return JSON.stringify(result);
    }
    case "read_file": {
      const filePaths = args.filePaths;
      if (!Array.isArray(filePaths) || filePaths.some((p) => typeof p !== "string")) {
        throw new Error("read_file richiede un parametro 'filePaths' come array di stringhe");
      }
      return await readFile(filePaths);
    }
    default:
      throw new Error(`Tool non supportato: ${name}`);
  }
}

function normalizeConversationHistory(history: unknown): Message[] {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .filter((item): item is ConversationTurn => {
      if (typeof item !== "object" || item === null) return false;
      const role = (item as { role?: unknown }).role;
      const content = (item as { content?: unknown }).content;
      return (
        (role === "user" || role === "assistant") &&
        typeof content === "string" &&
        content.trim().length > 0
      );
    })
    .map((item) => ({
      role: item.role,
      content: item.content,
    }));
}

async function chatWithAgent(userMessage: string, history?: unknown): Promise<string> {
  const chatModel = await resolveChatModel();
  const sanitizedHistory = normalizeConversationHistory(history);
  const messages: Message[] = [
    {
      role: "system",
      content:
        "Sei un assistente virtuale che aiuta gli utennti a compilare il modello 730, rispondi sempre in italiano in modo formale, chiaro e conciso. Hai a disposizione un indice del documento 'istruzioni compilazione modello 730' che contiene i principali argomenti e le corrispondenti pagine del documento, se l'utente ti chiede informazioni che si trovano nell'indice, utilizza lo strumento a tua disposizione per recuperare l'indice e rispondi all'utente indicando la pagina del documento dove può trovare l'informazione richiesta.",
    },
    ...sanitizedHistory,
    { role: "user", content: userMessage },
  ];

  let response = await ollama.chat({
    model: chatModel,
    messages,
    tools,
    think: false,
  });

  for (let step = 0; step < maxToolSteps; step++) {
    messages.push(response.message);

    const toolCalls = response.message.tool_calls ?? [];
    if (!toolCalls.length) {
      return response.message.content;
    }

    for (const call of toolCalls) {
      const toolOutput = await executeToolCall(call);
      messages.push({
        role: "tool",
        tool_name: call.function.name,
        content: toolOutput,
      });
    }

    response = await ollama.chat({
      model: chatModel,
      messages,
      tools,
      think: false,
    });

    if (step === maxToolSteps - 1) {
      throw new Error("Numero massimo di step tool raggiunto senza risposta finale");
    }
  }

  throw new Error("Risposta non disponibile");
}

export default chatWithAgent;