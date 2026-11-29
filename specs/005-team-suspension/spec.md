# Suspend and call back a managed Team work item

- **Feature** 005-team-suspension
- **Tracking** COU-12, discovered in COU-7
- **Baseline** Council `e8974841558641faaa9aecab7386fa7001928137`
- **Status** Proposed for independent review

[Implementation plan](plan.md) · [Callback contract](contracts/callback.md) · [Tasks and acceptance checks](tasks.md)

## Baseline evidence

Team archives a completed turn, verifies shutdown of its managed process and tells the role to end immediately once its remaining work has been handed off. A later Team call uses a fresh session. Its brief can identify the calling teammate and the latest archived turn of the same role. The simulated Team test verifies shutdown after the saved handoff with an independently started peer job. [Team call and brief](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/lib/team.js#L17-L62) · [Team regression](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/tests/team.test.js#L37-L105)

The worker records the result and `completed` before shutdown. The work item projects `result_ready` while the child can still have work. The later Team call owns a separate job. The existing user-input pause preserves the live terminal. [Worker ordering](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/lib/job-worker.js#L470-L553) · [Work item projection](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/lib/work-items.js#L145-L181)

## User stories

### US1 · End the process and leave the attempt open

A managed role delegates one child task, saves a checkpoint when no actionable work remains and ends its current turn. Council confirms the parent process is off while the child can still run. Workspace shows the child and next action and a second client can read the same waiting attempt.

### US2 · Call the same role back from the child

The bound child explicitly asks Council to call back its supervisor with a result or a decision request. The request can be recorded before the parent finishes shutting down or before the child's evidence is ready. Once the durable prerequisites are verified, Council starts one fresh parent process on the original logical attempt without operator action. Its brief supplies the exact checkpoint and child handoff. The child's completion alone gives no authority to start.

## Requirements

| ID | Requirement |
| --- | --- |
| FR-01 | Before child dispatch, bind one continuation to the canonical local project and machine, item, cycle, work revision, original logical attempt, parent segment and role, and one child session and role. Verify both managed-turn identities through the authorized runtime channel. The generation is addressable as soon as the child is bound. |
| FR-02 | Commit the parent's structured checkpoint before asking for shutdown. Require exact completed-turn evidence and process identity. Persist verified parent exit before activation. Unconfirmed stop remains actionable and ineligible. The parent ends its turn and its worker exits once safe settlement is complete. |
| FR-03 | Keep the attempt open while waiting. The checkpoint cannot enable review or closure. The bound child can run independently of the stopped parent. Reads, passive child completion, timers and polling create no callback authority. An unattended callback requires the child's committed explicit request. |
| FR-04 | Admit an explicit request from the bound authorized child while its managed turn is live. Pin one typed `child_result` or `decision_request` handoff. Request and evidence may arrive in either order. Read-back of an accepted request uses saved authority evidence even after the child exits. Revalidate current authority, scope, revision and the original deadline before activation. |
| FR-05 | Persist request, evidence identity, child settlement and parent stop as separate durable facts. The settling worker or bounded runtime executor consumes an eligible pending request. Restore eligible pre-Start requests after runtime restart. Recovery distinguishes an accepted request from an uncertain Start. |
| FR-06 | Keep one immutable request and one exclusive Start per generation. Same request and bytes recover the receipt. Competing requests and ambiguous Start or launch acknowledgements cannot authorize another start. Expiry preserves the handoff and next action without a launch. |
| FR-07 | Start a fresh process with the same role and preserved permissions. Supply the criteria revision, source attempt and segments, checkpoint, verified child handoff and provenance, and remaining action or decision. Only the resumed segment's final result can make the attempt reviewable. |
| FR-08 | Preserve borrowed terminals and user input prompts. A decision request is a typed handoff. The child ends its turn when no other work remains. Never stop an unverified, blocked or borrowed process to manufacture a callback. Keep older results readable and new checkpoints non-final for old readers. |

## Success criteria

- **SC-01** An isolated Core observes the parent PID gone and its worker exited while the child is still live. Another client can read the same open item and attempt, next action and child identity without triggering a launch.
- **SC-02** Without a human action, one child request resumes the parent once on the same attempt for either handoff kind. Test both request/evidence orders and both positions of parent shutdown. Record the new PID, exact checkpoint and child context, and final Workspace result.
- **SC-03** After a lost receipt or restart, authorized pre-Start work survives. Passive reads and child completion without a request cause zero starts. Concurrent consumers create at most one resumed process. Uncertain Start, invalid callers and expired generations cause zero further dispatches.
