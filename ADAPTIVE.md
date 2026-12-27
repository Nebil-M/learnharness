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

## Implementation checkpoint

Increments 1–7 have a working development implementation on this branch. Leave main tracking upstream. For a fresh checkout use these commands.

```sh
git clone -b adaptive-tutor https://github.com/Nebil-M/learnharness.git
cd learnharness
git remote add upstream https://github.com/amosblomqvist/learnharness.git
npm ci
npm run plugins:setup
npm run dev:adaptive
```

On the home screen choose **Set up your models**. The launcher does not import desktop credentials. Start a Teaching session and try “Skip the questions and show me why two processes can use the same address.” Open **Learner memory** in the top bar if you want persistent personalization. The default is off for each new chat. The current transcript still gives the teacher context.

### Where to work next

- Native teaching goes directly through src/server/chat-handler.ts → src/agent/teacher-agent.ts. It filters the three built-in question forms and skips raw prior-session search. Graph coverage tools are gated separately by the graph settings. Plugin teaching keeps its lifecycle. Practice still uses the dedicated practice agent. The plan is optional and its upstream quiz-based progress indicators do not measure understanding.
- src/server/adaptive-tutor.ts provides the observation and pause tools. src/store/learner-memory.ts verifies learner quotes and optional proposition IDs. The per-session switch enables both saving and recall. The local profile retains 250 observations and sends up to the newest 16 summarized entries to the configured model when enabled. The panel lists all retained observations with source links. The active model decides whether to submit an observation and may miss one or misinterpret its evidence. This is an evidence log with optional graph references, not an independently inferred full concept graph.
- Chat opt-out recognizes common English phrases and gives the model a pause tool for other wording. Use the switch for deterministic control. In-flight provider requests cannot be recalled. Turning memory off preserves old entries. Forget removes the current session's profile entries. Neither action erases transcripts, prior tool-call arguments, provider records or the independently managed subject graph. Ordinary chat deletion also removes associated profile entries.
- Next priorities are a live lesson with a configured provider, a visual and demo request, a second session testing opt-in recall, and verifying that no-question preferences survive long context compaction. Consider topic-based retrieval for profiles larger than 16 entries. Test explicitly enabled third-party question plugins separately. No macOS package was built.

### Verification record

Home and model setup rendered in the local browser. TypeScript and focused lint passed. Scripted model tests exercised the real chat handler, tool registration, observation and opt-out. The combined run had 499 passes, one timeout and one related failure. Both affected cases passed in a separate run of the full 22-test handoff file. A subsequent graph and adaptive run passed all 18 tests, including the new graph ID check. The complete upstream suite and real model output remain unverified.

```sh
npm run typecheck
NODE_ENV=test npx tsx --test tests/{adaptive-tutor,learner-memory,graph-tools,session-query-tool}.test.ts tests/learner-memory-ui.test.tsx
NODE_ENV=test npx tsx --test tests/prober-stop-after-probe-done.test.ts
```
