# Tasks and acceptance checks

**Branch scope** Specification only until independent review. Before implementation, capture test identifiers and the working role permissions in the pilot.

| Task | Outcome |
| --- | --- |
| T001 | Confirm with the owner that an explicit operator callback and the original deadline are the first-increment defaults. Freeze wire envelopes and the journal version before coding. |
| T002 | Implement authenticated managed checkpoint and durable stop/reservation states. Cover exact-turn identity, a child that can outlive the parent, restart/read, and no final result from a checkpoint. |
| T003 | Implement explicit callback reservation, exclusive Start, stable segment and context, and bounded read-only reconciliation. Cover replay, collision, expired or stale readback, durability faults, and PID/address reuse. |
| T004 | Add CLI, MCP and Workspace projections. Keep current results readable, show state and next action in the same project, surface one eligible action, and preserve the existing review gate. |
| T005 | Run simulated failure checks and an isolated native Core fixture gate. Exercise the installed Workspace create, wait, process exit, explicit callback and final readback. Review evidence before expanding to a real agent. |

## Acceptance matrix

| Check | Evidence required |
| --- | --- |
| A01 · Existing behavior | Baseline Team regression confirms archive and stop after completed turn, a fresh Team call and no automatic follow-up. Record it as simulated transport. Observe the ordinary `result_ready` projection independently of child progress. |
| A02 · Parent really off while incomplete | Bind and start the child. Capture parent turn/PID and durable checkpoint, parent exit and worker wait with reason exit while the child is live, and the same item/attempt still open. Reopen with no launch. Read next action from two clients. |
| A03 · Explicit callback | Finish child while parent is off. Show zero automatic starts. Request callback once. Verify same logical attempt, fresh segment/PID, child evidence and exact checkpoint, role/permissions, remaining action, and final handoff. |
| A04 · Duplicate and uncertain delivery | Race callbacks with same and different IDs. Lose replies before and after Start. Restart and repeat read/reconcile. Assert only the winner can start and an uncertain result never causes a second dispatch. |
| A05 · Fail closed | Exercise stale work revision, different same-named project, wrong child, corrupt checkpoint, role removal, expiry, confirmed input pause, borrowed process and reused PID/address. Assert zero invalid stops or callbacks, unchanged evidence, and visible recovery guidance. |
| A06 · Lifecycle | Verify a wait is inspectable but cannot enable review/closure. Finishing the resumed segment enables normal review. Preserve legacy records and formal ballot authority. |

Report separately the simulated checks, the native transport with deterministic participants, and any later real-agent test. Evidence includes event order and timestamps, item/attempt/segment/child/request IDs, verified process states, saved receipts and any unresolved side effect.
