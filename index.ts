import ollama, { type Message } from "ollama";
import tools from "./tools/tools";
import getIndex from "./tools/getIndex";

const chatModel = "gpt-oss:120b-cloud";

const messages: Message[] = [{
	role:"system",
	content:"Sei un assistente virtuale che aiuta gli utennti a compilare il modello 730, rispondi sempre in italiano in modo formale, chiaro e conciso. Hai a disposizione un indice del documento 'istruzioni compilazione modello 730' che contiene i principali argomenti e le corrispondenti pagine del documento, se l'utente ti chiede informazioni che si trovano nell'indice, utilizza lo strumento a tua disposizione per recuperare l'indice e rispondi all'utente indicando la pagina del documento dove può trovare l'informazione richiesta."
},
	{role:"user",content:"in quale quadro del 730 posso dedurre gli acconti già versati?, in che pagina delle istruzioni trovo questa informazione?"}
]

const response = await ollama.chat({
  model: chatModel,
	messages,
	tools,
	think:false,
})

messages.push(response.message);

if (response.message.tool_calls?.length) {
  // only recommended for models which only return a single tool call
  const call = response.message.tool_calls[0]
  const result = await getIndex()
  // add the tool result to the messages
  messages.push({ role: 'tool', tool_name: call?.function.name, content: result })

  // generate the final response
  const finalResponse = await ollama.chat({ model: chatModel, messages, tools, think: true })
  console.log(finalResponse.message.content)
}
