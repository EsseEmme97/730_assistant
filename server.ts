import page from "./frontend/index.html";
import ChatbotController from "./controllers/chatbotController";
import ollamaConfigurationController from "./controllers/ollamaConfigurationController";


Bun.serve({
  port: 3000,
  routes: {
    "/": page,
    "/api/config": ollamaConfigurationController.handleConfig,
    "/api/chatbot": ChatbotController.handleRequest,
    "/api/version": ollamaConfigurationController.checkOllamaStatus,
    "/api/models": ollamaConfigurationController.getModels,
    "/api/providers": ollamaConfigurationController.checkSystemProviders,
  },
});

console.log(`Server is running on http://localhost:3000`);