import { it } from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { parseHTML } from "linkedom";
import { MemoryBody, MemoryPanel } from "../components/learner-memory.tsx";

const entry = {
	id: "first", chatId: "here", messageId: "m1", status: "claimed" as const,
	belief: "Knows vectors", quote: "I know vectors <well>.", propositionId: "n_vector",
};

it("shows the source, consent scope and separation of learner observations from transcripts", () => {
	const markup = renderToStaticMarkup(<MemoryBody chatId="here" busy={false} change={async () => true}
		memory={{ enabled: false, entries: [entry, { ...entry, id: "second", chatId: "there" }] }} />);
	assert.match(markup, /aria-checked="false"/);
	assert.match(markup, /transcript and subject graph/);
	assert.match(markup, /I know vectors &lt;well&gt;/);
	assert.match(markup, /n_vector/);
	assert.match(markup, /href="\/chat\/there#/);
	assert.match(markup, /Other sessions/);
	assert.equal(markup.match(/Forget this session/g)?.length, 1);
});

it("loads on open, opts in and confirms destructive changes before sending them", async t => {
	const { window, document } = parseHTML("<html><body><div id='app'></div></body></html>");
	const actions: string[] = [];
	const globals = {
		window, document, IS_REACT_ACT_ENVIRONMENT: true,
		fetch: async (url: string, init: RequestInit) => {
			const body = init.body ? JSON.parse(String(init.body)) : null;
			actions.push(body ? body.chatId + "/" + body.action : url);
			return Response.json({ enabled: body?.action === "enable", entries: body?.action === "forget" ? [] : [entry] });
		},
	};
	const saved = new Map(Object.keys(globals).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
	Object.assign(globalThis, globals);
	const root = createRoot(document.querySelector("#app")!);
	t.after(async () => {
		await act(async () => root.unmount());
		for (const [key, descriptor] of saved) {
			if (descriptor) Object.defineProperty(globalThis, key, descriptor);
			else Reflect.deleteProperty(globalThis, key);
		}
	});
	await act(async () => root.render(<MemoryPanel chatId="here" />));
	const click = async (label: string) => {
		const target = Array.from(document.querySelectorAll("button")).find(b => b.textContent === label);
		assert.ok(target, label);
		await act(async () => target.click());
	};
	await act(async () => document.querySelector<HTMLElement>('[role="switch"]')!.click());
	assert.equal(document.querySelector('[role="switch"]')?.getAttribute("aria-checked"), "true");
	await act(async () => root.render(<MemoryPanel chatId="here" refreshKey={1} />));
	assert.equal(document.querySelector('[role="switch"]')?.getAttribute("aria-checked"), "false");
	await click("Edit");
	assert.ok(document.querySelector("textarea"));
	await click("Cancel");
	await click("Delete");
	await click("Cancel");
	await click("Forget this session’s observations");
	assert.deepEqual(actions, ["/api/learner-memory?chatId=here", "here/enable", "/api/learner-memory?chatId=here"]);
	await click("Delete and turn off");
	assert.equal(actions.at(-1), "here/forget");
	assert.match(document.body.textContent!, /No observations saved/);
});
