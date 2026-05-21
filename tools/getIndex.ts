
export default async function getIndex () : Promise<string> {
	const file = Bun.file("./data/index.json");
	const text = await file.json();
	return JSON.stringify(text);
}

