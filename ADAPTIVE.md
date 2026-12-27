# Adaptive tutor · implementation and handoff

Work on adaptive-tutor (origin Nebil-M/learnharness, upstream amosblomqvist/learnharness, baseline b7b325f9, 0.9.3). The separate installed app is 0.7.0. Avoid touching its bundle, auth, data and update configuration. The requested delivery covers 1–7. Leave release work for later.

## Run and resume

Use Node 24, npm ci, npm run plugins:setup (wait until complete), then npm run dev:adaptive. Open http://localhost:3117. Change PORT if occupied. The launcher isolates auth and data in ignored .adaptive/ and hides environment keys. Configure a model via Settings for live lessons. Never commit credentials or chat records. Check git status and git log before resuming. Run npm run typecheck, focused NODE_ENV=test npx tsx --test tests/<file>.test.ts, then npm test for full regression work. Use temporary LH_DATA_DIR and LH_AUTH_FILE for fixtures. Stop dev before restarting it in the same checkout.

## Eight increments and acceptance checks

1. **Independent baseline** · Fork and retain upstream, install locked dependencies and core plugins, isolate persistent storage, launch web dev. Verify home, settings and empty chat list, graph, probe and prompt tests with no provider call.
2. **Start teaching immediately** · Route native teaching in src/server/session-kinds.ts and chat-handler.ts to teacher on turn one. Keep practice and plugin sessions intact. Disable blocking question tools for conversational lessons. Preserve visual, PDF, file, graph, research and plan tools. Confirm no fabricated probe_done, quiz or plan is necessary for a plain reply.
3. **Corrective teaching** · Replace conflicting doctrine in src/agent/system-prompt.md and prompts/teacher, audit shared fragments. Preserve useful source, accuracy and visual guidance. Begin from the learner’s explanation, keep valid reasoning, isolate the first broken link and show a small counterexample, then rebuild. Test the swapping vs virtual memory example.
4. **Consent and conversation** · Use plain text. A broad request permits one optional invitation about related prerequisites. A direct request starts teaching. Accept partial answers, tangents, skip and no questions. Explicit diagnostic requests allow one free response at a time. Test reversals mid-session and avoid repeated invitations.
5. **Model the learner** · Use the transcript for in-session reasoning. Distinguish claimed, demonstrated, uncertain and contradicted beliefs. Never turn coverage or a tutor explanation into mastery. For optional durable observations require a genuine learner quote and source session. Reject invented evidence and deduplicate. Test a correction of a previously held belief.
6. **Consent and recall** · Add a separate learner store under PATHS.data and a server API. Require per-chat opt-in before automatic writes. Keep linked subject proposition IDs optional, check provenance and retrieve bounded context as data. Support inspection, correction, deletion and revocation. Test disabled writes and isolation between sessions. Distinguish learner memory from upstream transcript and subject graph storage.
7. **Integrate and inspect** · Expose learner controls from the session, including evidence and links. Check direct teach can use visual, demo, PDF and graph tools without quiz setup. Exercise API, UI, prompt composition and mock conversation. Record untested live-provider paths for the next developer.
8. **Later release** · Test real provider conversations with consent, interruption, opt-out and restart, generated SVG rendering, interactive demo and imported PDF. Run complete suite, reconcile upstream assumptions, verify migrations and accessibility. Use a separate Electron app ID and storage, configure updates, build and sign only when requested.

## Product checks

- “Teach me now, skip prerequisites” should yield content without intake.
- “I think virtual memory means swapping” should preserve the useful insight and show two independent address spaces.
- “Ask me what I know” then “skip” should resume teaching with no form to dismiss.
- “I know vectors” is a claim. Correct application is stronger evidence. Silence is unknown.
- “Do not remember this” should prevent further learner profile writes. Verify actual persisted state.
- “Show me visually” should reach the existing visual tools directly.
