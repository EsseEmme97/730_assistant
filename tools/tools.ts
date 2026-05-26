import { type Tool } from "ollama";

const tools: Tool[] = [
  {
    type: "function",
    function: {
      name: "get_index",
      description:
        "Get the index of the document 'istruzioni compilazione modello 730', in the index there are the main topics and the corresponding pages of the document",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_through_file",
      description:
        "Search through the content of the files in the folder 'data/pages' for a specific pattern, return the file name and the content of the line where the pattern is found",
      parameters: {
        type: "object",
        properties: {
          pattern: {
            type: "string",
            description: "The pattern to search for in the files",
          },
        },
        required: ["pattern"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read the content of the files specified by their paths and return the combined text. This is useful for retrieving the content of specific pages from the document based on the index. The index can be obtained using the tool 'get_index' and the content of the pages can be obtained using the tool 'search_through_file' to find the relevant file paths.",
      parameters: {
        type: "object",
        properties: {
          filePaths: {
            type: "array",
            description: "The paths of the files to read",
            items: {
              type: "string",
            },
          },
        },
        required: ["filePaths"],
      },
    },
  },
];

export default tools;
