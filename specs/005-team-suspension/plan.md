# Implementation plan for Team suspension and callback

**Review gate** COU-12 requires independent approval of this proposal before implementation. COU-7's real Codex smoke uses the currently released path and verifies ordinary completion separately.

## First increment

Use one local managed parent and one linked managed child, with one waiting generation and one callback segment. The operator requests the callback after final child evidence is available. An agent-originated callback request, multiple children, repeated waiting generations and automatic wake-up are outside this increment. Preserve the original deadline. Cross-platform repository tests exercise the storage and wire paths. The native gate uses an isolated local Core and deterministic participants before any further real-agent run.

## Durable state and authority

| State | Evidence and behavior |
| --- | --- |
| `running` | Original item attempt and parent segment are bound to project, role, process and accepted definition. The child claim must identify a managed session started by this parent. |
| `checkpoint_committed` | Versioned append contains child binding, progress, decisions, unresolved questions and next action. Save before shutdown. Require the current owned process identity and a completed turn correlated with the committed checkpoint. |
| `awaiting_callback` | Parent stop receipt proves the exact process is gone. Worker settles and exits. Status and result reads never start a process. Child result may arrive while Council is closed. |
| `callback_started` | Explicit authorized request claims one exclusive Start fence for the original generation. Deterministic callback segment identity is committed first. Launch only after the claimant receives a positive acknowledgement of its own Start. |
| `resumed` | Distinct process and terminal identity are verified with receipts. The resumed segment writes to the same logical attempt under the preserved deadline. |
| `final` or attention | Final resumed capture can yield `result_ready`. On uncertain stop/Start, keep evidence and expose read-only reconciliation. Failure or expiry stays actionable and cannot authorize another launch by default. |

Reuse the validated work-item attempt and journal for origin and revision, Team's caller and role verification for managed identity, and Herdr's terminal identity and completed-turn guard for actual shutdown. A caller-supplied address, role label, path, marker in the terminal screen or actor string cannot grant authority. Validate a fresh authority and capability context for the installed local operator action. Agent checkpoint submission must use the authorized runtime channel for the managed turn. A read-only model's sandbox permissions stay in force. Do not adopt a borrowed process, interrupt an input wait, weaken formal voting, or use a screen capture as a control request.

Serialize checkpoint, stop observation, callback claim and final attempt projection against the same wait generation. Store typed, bounded content and immutable references or digests for the checkpoint and child evidence, with no arbitrary file path from callers. Record parent segment and child job identities plus a stable callback receipt. Issue a fresh lease for the callback process after revalidating role, origin and revision. An incomplete write keeps the previously valid state or an explicit uncertain status. A reconciliation read uses the original segment only. It never starts or sends. Child completion and deadline expiration need no scheduler.

## Interface sketch

| Surface | Proposed contract |
| --- | --- |
| CLI and MCP checkpoint | A managed caller submits generation-bound structured checkpoint content through the authorized runtime. Reply identifies the item, attempt, child and checkpoint. Same request and payload return the saved receipt. Conflicting content, foreign child or missing process binding gives zero stop requests. |
| CLI and MCP callback | A capability-gated local operator submits item, wait generation, expected revision and stable request ID. Scope/role and child evidence resolve inside Council. Positive reply returns the original attempt, callback segment and current phase. Missing prerequisites or invalid authority return typed attention/conflict without dispatch. |
| Workspace and read surfaces | Show wait, child, next action and off/unconfirmed state. Preserve the old `in_progress` projection for a wait, with an additive continuation detail. Expose a single explicit Callback action once eligible. Keep normal review actions unavailable until the resumed segment provides the final result. |
| Existing data and old readers | Older completed jobs retain their current results. No migration infers a wait by reading transcripts. Version new state so older readers cannot convert a checkpoint into a completed result. Existing ordinary callbacks, input pauses and portable work items retain their prior meanings. |

The resumed brief contains the original item and criteria reference, stable attempt, prior segment and callback IDs, source child and verified evidence, checkpoint summary, decisions and unresolved work, and the next action. It contains no credentials, whole transcript or unfiltered local environment. Treat quoted child output as evidence, separate from the approved task instructions.
