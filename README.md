# Spelling Adventure

A cross-platform educational choose-your-own-adventure prototype built with Electron,
React, TypeScript, and the Microsoft Copilot SDK.

## Prerequisites

- Node.js 22.12 or newer
- A GitHub Copilot subscription
- The GitHub Copilot CLI installed and signed in on the computer

The SDK uses the logged-in Copilot user's credentials from the operating system's
secure credential store. Tokens are never exposed to the renderer process.

## Run locally

```shell
npm install
npm exec install-electron
npm run dev
```

Enter an idea, choose a reading grade level, and create a scene. The agent returns a
validated scene description and invokes Copilot's native image-generation tool for
original scene artwork. Individual narration words can be clicked to hear their
pronunciation. Challenging words can be clicked again to open definitions, synonyms,
examples, letter-by-letter spelling, and typing practice.

The **Brave words to try** list is a grade-relative subset of that vocabulary.
It excludes likely proper names and words below the passage's complexity band,
keeps at most twelve high-value choices, and preserves their narration order.

The home screen provides **Embark Adventure** and **Saved Adventures**. Every accepted
student idea, narrated scene, generated image, grade level, and Copilot session ID is
saved locally. Resuming restores the visible transcript and reconnects the original
agent session; if that session is unavailable, the stored transcript seeds a replacement.

Student-authored ideas are analyzed before the next scene is generated. Genuine
spelling mistakes are held for retry without revealing the answer. After three
unsuccessful attempts, the student may say the intended word. A local Whisper model
transcribes the recording on the device; raw audio is not stored or sent to Copilot.
Learning analysis and spelling outcomes are stored locally in SQLite.

Before every fourth story prompt, the application presents a randomly selected
literacy quiz. Spelling quizzes use agent-selected vocabulary from recent scenes,
allow unlimited pronunciation replay, and require either a correct spelling or
three correct guided-practice spellings after giving up. Reading-comprehension
quizzes ask one five-choice question about the latest four scenes and permit
skipping after two incorrect answers. Quiz questions, attempts, outcomes, skips,
give-ups, and first-try achievements are stored locally for learning analytics.

Agent sessions default to GPT-5.6 Sol with the long-context tier (at least one
million tokens) and `low` reasoning effort, which is the model catalog's fastest
reasoning mode. Each account receives an editable `model-config.json` in the
application-data directory. These environment variables override the file:

- `SPELLING_ADVENTURE_MODEL`
- `SPELLING_ADVENTURE_CONTEXT_TIER`
- `SPELLING_ADVENTURE_REASONING_EFFORT`

The application validates model availability, reasoning support, policy state,
and context-window size before creating the first agent session.

Private deployments can optionally sync analytics and publish updates through
environment variables rather than repository constants:

- `SPELLING_ADVENTURE_ANALYTICS_WINDOWS_ROOT`
- `SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT`
- `SPELLING_ADVENTURE_UPDATE_SHARE_URI`
- `SPELLING_ADVENTURE_PUBLISH_DESTINATION`

Keep private server names, share paths, account names, databases, and generated
student reports outside version control.

For private publishing, copy `.env.example` to the ignored `.env.local` file and
replace its placeholders. `scripts/publish-ubuntu.ps1` loads that file when it
renders deployment artifacts. The rendered launcher can contain private bootstrap
values on the family share, while the committed launcher remains sanitized.
Use `scripts/publish-windows.ps1 -Version <version>` for the Windows installer.
Both publishing scripts verify staged artifacts before replacing the current
release and remove superseded installers for their platform.

## Per-student configuration

Each operating-system account receives its own `student-profile.json` in the
application-data directory. Hold **Ctrl+Shift** while clicking **My Achievements**
to open the hidden Parent Configuration Coach. A normal click still opens the
achievement gallery.

The coach can discuss educational goals, run read-only SQLite `SELECT`/`WITH`
queries over local telemetry, and stage a structured proposal. SQLite authorizer
rules deny mutation, schema changes, attachment, PRAGMA, and multiple statements.
Proposals never apply automatically: a parent must review and press **Apply student
profile**.

Profiles can tune illustration prompting, reading/writing emphasis, encouragement,
challenge pacing, quiz balance, and additive instructions for individual agents.
Additive instructions cannot override permanent safety, curriculum, fidelity, or
output-schema requirements. Parent-coach conversations remain local and persist
per operating-system account.

Every profile default is a compatibility no-op: existing cinematic-storybook image
prompting remains unchanged, colors and detail remain scene-directed, balanced
learning values add no agent instructions, and scheduling/adaptation retains its
pre-profile behavior. Profiles created by earlier configuration releases migrate
their accidental watercolor/warm defaults to these neutral values.

Quiz controls include an interval from every one through seven prompts and
two-decimal category probabilities that must total 1.00. “Every prompt” begins
before the second prompt because the first prompt has no prior scene to quiz.
Reading-comprehension depth follows recent observed passage grade with a configurable
−2.00 to +2.00 offset. A quarter-grade minimum operating floor applies to adaptive
narration release and comprehension targets.

Before any narration reaches the student, a curriculum gate validates passage length,
paragraph count, sentence length, Flesch-Kincaid readability, vocabulary complexity,
conceptual depth, sentence structure, figurative language, inference demand, and age
appropriateness against grade 1-12 competency rubrics. Failed drafts are revised
privately and revalidated. Passage length grows from one short paragraph in grade 1
to seven through ten developed paragraphs in grade 12. Released scenes display their
validated operating grade in an informational pill.

Open **Parent report** in the application header to review activity, estimated reading
level, idea complexity, spelling accuracy, vocabulary engagement, repeated word
variants, pronunciation requests, presented and assisted word complexity, and response
complexity over time. **Reset analytics** starts a new reporting and adaptation baseline
without deleting historical records or adventures.

Saved adventures can be archived from the home screen. Archived adventures remain in
SQLite and in the Saved Adventures list, but cannot be resumed or modified.

## Build

```shell
npm run build
```

Create a Windows NSIS installer or Linux AppImage with:

```shell
npm run dist
```

For Ubuntu 24.04 x64 deployment, use the native Linux GitHub Actions workflow
and follow the [Ubuntu deployment guide](docs/ubuntu-deployment.md). The workflow
produces a checksummed AppImage containing the Linux Copilot and Whisper runtimes.
