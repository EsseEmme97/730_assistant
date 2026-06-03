const { createApp } = Vue;

createApp({
  data() {
    return {
      message: "",
      loading: false,
      conversation: [],
      nextMessageId: 1,
      models: [],
      selectedModel: "",
      activeConfig: null,
      providerChecks: [],
      providersReady: false,
      providerSummary: "",
      ollamaInstalled: false,
      ollamaVersion: "",
      ollamaUrl: "https://ollama.com/download",
      statusMessage: "",
      configMessage: "",
      configError: "",
      systemError: "",
      isChecking: false,
      modelsLoading: false,
      savingConfig: false,
    };
  },
  computed: {
    allProvidersInstalled() {
      return (
        this.providersReady &&
        this.providerChecks.length > 0 &&
        this.providerChecks.every((provider) => provider.installed)
      );
    },
    canSaveConfig() {
      return (
        this.allProvidersInstalled &&
        this.ollamaInstalled &&
        !this.savingConfig &&
        !!this.selectedModel &&
        this.models.includes(this.selectedModel)
      );
    },
    canChat() {
      return this.allProvidersInstalled && this.ollamaInstalled && !!this.activeConfig?.is_configured;
    },
    canSendMessage() {
      return this.canChat && !this.loading && !!this.message.trim();
    },
  },
  async mounted() {
    await this.refreshAll();
  },
  methods: {
    appendConversationMessage(payload) {
      this.conversation.push({
        id: this.nextMessageId++,
        role: payload.role,
        text: payload.text ?? "",
        html: payload.html ?? "",
        rawText: payload.rawText ?? payload.text ?? "",
      });

      this.$nextTick(() => {
        const thread = document.querySelector(".chat-thread");
        if (thread) {
          thread.scrollTop = thread.scrollHeight;
        }
      });
    },

    buildHistoryPayload() {
      return this.conversation
        .filter((item) => (item.role === "user" || item.role === "assistant") && item.rawText)
        .map((item) => ({
          role: item.role,
          content: item.rawText,
        }));
    },

    async refreshAll() {
      await this.checkProviders();
      if (!this.allProvidersInstalled || !this.ollamaInstalled) {
        this.models = [];
        this.selectedModel = "";
        this.activeConfig = null;
        return;
      }

      await Promise.all([this.fetchModels(), this.fetchConfig()]);
      this.alignSelectedModel();
    },

    alignSelectedModel() {
      if (this.activeConfig?.model && this.models.includes(this.activeConfig.model)) {
        this.selectedModel = this.activeConfig.model;
        return;
      }

      if (this.models.length && !this.selectedModel) {
        this.selectedModel = this.models[0];
      }
    },

    async checkProviders() {
      this.isChecking = true;
      this.configError = "";
      this.systemError = "";

      try {
        const response = await fetch("/api/providers");
        const data = await response.json();

        this.providerChecks = Array.isArray(data.providers) ? data.providers : [];
        this.providersReady = true;
        this.providerSummary = data.message ?? "";

        const ollamaProvider = this.providerChecks.find((provider) => provider.id === "ollama");
        this.ollamaInstalled = Boolean(ollamaProvider?.installed);
        this.ollamaVersion = ollamaProvider?.version ?? "";
        this.ollamaUrl = ollamaProvider?.installUrl ?? this.ollamaUrl;

        const missingProviders = this.providerChecks.filter((provider) => !provider.installed);
        if (missingProviders.length) {
          this.statusMessage = data.message ?? "Sono presenti dipendenze mancanti nel sistema.";
          return;
        }

        this.statusMessage =
          this.providerSummary ||
          "Dipendenze verificate: sistema pronto per configurazione e chat.";
      } catch (error) {
        this.providersReady = false;
        this.providerChecks = [];
        this.ollamaInstalled = false;
        this.ollamaVersion = "";
        this.statusMessage = "";
        this.systemError =
          error instanceof Error
            ? error.message
            : "Errore durante la verifica delle dipendenze di sistema";
      } finally {
        this.isChecking = false;
      }
    },

    async sendMessage() {
      if (!this.canSendMessage) return;

      const userText = this.message.trim();
      const history = this.buildHistoryPayload();

      this.loading = true;
      this.message = "";
      this.appendConversationMessage({
        role: "user",
        text: userText,
        rawText: userText,
      });

      try {
        const response = await fetch("/api/chatbot", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            message: userText,
            history,
          }),
        });

        const data = await response.json();
        if (response.ok) {
          const assistantHtml =
            typeof data.response === "string" && data.response.trim()
              ? data.response
              : "<p>Risposta vuota</p>";
          const assistantRaw =
            typeof data.rawResponse === "string" && data.rawResponse.trim()
              ? data.rawResponse
              : "Risposta vuota";

          this.appendConversationMessage({
            role: "assistant",
            html: assistantHtml,
            rawText: assistantRaw,
          });
        } else {
          const errorMessage = `Errore: ${data.error ?? "Richiesta non valida"}`;
          this.appendConversationMessage({
            role: "assistant",
            html: `<p>${errorMessage}</p>`,
            rawText: errorMessage,
          });
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Errore di rete";
        this.appendConversationMessage({
          role: "assistant",
          html: `<p>${message}</p>`,
          rawText: message,
        });
      } finally {
        this.loading = false;
      }
    },

    async checkVersion() {
      await this.checkProviders();
    },

    async fetchModels() {
      this.modelsLoading = true;
      this.configError = "";

      try {
        const response = await fetch("/api/models");
        const data = await response.json();
        this.models = Array.isArray(data.models) ? data.models : [];

        if (!response.ok) {
          this.configError = data.message ?? data.error ?? "Impossibile leggere i modelli disponibili";
          return;
        }

        if (data.message && !this.models.length) {
          this.configError = data.message;
        }
      } catch (error) {
        this.models = [];
        this.configError =
          error instanceof Error ? error.message : "Errore durante il recupero dei modelli";
      } finally {
        this.modelsLoading = false;
      }
    },

    async fetchConfig() {
      this.configMessage = "";
      this.configError = "";

      try {
        const response = await fetch("/api/config");
        const data = await response.json();

        if (!response.ok) {
          this.activeConfig = null;
          if (response.status !== 404) {
            this.configError = data.error ?? "Impossibile leggere la configurazione";
          }
          return;
        }

        this.activeConfig = data.config ?? null;
      } catch (error) {
        this.activeConfig = null;
        this.configError =
          error instanceof Error ? error.message : "Errore durante il recupero della configurazione";
      }
    },

    async saveConfig() {
      if (!this.canSaveConfig) return;

      this.savingConfig = true;
      this.configMessage = "";
      this.configError = "";

      try {
        const response = await fetch("/api/config", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ model: this.selectedModel }),
        });

        const data = await response.json();
        if (!response.ok) {
          this.configError = data.error ?? "Impossibile salvare la configurazione";
          return;
        }

        this.activeConfig = data.config ?? null;
        this.configMessage = data.message ?? "Configurazione salvata";
      } catch (error) {
        this.configError = error instanceof Error ? error.message : "Errore durante il salvataggio";
      } finally {
        this.savingConfig = false;
      }
    },
  },
}).mount("#app");
