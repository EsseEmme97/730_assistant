 const { createApp } = Vue

  createApp({
    data() {
      return {
        message: '',
		loading: false,
      }
    },
	methods:{
		sendMessage(){
			this.loading = true;
			fetch("/api/chatbot", {
				method: "POST",
				body: JSON.stringify({ message: this.message }),
			})
		}
	}
  }).mount('#app')
