# Implementation plan for Team suspension and callback

**Review gate** Independent review of COU-12 precedes implementation. The COU-7 Codex smoke verifies ordinary completion on the released path separately.

## First increment

One local managed parent, one bound managed child, one waiting generation and at most one fresh parent segment within the original deadline. The child explicitly calls back for a result or a decision. An optional operator recovery command may settle an already authorized pre-Start request. Further child turns, additional waiting generations and periodic services are outside this increment. The native gate uses an isolated local Core and deterministic participants before any further model test.

## Durable records and execution

| Fact or phase | Durable behavior |
| --- | --- |
| `bound` | Before launching the child, persist origin, attempt, reserved child session and evidence slot. Grant callback submission to the matching managed child turn. It can submit before the parent's checkpoint. |
| `checkpoint_committed` / `parent_off` | Parent checkpoint precedes the stop attempt. The exact owned parent's verified exit yields `parent_off`. Persist an unconfirmed stop separately. The parent worker can exit after settlement. |
| `request_accepted` / `evidence_committed` / `child_settled` | The explicit request fixes its instruction and expected evidence kind. The child can commit the evidence before or after the request. Its worker records proof of the completed turn and submitted handoff before its own normal exit. |
| `callback_ready` | A relevant write reevaluates the durable facts under the generation's serialization boundary. The last verified prerequisite can publish readiness in the same mutation. Bounded startup recovery can reconstruct readiness from those facts. Both require the explicit request. |
| `callback_started` / `resumed` | An executor claims one durable Start for a deterministic segment. Only the claimant with positive acknowledgement can launch. Save the verified new process and terminal receipt. An ambiguous Start or launch blocks replay. |
| `final`, expired or attention | Final resumed capture can enable normal review. Missing proof, revoked authority, stale generation or expiry preserves evidence and displays next action without a new start. |

Store facts in a project-local append-only journal with an exclusive generation mutation boundary. An event can contain both a prerequisite and its ready marker. Pin role permissions, identity evidence, content digests and bounded typed fields. Bind receipts to the original machine/project, item and attempt. Apply hardened filesystem publication and fail closed on an ambiguous or damaged write.

### Event delivery and restart

1. Request acceptance, verified parent exit and child evidence/settlement commit before signalling the executor. Participants can end their turns after their own handoffs. The settlement worker tries the bounded executor after its write. Repeated signals can request another queue inspection and carry no launch authority.
2. The last writer drains one eligible generation or hands off to an owned one-shot runner. If it crashes before handoff, a new Council runtime startup/restart entry point drains eligible pre-Start records for verified local projects. Implement and prove that hook separately from Workspace opening and ordinary CLI or MCP reads, including fresh process reads. There is no waiting model or periodic wake-up. While the runtime is down the committed request remains available for the next startup.
3. The executor revalidates the original deadline and every binding before exclusive Start and again before any model launch. A proven absent Start permits an eligible request to be claimed. A committed Start without a conclusive launch receipt permits inspection only. Restore a verified receipt from the original segment where possible.
4. At the original deadline, including equality, eligibility ends. Retain request, evidence and receipts. Views show expiry without a timer or dispatch. An uncertain Start stays uncertain after expiry. A further attempt requires a separate work-item lifecycle decision.

Reuse Team caller verification and add a turn-bound runtime capability. Labels, scalar addresses, project paths and terminal text cannot authorize checkpoints, callbacks or stops. Recheck revocation, work revision and evidence digest before launch. Agent permissions and existing formal review rules remain in force.

## Surfaces and compatibility

The [wire and authority contract](contracts/callback.md) defines the typed handoffs, readiness, receipts and operator recovery. Workspace shows the open wait, reason, child and next action through compatible `in_progress` or `needs_attention` plus additive continuation detail. It needs no operator callback on the ordinary path. CLI and MCP reads use the same durable view. New checkpoint records cannot project a completed result to older readers. Legacy jobs preserve completion, user input waits and independent Team calls.

The resumed brief carries the exact criteria reference, original attempt and segments, bounded checkpoint and verified child handoff, with a result or decision next step. Preserve the role's permissions. Child text is evidence. Exclude credentials, full transcripts and local environment dumps.
