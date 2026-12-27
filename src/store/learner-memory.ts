import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PATHS } from "../../config.ts";
import { writeFileAtomicSync } from "./atomic-write.ts";
import { chatStore } from "./chats.ts";
import { graphStore } from "./graph.ts";

// One profile per isolated data directory. Consent belongs to the session,
// not the profile. Entries have independent provenance and remain inspectable
// when model access is off. Only a user action can grant that access.
const file = path.join(/* turbopackIgnore: true */ PATHS.data, "learner-memory.json");
const chatKey = z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const text = z.string().trim().min(1).max(500);
const observation = z.object({
	belief: text,
	status: z.enum(["claimed", "demonstrated", "uncertain", "contradicted"]),
	quote: text,
	propositionId: z.string().trim().min(1).max(160).optional(),
});
const entry = observation.extend({
	id: z.uuid(),
	chatId: chatKey,
	messageId: z.string().min(1),
	createdAt: z.iso.datetime(),
});
export type LearnerEntry = z.infer<typeof entry>;
const schema = z.object({
	version: z.literal(1),
	enabledChats: z.array(chatKey),
	entries: z.array(entry).max(250),
});
type Profile = z.infer<typeof schema>;

export class MemoryInputError extends Error {}

function read(): Profile {
	if (!fs.existsSync(file)) return { version: 1, enabledChats: [], entries: [] };
	// Refuse to overwrite corrupt/newer data or silently re-enable memory.
	return schema.parse(JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, "utf8")));
}

function save(profile: Profile) {
	fs.mkdirSync(PATHS.data, { recursive: true });
	writeFileAtomicSync(file, JSON.stringify(schema.parse(profile)), { mode: 0o600 });
}

function requireChat(chatId: string) {
	const chat = chatKey.safeParse(chatId).success && chatStore.getChat(chatId);
	if (!chat || chat.id !== chatId) throw new MemoryInputError("Unknown session.");
	return chat;
}

export function getLearnerMemory(chatId: string) {
	const profile = read();
	return { enabled: profile.enabledChats.includes(chatId), entries: profile.entries };
}

export function enableLearnerMemory(chatId: string) {
	requireChat(chatId);
	const profile = read();
	if (profile.enabledChats.includes(chatId)) return;
	profile.enabledChats.push(chatId);
	save(profile);
}

function revoke(chatId: string, forget: boolean) {
	const profile = read();
	const enabledChats = profile.enabledChats.filter(id => id !== chatId);
	const entries = forget ? profile.entries.filter(e => e.chatId !== chatId) : profile.entries;
	if (enabledChats.length !== profile.enabledChats.length || entries.length !== profile.entries.length) {
		save({ ...profile, enabledChats, entries });
	}
}

export function disableLearnerMemory(chatId: string) { revoke(chatId, false); }
export function removeChatMemory(chatId: string) { revoke(chatId, true); }

export function recordObservation(chatId: string, input: z.input<typeof observation>): LearnerEntry {
	// Check at write time even if an in-flight request was started with consent.
	const profile = read();
	if (!profile.enabledChats.includes(chatId)) throw new MemoryInputError("Learner memory is off for this session.");
	const parsed = observation.safeParse(input);
	if (!parsed.success) throw new MemoryInputError("Provide a status and a belief and exact quote of 1–500 characters.");
	const data = parsed.data;
	const message = requireChat(chatId).messages.findLast(m => m.role === "user" && (
		typeof m.content === "string" ? m.content.includes(data.quote) :
		m.content.some(block => block.type === "text" && block.text.includes(data.quote))
	));
	if (!message) throw new MemoryInputError("Quote must be an exact excerpt from the learner in this session.");
	if (data.propositionId && !graphStore.readNodes().some(n => n.id === data.propositionId)) {
		throw new MemoryInputError("Unknown subject proposition.");
	}
	const duplicate = profile.entries.find(e => e.chatId === chatId && e.belief === data.belief &&
		e.status === data.status && e.quote === data.quote && e.propositionId === data.propositionId);
	if (duplicate) return duplicate;
	const saved = { ...data, id: randomUUID(), messageId: message.id, chatId, createdAt: new Date().toISOString() };
	profile.entries.unshift(saved);
	profile.entries.length = Math.min(250, profile.entries.length);
	save(profile);
	return saved;
}

const command = z.object({
	chatId: chatKey,
	action: z.enum(["enable", "disable", "forget", "delete", "edit"]),
	id: z.uuid().optional(),
	belief: text.optional(),
}).strict();

export function handleMemoryAction(input: unknown) {
	const result = command.safeParse(input);
	if (!result.success) throw new MemoryInputError("Invalid learner memory request.");
	const { action, chatId, id, belief } = result.data;
	requireChat(chatId);
	switch (action) {
		case "enable": enableLearnerMemory(chatId); break;
		case "disable": disableLearnerMemory(chatId); break;
		case "forget": removeChatMemory(chatId); break;
		case "delete":
		case "edit": {
			const profile = read();
			const target = profile.entries.find(e => e.id === id);
			if (!target) throw new MemoryInputError("Unknown observation.");
			if (action === "delete") profile.entries = profile.entries.filter(e => e.id !== id);
			else {
				if (!belief) throw new MemoryInputError("Enter a belief of 1–500 characters.");
				target.belief = belief;
				// A personal correction is a claim, not evidence of performance.
				target.status = "claimed";
				delete target.propositionId;
			}
			save(profile);
		}
	}
	return getLearnerMemory(chatId);
}
