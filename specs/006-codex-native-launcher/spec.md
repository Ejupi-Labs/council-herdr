# Select native Codex on the execution machine

- **Feature** 006-codex-native-launcher
- **Tracking** COU-13 and COU-7
- **Baseline** Council `e8974841558641faaa9aecab7386fa7001928137`
- **Status** Frozen implementation proposal

[Machine configuration and launch contract](plan.md) · [Tasks and acceptance](tasks.md)

## Evidence

The installed Workspace created the read-only Codex work item, revision 1, with no job. On the same isolated Windows ARM64 Core, its stock `hc run -- codex --version` used the npm launcher and exited 1 when cmd could not resolve Node. The direct absolute Codex executable with `--version` and with `--no-daemon -s read-only -a never --help` both exited 0. Core reported the exact requested argv for both. Those controls used only version and help. The work item stayed in draft. [Stock recipe](https://github.com/Ejupi-Labs/council-herdr/blob/e8974841558641faaa9aecab7386fa7001928137/lib/recipes.js#L54-L63)

## User stories

- An operator installs Council on a Windows execution machine and selects the trusted native Codex binary. The installed Workspace can call a managed Codex role through Core with the same safeguards and lifecycle as its normal recipe.
- An invalid selection produces an actionable error and no assignment. Removing the selection restores normal command resolution.

## Requirements

| ID | Requirement |
| --- | --- |
| FR-01 | Read optional Codex selection from the operator-managed Council installation on the machine launching the Team participant. Unconfigured installations use the current `codex` executable name. Project data, role definitions, work-item inputs, generic agent CLI/MCP arguments and environment variables cannot choose an executable. |
| FR-02 | The configured target must be an existing compatible native Windows `codex.exe` at an absolute local path outside the project, resolved on that machine. Substituting it changes only the Codex recipe's argv[0]. All other arguments, readiness, assigned model, the role's permission, approval policy, process ownership and confirmed shutdown use the same pipeline. |
| FR-03 | Reject an invalid explicit selection before reserving a new work-item attempt. Recheck the pinned selection immediately before readiness spawn and again after readiness and terminal verification, at the first private delivery boundary. If revocation or an integrity failure wins before that boundary, preserve the attempt and expose zero private briefs. Once delivery may have occurred, reconcile the original session only. A damaged explicit policy cannot fall back to the stock launcher. |
| FR-04 | Keep the explicit selection local to the executing installation. Preserve it across managed upgrade unless the operator replaces or clears it, and keep it absent on ordinary fresh installs. |
| FR-05 | Use the normally packaged installed engine and a real Core for the native acceptance route. Separate the original stock failure, binary-only preflight, deterministic argv verification and any subsequent real-model gate. |

## Success criteria

- **SC-01** On a valid opted-in install, the Core reports the chosen native executable and the rest of argv matches the existing managed Codex recipe byte for byte through its readiness argument.
- **SC-02** Invalid selection causes zero model launches and sends for a new attempt, with a readable corrective action. Absent configuration preserves existing command discovery and other roles.
- **SC-03** After independent review, the authorized isolated bench can use the release candidate to confirm one assignment from the preserved draft, recover its result, and verify the managed process exits. Read back the prior attempt before any possible send.
- **SC-04** Changing or revoking the explicit policy while a launched participant is awaiting readiness sends no private brief if the change wins at the delivery boundary. If delivery wins and its acknowledgement is lost, inspection preserves the original attempt and initiates zero further sends.
