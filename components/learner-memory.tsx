"use client";

import { useEffect, useRef, useState } from "react";
import { BrainIcon, XIcon } from "lucide-react";
import { HostDialog } from "./host-dialog";
import { citationSourceHref } from "./citation-source";
import { Toggle } from "./settings/controls";
import { Button } from "./ui/button";
import { Hint } from "./ui/hint";
import { Textarea } from "./ui/textarea";

type Entry = {
	id: string;
	chatId: string;
	messageId: string;
	status: "claimed" | "demonstrated" | "uncertain" | "contradicted";
	belief: string;
	quote: string;
	propositionId?: string;
};
type Memory = { enabled: boolean; entries: Entry[] };
type Change = { action: "enable" | "disable" | "forget" }
	| { action: "delete"; id: string }
	| { action: "edit"; id: string; belief: string };

const endpoint = "/api/learner-memory";

async function requestMemory(chatId: string, change?: Change): Promise<Memory> {
	const response = change
		? await fetch(endpoint, {
			method: "POST", headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ chatId, ...change }),
		})
		: await fetch(endpoint + "?chatId=" + encodeURIComponent(chatId), { cache: "no-store" });
	const body = await response.json();
	if (!response.ok) throw new Error(body.error ?? "Unable to access learner memory.");
	return body;
}

export function LearnerMemory({ chatId, refreshKey }: { chatId: string; refreshKey: number }) {
	const [open, setOpen] = useState(false);
	return <>
		<Hint label="Learner memory" side="bottom">
			<button type="button" aria-label="Learner memory" aria-haspopup="dialog" aria-expanded={open}
				onClick={() => setOpen(true)}
				className="lh-no-drag flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-muted-foreground transition-colors hover:border-border hover:text-foreground">
				<BrainIcon className="size-3.5 text-primary" aria-hidden />
				<span className="hidden lg:inline">Memory</span>
			</button>
		</Hint>
		{open && <HostDialog open aria-label="Learner memory" onClose={() => { setOpen(false); return "closed"; }}
			backdropProps={{ className: "fixed inset-0 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" }}
			frame={<div className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border bg-card text-sm text-card-foreground shadow-lg" />}>
			<div className="flex items-center gap-2 border-b px-5 py-3">
				<BrainIcon className="size-5 text-primary" aria-hidden />
				<h2 className="flex-1 text-base font-semibold">Learner memory</h2>
				<Button variant="ghost" size="icon-sm" aria-label="Close learner memory" onClick={() => setOpen(false)}><XIcon /></Button>
			</div>
			<MemoryPanel chatId={chatId} refreshKey={refreshKey} />
		</HostDialog>}
	</>;
}

export function MemoryPanel({ chatId, refreshKey = 0 }: { chatId: string; refreshKey?: number }) {
	const [memory, setMemory] = useState<Memory | null>(null);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [retry, setRetry] = useState(0);
	// Wait for any pending edit before refreshing at turn settlement.
	const loaded = useRef("");
	useEffect(() => {
		const version = JSON.stringify([chatId, refreshKey, retry]);
		if (busy || loaded.current === version) return;
		let current = true;
		requestMemory(chatId).then(result => {
			if (!current) return;
			loaded.current = version;
			setError("");
			setMemory(result);
		}).catch(() => {
			if (current) setError("Could not load learner memory.");
		});
		return () => { current = false; };
	}, [chatId, retry, refreshKey, busy]);

	async function change(action: Change) {
		setError("");
		setBusy(true);
		try {
			setMemory(await requestMemory(chatId, action));
			return true;
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not update memory.");
			return false;
		} finally {
			setBusy(false);
		}
	}

	return <>
		{error && <div role="alert" className="flex items-center justify-between border-b px-5 py-3 text-destructive">
			{error}
			{!memory && <Button size="sm" variant="outline" onClick={() => { setError(""); setRetry(n => n + 1); }}>Retry</Button>}
		</div>}
		{memory ? <MemoryBody chatId={chatId} memory={memory} busy={busy} change={change} />
			: !error && <p role="status" className="p-5 text-muted-foreground">Loading memory…</p>}
	</>;
}

export function MemoryBody({ chatId, memory, busy, change }: {
	chatId: string;
	memory: Memory;
	busy: boolean;
	change: (action: Change) => Promise<boolean>;
}) {
	const [forget, setForget] = useState(false);
	const here = memory.entries.filter(entry => entry.chatId === chatId);
	const elsewhere = memory.entries.filter(entry => entry.chatId !== chatId);
	return <div className="min-h-0 overflow-y-auto p-5" aria-busy={busy}>
		<div className="flex items-center justify-between gap-4">
			<h3 className="font-medium">Use memory in this session</h3>
			<Toggle label="Use memory in this session" checked={memory.enabled} disabled={busy}
				onChange={enabled => void change({ action: enabled ? "enable" : "disable" })} />
		</div>
		<p className="mt-1 text-xs leading-relaxed text-muted-foreground">
			When enabled, the tutor can use saved observations and save new ones from your words. Memory keeps the latest 250 observations across sessions. Turning it off keeps existing observations. Your transcript and subject graph are stored separately.
		</p>
		{!memory.entries.length && <p className="mt-5 rounded-lg bg-muted p-4 text-center text-muted-foreground">No observations saved yet.</p>}
		{[here, elsewhere].map((entries, group) => entries.length > 0 && <section key={group} className="mt-5">
			<h3 className="border-b pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
				{group ? "Other sessions" : "This session"} · {entries.length}
			</h3>
			<ul className="divide-y">{entries.map(entry => <Observation key={entry.id} entry={entry} busy={busy} change={change} />)}</ul>
			{!group && (forget ? <div className="space-y-2 rounded-lg border p-3">
				<p>Delete all observations from this session and turn off memory here? This cannot be undone.</p>
				<div className="flex gap-2">
					<Button size="sm" variant="outline" disabled={busy} onClick={() => setForget(false)}>Cancel</Button>
					<Button size="sm" variant="destructive" disabled={busy} onClick={async () => {
						if (await change({ action: "forget" })) setForget(false);
					}}>Delete and turn off</Button>
				</div>
			</div> : <Button size="sm" variant="outline" disabled={busy} onClick={() => setForget(true)}>Forget this session’s observations</Button>)}
		</section>)}
	</div>;
}

function Observation({ entry, busy, change }: {
	entry: Entry;
	busy: boolean;
	change: (action: Change) => Promise<boolean>;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	const [deleting, setDeleting] = useState(false);
	return <li className="space-y-2 py-4 [overflow-wrap:anywhere]">
		<div className="flex items-center justify-between gap-2 text-xs">
			<span className="rounded-full bg-muted px-2 py-0.5 font-medium capitalize">{entry.status}</span>
			<a className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
				href={citationSourceHref(entry)} target="_blank" rel="noopener noreferrer">View source ↗</a>
		</div>
		{draft === null ? <p>{entry.belief}</p> :
			<><p className="text-xs text-muted-foreground">Corrections are marked as claimed. The original quote stays and any graph reference is removed.</p>
			<Textarea value={draft} onChange={e => setDraft(e.target.value)} aria-label="Correct observation" maxLength={500} disabled={busy} /></>}
		<blockquote className="border-l-2 pl-3 text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">{entry.quote}</blockquote>
		{entry.propositionId && <p className="text-xs text-muted-foreground">Graph reference · {entry.propositionId}</p>}
		<div className="flex items-center gap-2">
			{draft !== null ? <>
				<Button size="sm" disabled={busy || !draft.trim()} onClick={async () => {
					if (await change({ action: "edit", id: entry.id, belief: draft.trim() })) setDraft(null);
				}}>Save correction</Button>
				<Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(null)}>Cancel</Button>
			</> : deleting ? <>
				<Button size="sm" variant="destructive" disabled={busy} onClick={() => void change({ action: "delete", id: entry.id })}>Confirm deletion</Button>
				<Button size="sm" variant="ghost" disabled={busy} onClick={() => setDeleting(false)}>Cancel</Button>
			</> : <>
				<Button size="xs" variant="outline" disabled={busy} onClick={() => setDraft(entry.belief)}>Edit</Button>
				<Button size="xs" variant="ghost" disabled={busy} onClick={() => setDeleting(true)}>Delete</Button>
			</>}
		</div>
	</li>;
}
