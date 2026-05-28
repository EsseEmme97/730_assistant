const { createApp } = Vue;

createApp({
  data() {
    return {
      message: "",
      loading: false,
      response: "",
      models: [],
      selectedModel: "",
      activeConfig: null,
      ollamaInstalled: false,
      ollamaVersion: "",
      ollamaUrl: "https://ollama.com/download",
      statusMessage: "",
      configMessage: "",
      configError: "",
      isChecking: false,
      modelsLoading: false,
      savingConfig: false,
    };
  },
  computed: {
    canSaveConfig() {
      return (
        this.ollamaInstalled &&
        !this.savingConfig &&
        !!this.selectedModel &&
        this.models.includes(this.selectedModel)
      );
    },
    canChat() {
      return this.ollamaInstalled && !!this.activeConfig?.is_configured;
    },
    canSendMessage() {
      return this.canChat && !this.loading && !!this.message.trim();
    },
  },
  async mounted() {
    await this.refreshAll();
  },
  methods: {
    async refreshAll() {
      await this.checkVersion();
      if (!this.ollamaInstalled) {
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

    async sendMessage() {
      if (!this.canSendMessage) return;

      this.loading = true;
      this.response = "";

      try {
        const response = await fetch("/api/chatbot", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ message: this.message }),
        });

        const data = await response.json();
        if (response.ok) {
          this.response = data.response;
        } else {
          this.response = `<p>Errore: ${data.error ?? "Richiesta non valida"}</p>`;
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Errore di rete";
        this.response = `<p>${message}</p>`;
      } finally {
        this.loading = false;
      }
    },

    async checkVersion() {
      this.isChecking = true;
      this.configError = "";

      try {
        const response = await fetch("/api/version");
        const data = await response.json();

        this.ollamaInstalled = Boolean(data.installed);
        this.ollamaVersion = data.version ?? "";
        this.ollamaUrl = data.ollamaUrl ?? this.ollamaUrl;
        this.statusMessage =
          data.message ??
          (this.ollamaInstalled
            ? "Ollama installato e pronto per la configurazione."
            : "Ollama non installato.");
      } catch (error) {
        this.ollamaInstalled = false;
        this.ollamaVersion = "";
        this.statusMessage =
          error instanceof Error ? error.message : "Errore durante la verifica di Ollama";
      } finally {
        this.isChecking = false;
      }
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
