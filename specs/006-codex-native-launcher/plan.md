# Native Codex launch contract

## Machine-local option

Add `--codex-executable <absolute-path>` and `--clear-codex-executable` to the existing operator invocation of `herdr/install.js`. The flags are mutually exclusive. The installer writes optional `codexExecutable` to the managed installation's `mods/council/config.json` and includes it in the existing installation receipt. Normal installation without flags omits the field. A managed upgrade without flags retains a prior selection. Clear removes the field. Bad explicit input leaves the prior installed profile intact.

V1 supports the managed Codex Team recipe on Windows. Read configuration relative to the installed engine identity and check the managed receipt. Startup working directory, machine labels and project paths cannot supply this configuration. The selected path is resolved on the actual execution host, including a paired Windows host when that host uses its managed installed engine. An ordinary source/npm CLI without that managed installation context uses the default recipe. The first real-model acceptance stays on the authorized local bench.

## Validate and bind

Accept drive-qualified absolute local paths with no arguments. Resolve the canonical target and verify the executable is a readable regular native PE for the supported Windows process architecture, named `codex.exe` and outside the canonical project root. Reject relative, device/network, script/command, missing, directory, foreign-architecture and project-local targets, including aliases into the project. Preserve Unicode and spaces as literal argv data. The operator selects a trusted binary. File format and existence checks establish compatibility. Never execute the configured program just to validate an input.

Before creating a new attempt, read effective installed policy and validate the target. Failure is `invalid_codex_executable` with a message to select a compatible local Codex executable or clear the option. Return the work item in draft with no new job in this case. For a valid opt-in, freeze the canonical path and file digest with the installed policy identity in the job's local launch binding. Retain old fingerprints for legacy/default jobs. Recheck the same policy and executable immediately before spawning. A mismatch then produces attention before sending the readiness/task and preserves the claim for read-only reconciliation. A job already accepted follows its original session ID and identity even if an operator later changes policy. No configuration change authorizes rerunning it.

## Launch and interfaces

Use the existing managed Team preflight, job and worker path. Replace only the stock `codex` entry in the array passed to Herdr. Pass the selected path as one argument after `hc run ... --`. Preserve `--no-daemon`, sandbox and approval flags, optional model, readiness text and order. Do not use an extra shell, batch wrapper, PATH change, registry change, login, provider, or global shim. Preserve ordinary role selection, readiness matching, task send fencing, ownership and process-exit confirmation. A failed spawn or unverified result never falls back to the npm launcher.

No work-item, Team, CLI, MCP or Workspace field accepts executable paths. Workspace uses the existing action error/readback. Keep the executable reference in the local install/job path only and avoid exposing it in portable reports. The operator installer/upgrade is the setup surface.
