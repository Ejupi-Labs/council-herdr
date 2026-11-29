# Herdr Desktop test evidence

## Create a work item and reopen its saved handoff

On each of the three targets below, the probe installed Council [`e897484`](https://github.com/Ejupi-Labs/council-herdr/commit/e8974841558641faaa9aecab7386fa7001928137) with **Herdr Desktop 0.1.18 and Core 0.1.22**. The probe created and delegated the item to a managed Team role from Desktop. A deterministic Node participant received one assignment over the local Core and completed its turn. Council saved the result and the owned participant process exited. The installed CLI checked the saved records in read-only mode.

To repeat the workflow in an isolated project with a configured Team member, open **Council → Workspace → Work items**, create an item with acceptance criteria and a responsible role, and confirm **Delegate** once. After the job completes, close and reopen Council. Open the same item, read its saved handoff and next action, and follow **Open delegation** to the same session. The run evidence includes acknowledged delivery, one assignment, a saved result, and exit of the owned participant process.

| Desktop target | Result and limits | Native run |
| --- | --- | --- |
| Linux x64 · Ubuntu 24.04 | Created and delegated from Workspace. Reopened the saved handoff and linked delegation, then matched the session ID copied from Desktop to the saved job. | [Reopen the saved delegation](https://github.com/Ejupi-Labs/council-herdr/actions/runs/46177803762) |
| Windows x64 · Windows Server 2025 runner | The expected post-confirmation control was absent from the UI Automation observation. Read-only inspection reconciled the saved request and linked job without another confirmation. Visual anchors and the native clipboard comparison verified the reopened handoff. The duplicate handoff screenshot shows the preceding item detail. The linked delegation capture and copied session ID identify the job. | [Confirm once and recover the linked result](https://github.com/Ejupi-Labs/council-herdr/actions/runs/46186422487) |
| macOS arm64 · macOS 15 runner | Reopened the same item, handoff and delegation and matched the copied text and session ID. The runner had preauthorized Accessibility, event-posting and Screen Recording permissions. Controls missing from the Accessibility tree were exercised with native input guarded by visual and hit-test checks. | [Reopen the linked session with native input](https://github.com/Ejupi-Labs/council-herdr/actions/runs/46203799451) |

## Windows ARM64 checks

The Ejupi Labs Windows ARM64 bundle was exercised in separate checks on the revisions below.

| Result | Council revision and Herdr versions | Evidence |
| --- | --- | --- |
| **Reopen the handoff from a nested project.** The installed Workspace created, delegated and reopened the item and its linked delegation. A deterministic Node participant received the assignment over local Core and shut down. | `2347bf7` · Desktop 0.1.16 / Core 0.1.21 | [Workspace flow review](https://github.com/Ejupi-Labs/council-herdr/pull/5#pullrequestreview-6097847664) |
| **Keep keyboard focus through item actions.** The form supported Tab and Shift+Tab. Focus returned after Save, Delegate and Refresh and was visible on the handoff actions. Open delegation reached the saved job from a deterministic Node participant. | `7200d4b` · Desktop 0.1.16 / Core 0.1.21 | [Keyboard focus review](https://github.com/Ejupi-Labs/council-herdr/pull/7#pullrequestreview-6097987673) |
| **Reopen a reviewed work item.** The installed Workspace exercised triage, Team delivery, frozen evidence, explicit closure, Desktop restart and reopening. Each explicit attempt reached the deterministic Node participant once. Reopening sent no assignment. Separate formal fixtures exercised rejection and provisional outcomes. | `1b0e5b0` · Desktop 0.1.16 / Core 0.1.21 | [Native review lifecycle acceptance](https://github.com/Ejupi-Labs/council-herdr/pull/9) |
| **Read handoff evidence by keyboard.** Synthetic handoffs exercised keyboard scrolling and focus return. UI Automation identified Copy actions and context. Edit controls still lacked names in the SDK reproducer, and text patterns and screen-reader behavior remain open. | `60a7f9c` · Desktop 0.1.16 | [Keyboard handoff review](https://github.com/Ejupi-Labs/council-herdr/pull/14#pullrequestreview-6098617790) |
| **Deliver one batch-launch readiness notice.** A deterministic Node receiver observed one exact notice in the isolated Core. The normal `hc run` and separate PATH-override `terminal.run` checks covered launcher transport. | `460b134` · Core 0.1.21 | [Batch launcher review](https://github.com/Ejupi-Labs/council-herdr/pull/21#pullrequestreview-6099269555) |

## What the evidence covers

- **CI.** The Node regression suite, mod syntax check and packaged MCP smoke passed in all six cells for the shared Council revision, across Linux, macOS and Windows on Node 20 and 24. [CI matrix](https://github.com/Ejupi-Labs/council-herdr/actions/runs/46169957262)
- **Native transport and accessibility.** The managed Team runs exercised Desktop and local Core with a scripted receiver. Keyboard focus and accessibility API observations cover the actions described above. Screen-reader operation remains a separate check.
- **Real-model work and callbacks.** A live model completing this Workspace flow is a separate check. So is a delegating agent suspending while downstream work is pending and resuming on an explicit callback. The Team runs above record completion and shutdown of the assigned participant.
