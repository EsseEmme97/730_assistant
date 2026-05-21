const tools = [
  {
    type: "function",
    function: {
      name: "get_index",
      description:
        "Get the index of the document 'istruzioni compilazione modello 730', in the index there are the main topics and the corresponding pages of the document",
      parameters: undefined,
    },
  },
  {
    type: "function",
    function: {
      name: "search_through_file",
      description:
        "Search through the content of the files in the folder 'data/pages' for a specific pattern, return the file name and the content of the line where the pattern is found",
      parameters: {
        type: "string",
        name: "pattern",
        description: "The pattern to search for in the files",
      },
    },
  },
];

export default tools;
