export default async function readFile(filePaths: string[]): Promise<string> {
  let finalText: string[] = [];
  for (const path of filePaths) {
	const plainText= await Bun.file(path).text();
	finalText.push(plainText);
  }
  return finalText.join("\n");
}

