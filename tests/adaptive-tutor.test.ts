import assert from "node:assert/strict";
import { after, it } from "node:test";
import { createFauxCore, fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-ai";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "adaptive-test-"));
process.env.LH_DATA_DIR = root;
process.env.LH_AUTH_FILE = path.join(root, "auth.json");
after(() => fs.rmSync(root, { force: true, recursive: true }));
const { createTeacherAgent } = await import("../src/agent/teacher-agent.ts");
const { handleChatInput } = await import("../src/server/chat-handler.ts");
const { turnPhaseOf } = await import("../src/server/session-kinds.ts");
const { runningTurn } = await import("../src/server/turn-runs.ts");
const { stores } = await import("../src/server/stores.ts");
const { enableLearnerMemory, getLearnerMemory, removeChatMemory } = await import("../src/store/learner-memory.ts");
const { adaptiveTutor, declinesMemory } = await import("../src/server/adaptive-tutor.ts");

process.env.OPENROUTER_API_KEY ??= "test-key-presence-gate";

it("keeps legacy plugin handoffs and practice separate", () => {
	assert.equal(turnPhaseOf("teaching", [], true), "teach");
	assert.equal(turnPhaseOf("teaching", []), "probe");
	assert.equal(turnPhaseOf("practice", [], true), "practice");
	assert.equal(turnPhaseOf("free", [], true), "free");
});

it("recognizes explicit opt-outs", () => {
	for (const words of ["Don't remember this", "don’t save this", "stop tracking me", "turn off memory", "Do not store this"]) assert.ok(declinesMemory(words));
	assert.equal(declinesMemory("Explain virtual memory"), false);
	assert.equal(declinesMemory("I don’t remember how this works"), false);
});

it("teaches without intake, records grounded observations only with consent and respects opt-out", async () => {
	const { chatStore } = stores;
	const { id } = chatStore.createChat("Adaptive fixture");
	chatStore.saveSettings(id, { model: { provider: "openrouter", id: "z-ai/glm-5.3-flash" } });
	const faux = createFauxCore({});
	const quote = "Virtual memory means swapping";
	const belief = "Equates virtual memory with swapping";
	const reply = () => fauxAssistantMessage([fauxText("Two programs can use the same address even without swapping.")]);
	faux.setResponses([reply, () => fauxAssistantMessage([fauxToolCall("observe_learning", {
		status: "contradicted", quote, belief,
	}, { id: "memory-1" })], { stopReason: "toolUse" }), reply, reply]);
	async function run(text: string, enabled: boolean) {
		const ack = await handleChatInput(id, { type: "text", text }, opts => {
			assert.equal(opts.phase, "teach");
			const agent = createTeacherAgent({ chatId: id, ...stores, spawn: () => assert.fail("unexpected dispatch") }, {
				...opts, engine: { model: faux.getModel(), streamFn: faux.streamSimple },
			});
			const names = agent.state.tools.map(tool => tool.name);
			for (const name of ["quiz", "probe", "ask_user_question", "explain", "probe_done", "query_sessions", "grep_sessions"]) assert.ok(!names.includes(name), name);
			for (const name of ["visual", "demo", "pdf", "plan_init"]) assert.ok(names.includes(name), name);
			assert.equal(names.includes("observe_learning"), enabled);
			return agent;
		});
		assert.equal(ack.status, 200, await ack.text());
		const turn = runningTurn(id);
		if (turn) await new Response(turn.subscribe()).text();
	}
	try {
		await run("Skip questions and explain virtual memory", false);
		const messages = chatStore.getChat(id)!.messages;
		assert.equal(messages.length, 2);
		assert.match(JSON.stringify(messages.at(-1)), /Two programs/);
		enableLearnerMemory(id);
		await run(quote, true);
		assert.ok(getLearnerMemory(id).entries.some(e => e.chatId === id && e.quote === quote));
		const context = adaptiveTutor(id, stores);
		assert.ok(context.instructions.includes(belief));
		assert.ok(context.tools.some(t => t.name === "list_propositions"));
		await run("Don't remember this conversation", false);
		assert.equal(getLearnerMemory(id).enabled, false);
		assert.ok(!adaptiveTutor(id).instructions.includes(belief));
	} finally {
		removeChatMemory(id);
		chatStore.deleteChat(id);
	}
});
