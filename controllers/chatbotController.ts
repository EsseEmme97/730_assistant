import type { BunRequest } from "bun";
import chatWithAgent from "../";

class ChatbotController {
  public static async handleRequest(req: BunRequest) {
    try {
      const body = (await req.json()) as Record<string, unknown>;
      const message = body?.message;
      const history = body?.history;

      if (typeof message !== "string" || !message.trim()) {
        return Response.json(
          { error: "Il campo 'message' deve essere una stringa non vuota" },
          { status: 400 },
        );
      }

      const answer = await chatWithAgent(message, history);
      return Response.json({
        response: Bun.markdown.html(answer),
        rawResponse: answer,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Errore interno";
      return Response.json({ error: message }, { status: 500 });
    }
  }
}

export default ChatbotController;
