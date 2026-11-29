# Council for Herdr

<img src="herdr/mods/council/icons/logo.svg" width="56" height="56" align="right" alt="Council">

Council is the project workspace for agent teams in Herdr Desktop. Give a work item to a named role, follow the delegation in its terminal, and review the exact output before deciding what happens next. The item keeps its criteria, attempts and decisions together when you reopen the project.

[Install](#install) · [Work items](#work-items) · [Team](#team) · [Polls and reviews](#polls-and-reviews) · [Agent setup](#agent-setup)

[![Atlas Release work queue. The rollout checks are in review and the production canary plan is blocked on their approval.](herdr/preview.png)](herdr/preview.png)

*In the Atlas Release demo, the release lead can see which review is holding up the production canary.*

## Install

Open Herdr Desktop once to initialize its layouts. With Node.js 20 or newer installed, run:

```bash
git clone https://github.com/Ejupi-Labs/council-herdr.git
cd council-herdr
node herdr/install.js --menu --shortcut
```

Open a project in Herdr, click **Council** in the sidebar and choose **Workspace**. If the installer cloned a built-in layout, switch to the personal `council-<name>` layout printed in its output. **Shift+F8** opens the same panel.

<details>
<summary>Updates, manual installs and paired machines</summary>

- To update a managed install, pull the latest checkout and run `node herdr/install.js --upgrade --menu`. The installer archives the previous build in the app home's `council-backups/`.
- Use `--layout <name>` to choose a layout or `--app-home <path>` for a custom Herdr app home. You can also open the panel with `herdr-app do mod.open --name council`.
- For a manual mod copy, include the complete `herdr/mods/council/` directory and configure the absolute path to the Council CLI for task launches. On a paired machine, install Council and Node on the machine that owns the project. [Mod installation and layout snippet](herdr/RECIPE.md)
- Managed Codex Team roles on Windows can select a compatible native executable outside the project with `node herdr/install.js --upgrade --codex-executable "C:\Tools\Codex\codex.exe"`. To restore the default, use `--upgrade --clear-codex-executable`. Direct calls using this selection require the Windows system PowerShell for the private handoff.

</details>

## Work items

1. In **Team**, create the role that will own the work. In **Workspace → Work items**, choose **New work item** and enter a title, acceptance criteria and the responsible role.
2. Triage the item by priority and link any blockers. Choose **Delegate** when the brief is ready. The item links to the original delegation, where you can inspect delivery, open its terminal and read its saved result.
3. Start a review to freeze the handoff against the acceptance criteria. Record a finding, return the work for changes, or accept the reviewed output with a decision, accountable role and next action. Reopening an item keeps earlier attempts and decisions in its history. Starting another delegation is explicit.

[![Approved Atlas rollout review showing frozen acceptance criteria, the verified direct artifact and the linked formal review.](herdr/screenshots/review.png)](herdr/screenshots/review.png)

<details>
<summary>Read the handoff behind the Atlas review</summary>

[![Frozen handoff showing the 10% rollout plan, rollback thresholds, on-call owner and next action.](herdr/screenshots/frozen-handoff.png)](herdr/screenshots/frozen-handoff.png)

</details>

The other Workspace views answer different project questions. **Runs** shows which delegations need attention. **Plan** reads tasks and dependencies from an optional project `PLAN.md`. **Changes** shows Git paths, worktrees and recent commits for the selected project.

## Team

Give each role an agent, model and project access. Use reporting lines to identify who owns a decision. **Call member** starts a turn with the saved configuration. A completed, Council-owned member can shut down after its result is saved. A later call starts a new job and can refer back to the previous result.

## Polls and reviews

| When you need to… | Open | What gets saved |
| --- | --- | --- |
| Gather a preference | **Polls** | Listed options, free responses or both. Invite any subset of agents, including none. Add options while open, then close and copy the tally, reasons and missing responses. |
| Turn a discussion into a decision | **Debate** | A shared thread. **Create poll** carries its context into a ballot. **Close with decision** records the decision, owner and next step. |
| Decide whether to accept a proposal | **Reviews** | The author's proposal, the round and each direct ballot's match to the proposal digest. Approval requires valid ballots from completed participants. Missing quorum leaves the verdict provisional. |
| Repeat a workflow | **Schedules** | One-time or recurring occurrences, each linked to its own run. |

[![Closed Atlas 2.8 poll. Four of six responses favor a 10% canary. The recorded decision includes a 30-minute observation window.](herdr/screenshots/rollout-poll.png)](herdr/screenshots/rollout-poll.png)

Poll and debate invitations have a saved queue. When you reopen Council in the original space, pending invitations can resume within the original deadline. An uncertain delivery stays available for inspection without a second send.

## Agent setup

Run `hc --skill` before working with Herdr terminals. Agent workflows need `hc` on the launching process's PATH and an authenticated agent CLI. From the Council checkout, preview the project setup, then apply the files you reviewed:

```bash
node bin/council.js alignment setup --host codex --project /absolute/path/to/project
node bin/council.js alignment setup --host codex --project /absolute/path/to/project --apply
```

The setup command also accepts `claude`, `junie`, `opencode` and `antigravity`. For a manual MCP connection, run `node /absolute/path/to/council-herdr/bin/council.js mcp` as a stdio server. Bind it with `COUNCIL_MCP_PROJECT` or pass the absolute `project` in each tool call. Codex project setup installs the skills. Configure or enable the MCP connection in the host, reload it, and request a fresh alignment check in the target terminal. `council alignment status <address>` shows its receipt. [Council skill](skills/council/SKILL.md)

### CLI, MCP and skills

Use the CLI from the project that owns the work. If `council` is outside your PATH, call `node /absolute/path/to/council-herdr/bin/council.js` instead.

```bash
council team set lead --agent codex --role "Delivery lead"
council team set qa --agent claude --role "QA reviewer" --reports-to lead
council team call qa --session rollout-check --task "Review the rollout against the acceptance criteria."
council status --session rollout-check
council result --session rollout-check
```

Use the same project and session ID to recover a result. A saved session distinguishes delivery, completion, output source and shutdown. If a participant needs permission or delivery is uncertain, inspect its original Herdr terminal. An adopted terminal remains under its owner's control.

| Entry point | Use it for |
| --- | --- |
| `$council-team` | Configure roles and reporting lines, list the roster or call a member. |
| `$council-delegate` | Give one specialist a bounded task, or adopt an existing aligned terminal. |
| `$council-review` | Give independent reviewers the exact proposal and collect their ballots. |
| `$council` | Select a workflow. Council supports delegate, council, review, debate, parallel and pipeline. |

The plugin skill picker may prefix these names with `council:`. MCP clients can start background work with `council_start`, follow it with `council_session_status`, and retrieve it with `council_result`. Use `council work-item help` for lifecycle operations or `council poll help` for voting commands.

## Data and verification

Council saves project records under `.agent_workspace/` on the machine that owns the project. The filesystem must support hard links. Provisional evidence stays in the session's `validation/` directory. Approved deliverables are promoted to `reports/` after validation. Herdr owns terminal execution and visibility.

The screenshots were captured in Herdr Desktop 0.1.16 on Windows ARM64 using sample Atlas Release records. The native Workspace checks exercised creation, delegation and reopening with a deterministic participant on [Windows x64](https://github.com/Ejupi-Labs/council-herdr/actions/runs/46186422487), [macOS arm64](https://github.com/Ejupi-Labs/council-herdr/actions/runs/46203799451) and [Linux x64](https://github.com/Ejupi-Labs/council-herdr/actions/runs/46177803762).

From the checkout, run `npm test`, `node bin/council.js doctor` and `herdr-app check herdr/mods/council`. Doctor reports the tools available to the current environment. To check what an agent actually sees, pass its observed tool names to `doctor --live-tools`.

[Ejupi Labs](https://github.com/Ejupi-Labs) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)
