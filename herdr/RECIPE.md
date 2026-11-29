# Council for Herdr

Council gives a Herdr project a work queue, a roster of agent roles and a record of the team's decisions. Open **Council** in the sidebar to create work, delegate it to a role and return to the same item when the result is ready.

[![Work items in the native Council Workspace](preview.png)](preview.png)

## Open the workspace

- **Workspace → Work items** shows criteria, priority, blockers and the responsible role. From an item, open its delegation, review a frozen handoff, return it for changes or close it with a decision and next action. History keeps earlier attempts after reopening.
- **Team** configures agent roles, project access and reporting lines. **Call member** launches a turn with the selected member's settings.
- **Delegations** follows delivery, deadlines, terminal output and shutdown. **Schedules** opens one-time and recurring workflows.
- **Polls** accepts listed options, free responses or both. Choose the invitees or open without recipients. **Debate** can turn a thread into a poll or close it with a decision, owner and next step. **Reviews** shows the formal verdict, dissent and how each ballot matches its proposal.

Workspace follows the selected project on its machine. **Runs**, **Plan** and **Changes** show its active jobs, optional `PLAN.md` dependencies and Git activity. Reopening a delegation reads the original session.

## Install the sidebar menu

Open Herdr Desktop once and install Node.js 20 or newer. From the Council checkout:

```bash
node herdr/install.js --menu --shortcut
```

The installer bundles the execution engine and records the Node executable. If it clones a built-in layout, select the personal `council-<name>` layout printed at the end. Click **Council** under the Herdr logo. **Shift+F8** and `herdr-app do mod.open --name council` open the same window. [Setup, upgrades and agent readiness](https://github.com/Ejupi-Labs/council-herdr#install)

### Manual mod copy

1. Copy the complete `mods/council/` directory from this package into the Herdr app home's `mods/`. Keep `runtime/` and `icons/` with the mod.
2. For local task launches, set `cli` in the installed mod's `config.json` to the absolute path of a current Council checkout's `bin/council.js`. If Node is outside Herdr's PATH, also set `node` to its absolute executable path.
3. Add this block after the workspace brand in the sidebar column of a personal layout. Clone a built-in layout first. Merge the optional `keys.json` binding if Shift+F8 is free.

```json
{
  "id": "council-menu",
  "type": "block",
  "size": { "px": 44 },
  "content": { "mod": "council", "props": { "role": "launcher" } }
}
```

On a paired machine, use the managed installer on the peer and make Node available to its core. Project records live in `.agent_workspace/` on that machine and require a filesystem that supports hard links. Terminal actions use the project's core. Copy actions use the Desktop clipboard.

## Check the installation

Run `herdr-app check mods/council` from the package directory. Open **Council → Workspace** in a project, create a Team role, then create a work item with that role. Reopen the item from the queue to verify that the project, criteria and owner were saved.
