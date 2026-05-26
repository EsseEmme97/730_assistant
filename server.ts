import page from "./frontend/index.html";
import chatWithAgent from ".";

Bun.serve({
  port: 3000,
  routes: {
    "/": page,
    "/api/chatbot": async (req) => {
    try {
      const body = (await req.json()) as Record<string, unknown>;
      const message = body?.message;

      if (typeof message !== "string" || !message.trim()) {
        return Response.json(
          { error: "Il campo 'message' deve essere una stringa non vuota" },
          { status: 400 },
        );
      }

      const answer = await chatWithAgent(message);
      return Response.json({ response: answer });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Errore interno";
      return Response.json({ error: message }, { status: 500 });
    }
    },
  },
});

console.log(`Server is running on http://localhost:3000`);