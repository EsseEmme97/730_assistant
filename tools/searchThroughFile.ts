import {$} from "bun";

type SearchResult = {
	file: string;
	content: string;
}

export default async function searchThroughFile (pattern:string): Promise<SearchResult[]> {
	const result= await $`rg ${pattern} ./data/pages`.lines();
	const output: SearchResult[] = [];
	for await (const line of result) {
		const [file, ...rest] = line.split(":");
		if (file && rest.length) output.push({file, content: rest.map(part => part.trim()).join(":")});
	}
	return output;
}

console.log(await searchThroughFile("detrazioni"))