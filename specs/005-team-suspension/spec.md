# Suspend and call back a managed Team work item

- **Feature** 005-team-suspension
- **Tracking** COU-12, discovered in COU-7
- **Baseline** Council `e8974841558641faaa9aecab7386fa7001928137`
- **Status** Proposed for independent review

[Plan and interface sketch](plan.md) · [Tasks and acceptance checks](tasks.md)

## Baseline evidence

Team already archives a completed turn, verifies shutdown of its managed process and tells the role to end immediately when all remaining work has been handed off. A later Team call uses a new session. Its brief can identify the calling teammate and the latest archived turn of the same role. The existing simulated Team test verifies shutdown after the saved handoff while an independently started peer job exists, then verifies a fresh call with the earlier turn reference. [Team call and brief](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/lib/team.js#L17-L62) · [Team regression](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/tests/team.test.js#L37-L105)

The worker records `completed` and the result before shutdown. The work item linked to that job immediately projects `result_ready` and can enter review even if the subordinate has work left. There is no durable wait generation tied to that work-item attempt and child, or callback that continues the same attempt. A fresh Team call can read archived context but owns a different job. The existing input pause retains the same live terminal for an operator prompt. [Worker ordering](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/lib/job-worker.js#L470-L553) · [Work item projection](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/lib/work-items.js#L145-L181)

## User stories

### US1 · End the process and leave the attempt open

A managed role delegates one bounded child task, saves a checkpoint once no actionable work remains, and ends its current turn immediately. The operator sees which child is outstanding and the next action. Council confirms the parent process is off while the child can still run. Reopening Council from another client recovers that wait without launching anything.

### US2 · Call the same role back explicitly

After a verified child outcome, the operator explicitly requests a callback from the original work item. The same logical attempt continues in a fresh managed process. Its brief references the exact checkpoint and child result and identifies the remaining decision or action. Repeating the same request after a lost acknowledgement recovers the original receipt. A read or child completion alone launches nothing.

## Requirements

| ID | Requirement |
| --- | --- |
| FR-01 | Bind one waiting generation to the canonical local project and machine, item, cycle, work revision, logical attempt, managed role snapshot, parent segment, and one subordinate session. Require a verified child relation and the live managed caller bound to the parent segment for a checkpoint. |
| FR-02 | Durably commit structured progress, decisions, unresolved work, and the next action before requesting shutdown. Require completed-turn evidence and verified process identity. Confirm parent exit and persist it before advertising callback eligibility. Record an unresolved shutdown as attention and leave recovery visible. |
| FR-03 | Keep the item lifecycle open and the logical attempt active while waiting. Show the child and next action. The checkpoint is inspectable and cannot become a reviewable result or authorize closure. The child remains independent. A blocked, failed or expired child stays visible with the next action and cannot qualify an ordinary callback. Once no active work remains in the parent, end the turn and exit its worker after safe settlement. Waiting requires no live parent participant, timer, poller, or implicit dispatch. |
| FR-04 | Require an explicit callback from the authorized local operator in the first increment. Admit only the original wait generation with the parent's process confirmed off, a valid durable child result, current revision and role authority, and time remaining under the original deadline. Reject mismatch, revocation, expiry or stale approval without a start. |
| FR-05 | One immutable request and exclusive Start fence per wait generation. Same request and bytes recover the original outcome. Different requests cannot compete past the fence or create another segment. Reconcile possible delivery against its original job and process receipts. An unproven or ambiguous Start remains visible and cannot authorize a resend. |
| FR-06 | A callback uses a fresh process with the same managed role and preserved permissions. Supply the original criteria revision, bounded checkpoint, verified child result and provenance, parent/child/callback identifiers, and next action. Preserve the original binding, history and deadline. Only the final resumed result can make the attempt reviewable. |
| FR-07 | A user input prompt or borrowed terminal keeps its existing behavior. Never shut down live work that is blocked, unconfirmed or borrowed. Store only bounded checkpoint evidence in the originating project. Protect older records and clients from treating a checkpoint as a final result. |

## Success criteria

- **SC-01** An isolated Core observes the parent PID gone and its worker exited while the child is still running, with the same open item and attempt recoverable from a new client. The wait status includes a next action and produces zero background restarts.
- **SC-02** A single explicit callback produces one fresh parent segment, linked to the original attempt. Its receiver can use the exact checkpoint and child result. The final result is readable from Workspace and leads to the normal review path.
- **SC-03** Concurrent claims, process replacement, restart and a lost Start reply preserve a single dispatch at most. A wait with an unverified stop, stale binding, user input prompt or expiry produces zero callback dispatches and retains its evidence.
