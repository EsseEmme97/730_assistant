import ollama, { type Message } from "ollama";
import tools from "./tools/tools";
import getIndex from "./tools/getIndex";
import readFile from "./tools/readFile";
import searchThroughFile from "./tools/searchThroughFile";

const chatModel = "gpt-oss:120b-cloud";
const maxToolSteps = 8;

type ToolCall = NonNullable<Message["tool_calls"]>[number];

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

async function chatWithAgent(userMessage: string): Promise<string> {
  const messages: Message[] = [
    {
      role: "system",
      content:
        "Sei un assistente virtuale che aiuta gli utennti a compilare il modello 730, rispondi sempre in italiano in modo formale, chiaro e conciso. Hai a disposizione un indice del documento 'istruzioni compilazione modello 730' che contiene i principali argomenti e le corrispondenti pagine del documento, se l'utente ti chiede informazioni che si trovano nell'indice, utilizza lo strumento a tua disposizione per recuperare l'indice e rispondi all'utente indicando la pagina del documento dove può trovare l'informazione richiesta.",
    },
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