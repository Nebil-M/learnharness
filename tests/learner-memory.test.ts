import assert from "node:assert/strict";
import { after, test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "learner-memory-"));
process.env.LH_DATA_DIR = root;
process.env.LH_AUTH_FILE = path.join(root, "auth.json");
after(() => fs.rmSync(root, { force: true, recursive: true }));
const { chatStore } = await import("../src/store/chats.ts");
const { newUserMessage, newHandoffMessage } = await import("../src/core/native-messages.ts");
const { getLearnerMemory, recordObservation, enableLearnerMemory, disableLearnerMemory } = await import("../src/store/learner-memory.ts");
const { GET, POST } = await import("../app/api/learner-memory/route.ts");
const { deleteChatSession } = await import("../src/server/chat-deletion.ts");
const url = "http://localhost/api/learner-memory";
const post = (body: unknown) => POST(new Request(url, { method: "POST", body: JSON.stringify(body) }));
const observation = { belief: "Conflates swapping with virtual memory", status: "contradicted", quote: "Virtual memory means swapping" } as const;
const create = () => {
	const { id } = chatStore.createChat("Example");
	chatStore.saveMessages(id, [newUserMessage(observation.quote), newHandoffMessage(id)]);
	return id;
};

test("only opted-in sessions can save evidence, including during a turn", () => {
	const id = create();
	assert.equal(getLearnerMemory(id).enabled, false);
	assert.throws(() => recordObservation(id, observation), /off/);
	enableLearnerMemory(id);
	assert.throws(() => recordObservation(id, { ...observation, quote: "invented" }), /exact excerpt/);
	assert.throws(() => recordObservation(id, { ...observation, propositionId: "n_missing" }), /proposition/);
	const saved = recordObservation(id, observation);
	assert.equal(saved.messageId, chatStore.getChat(id)?.messages[0]?.id);
	assert.equal(recordObservation(id, observation).id, saved.id);
	assert.equal(getLearnerMemory(id).entries.length, 1);
	disableLearnerMemory(id);
	assert.throws(() => recordObservation(id, observation), /off/);
	assert.equal(getLearnerMemory(id).entries.length, 1);
});

test("profile review supports edit, deletion and scoped forgetting", async () => {
	const chatId = create();
	assert.equal((await post({ chatId, action: "enable" })).status, 200);
	const { id } = recordObservation(chatId, observation);
	const edited = await post({ chatId, action: "edit", id, belief: "I can distinguish these" });
	assert.equal(edited.status, 200);
	assert.equal(getLearnerMemory(chatId).entries[0]?.status, "claimed");
	assert.equal((await post({ chatId, action: "delete", id })).status, 200);
	assert.equal(getLearnerMemory(chatId).entries.some(e => e.id === id), false);
	recordObservation(chatId, observation);
	assert.equal((await post({ chatId, action: "forget" })).status, 200);
	const response = await GET(new Request(url + "?chatId=" + chatId));
	assert.equal(response.headers.get("Cache-Control"), "no-store");
	const result = await response.json();
	assert.equal(result.enabled, false);
	assert.equal(result.entries.length, 1);
	assert.notEqual(result.entries[0].chatId, chatId);
});

test("unknown sessions and forged evidence are refused", async () => {
	assert.equal((await post({ chatId: "../invalid", action: "enable" })).status, 400);
	const chatId = chatStore.createChat("empty").id;
	chatStore.saveMessages(chatId, [newHandoffMessage(chatId)]);
	enableLearnerMemory(chatId);
	assert.throws(() => recordObservation(chatId, { ...observation, quote: "the" }), /exact excerpt/);
	assert.equal((await post({ chatId, action: "record", ...observation })).status, 400);
});

test("deleting a session forgets its observations even when subject knowledge is retained", async () => {
	const id = create();
	enableLearnerMemory(id);
	recordObservation(id, observation);
	assert.equal((await deleteChatSession(id, "preserve")).ok, true);
	assert.equal(getLearnerMemory(id).enabled, false);
	assert.equal(getLearnerMemory(id).entries.some(e => e.chatId === id), false);
});
