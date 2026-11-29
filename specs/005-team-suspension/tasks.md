# Tasks and acceptance checks

**Branch scope** Specification only until independent review. First implementation proves one managed child and one waiting generation within the original deadline.

| Task | Outcome |
| --- | --- |
| T001 | Freeze the [callback contract](contracts/callback.md), turn-capability proof and journal version. Demonstrate a bounded startup/restart executor hook separate from normal reads. |
| T002 | Implement authorized parent checkpoint, child binding, evidence publication and verified child settlement. Guard shutdown by current process identity and preserve input waits. |
| T003 | Admit explicit child requests, coordinate last-event activation and startup recovery, claim exclusive Start, and recover receipts idempotently. Reject replay after ambiguous Start. |
| T004 | Project wait and outcome via CLI/MCP/Workspace. Preserve older records, same-scope next action and review/closure gates. Optional operator recovery acts on the accepted request only. |
| T005 | Run the failure matrix and an installed-package native Core check with deterministic participants. Record genuine child-initiated activation and process exit. Require separate authorization for any real-model expansion. |

## Acceptance matrix

| Check | Evidence required |
| --- | --- |
| A01 · Existing behavior | Simulated Team regression verifies archive and stop after completed turn, a later call with a separate job, and no automatic follow-up. Verify baseline work-item result projection. |
| A02 · Parent off, work open | Save a checkpoint with the child still live. Observe parent PID absent and worker wait with reason exit. Read the same open item/attempt from another client with zero launches. Then settle the child without a request and observe zero launches again. |
| A03 · Child request first | Bound child commits its request before parent checkpoint/stop and before evidence. The child supplies evidence, settles and exits before the delayed parent stop receipt. Verify one callback when stop is committed, with no operator action. |
| A04 · Parent and evidence first | Parent has verified exit, and the active child publishes evidence before its explicit request. Confirm zero starts before the request and before verified child settlement. The child settles its turn and ends without waiting. Verify one new parent PID on the same attempt. |
| A05 · Remaining orders and decision handoff | Exercise all six orders of request, verified parent off and evidence publication under deterministic transitions. Keep child mutations on the active authorized turn. Vary which settlement event is last. Run both handoff kinds. Verify exact checkpoint, child evidence, criteria and next action, including an unresolved decision. No automatic child turn. |
| A06 · Acknowledgement and process loss | Lose the request reply after commit. Exit both participants. Crash writer/executor before signalling with all prerequisites saved. Restart the runtime and verify one unattended pre-Start claim. Race consumers, retry the same request and reject conflicting ID or payload. |
| A07 · Start uncertainty | Fail before/after launch with a committed Start and lose the Start acknowledgement. Reconcile only the original segment. Assert zero replacement launches after restart, deadline expiry or operator recovery. |
| A08 · Authority and expiry | Exercise wrong/revoked child, untrusted channel, same-named foreign project, stale revision or role, damaged/mismatched evidence, missing stop receipt, reused PID/address and blocked or borrowed processes. Assert zero invalid starts. At deadline equality with a pending callback, verify the saved receipt, expiry and next action without a launch. |
| A09 · Lifecycle and compatibility | A wait cannot enable review or closure. A final resumed result can. Preserve legacy reads, input pauses and ballot authority. An ordinary Workspace, CLI or MCP read never runs the executor. |

Keep simulated, native deterministic and real-agent evidence separate. Record ordered events, timestamps, original attempt and generation, parent and child segments, request and Start receipts, process states and unresolved effects.
