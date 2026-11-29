# Managed callback contract

## Binding and authority

Council creates the continuation before dispatching the expected child. Its immutable binding includes canonical machine and project, item and work revision, logical attempt, generation, parent role and segment, reserved child role and session, evidence slot and original deadline. The engine determines the origin. Input IDs select a record and carry no authority.

Child submission requires an attached managed-turn capability and a verified terminal/process identity, including creation observation, job, turn, role and project. Verify the child has permission to call its bound supervisor and commit that authorization receipt with the request. Activation revalidates the saved receipt and current role, revocation, scope and revision. The child process can already have exited. Ordinary read privileges may inspect a receipt. An exited or unbound caller cannot originate or amend a request. CLI or MCP submission uses the capability-bearing runtime channel and does not grant filesystem write permission.

## Requests and typed evidence

| Action | Required fields and result |
| --- | --- |
| Reserve binding | Authorized parent delegation publishes one generation, child job and evidence slot before the child can run. Council returns the binding to both roles in their approved context. |
| Submit parent checkpoint | Active managed parent submits request ID, generation, structured progress, decisions, unresolved work and next action. After durable acknowledgement the parent ends its turn when no other work remains. A possible write without a receipt calls for inspection before shutdown. |
| Request callback | Active bound child submits generation, stable request ID, typed kind and reserved evidence-slot ID. Immutable receipt identifies original item/attempt, request, kind, expiry and projected phase. The child can submit before the parent checkpoint or before evidence. After its handoff it can end its turn without waiting for the parent to start. |
| Submit evidence | Active bound child commits one immutable handoff to the slot. `child_result` carries a result summary, next action and any opaque references to engine-verified evidence. `decision_request` carries a question, reason, optional options and recommended next action. Evidence can precede or follow the request, or commit in the same write as an explicit request. Receipt includes kind, digest and source. |
| Settle child turn | The child worker correlates the handoff to a verified completed turn in the original child run. For `child_result`, bind the sealed handoff digest and the original durable final result reference and digest to that settled turn. For `decision_request`, seal the structured handoff as the completed turn's evidence and keep the decision unresolved. A child blocked for operator input has not yielded a handoff. An owned child that has yielded uses the existing completed-turn shutdown and does not stay alive waiting for a callback. |

Submission requires the reserved child session, turn and generation. Conflicting kind or content cannot replace a request or sealed evidence. A role with no remaining work finishes its handoff and ends its turn. Output text, evidence alone and ordinary child completion confer no launch authority.

## Activation, receipts and inspection

A pending callback is eligible only when all facts are durable in the same valid generation.

- Explicit authenticated child request, matching handoff digest and verified settlement of the child's bound turn.
- Parent checkpoint and verified exit of its exact owned process. The original attempt is open at the bound work revision.
- Remaining time under the original deadline, current role permissions, valid scope and no revocation, Start, or unresolved stop or integrity evidence.

The event writer or runtime restart executor uses the [bounded claim](../plan.md#event-delivery-and-restart). Start is exclusive per generation and fixes a deterministic parent segment ID. Launch requires positive acknowledgement of the claimant's own Start. Never issue a replacement after a possible Start. Read back only the original job and terminal receipts to report verified `resumed` or `start_uncertain`.

| Read or operator action | Behavior |
| --- | --- |
| Show or reconcile | Return current phase, item/attempt/child IDs, original request, parent power, evidence status, expiry and next action. Inspect original receipts only. A read can report expired or uncertain without dispatch. |
| Recover pending callback | Optional explicit operator action targets an already accepted child request. It can run the same bounded claim while verified eligible and pre-Start. It cannot create or replace the request or replay Start. Ordinary operation requires no operator action. |

A matching request ID and identical immutable fields return the original receipt and current projection. Changed bytes or kind under the same ID, a stale generation, or a different ID targeting the occupied generation yield conflict. Expiry preserves facts, identifies missing prerequisites, and points to the work-item lifecycle if a fresh attempt is appropriate. Ambiguous Start stays uncertain after expiry. Expiry leaves unrelated or blocked terminals available.
