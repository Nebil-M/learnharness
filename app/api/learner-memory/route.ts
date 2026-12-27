import { getChat, getLearnerMemory, handleMemoryAction, MemoryInputError } from "@/src/server";

const headers = { "Cache-Control": "no-store" };

function respond(run: () => ReturnType<typeof getLearnerMemory>) {
	try {
		return Response.json(run(), { headers });
	} catch (error) {
		if (error instanceof MemoryInputError) return Response.json({ error: error.message }, { status: 400, headers });
		return Response.json({ error: "Unable to access learner memory." }, { status: 500, headers });
	}
}

export async function GET(req: Request) {
	const chatId = new URL(req.url).searchParams.get("chatId");
	return respond(() => {
		if (!chatId || !/^[A-Za-z0-9_-]{1,160}$/.test(chatId) || !getChat(chatId)) {
			throw new MemoryInputError("Unknown session.");
		}
		return getLearnerMemory(chatId);
	});
}

export async function POST(req: Request) {
	const body: unknown = await req.json().catch(() => null);
	return respond(() => handleMemoryAction(body));
}
