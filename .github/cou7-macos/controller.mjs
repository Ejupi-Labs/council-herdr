import { spawn, execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { startCollector } from './collector-client.mjs';

const require = createRequire(import.meta.url);
const { evaluate } = require('./ui-gate.cjs');
const { validate:validateCreated } = require('./created-check.cjs');
const exec = promisify(execFile);
const [native, app, targetPid, project, evidence, initialInspection] = process.argv.slice(2);
const actor = spawn(native, ['server', targetPid], { stdio: ['pipe', 'pipe', 'ignore'] });
const lines = createInterface({ input: actor.stdout });
const seen = [], waiters = new Set();
let actorExited = false, sequence = 0, ui = 'not_run', first = 'none', overlayOpened = false, workItemMutations = 0, workItemMutationAttempts = 0, createdVerified = false, delegateFormObserved = false, actorVerified = false, delegationAttempts = 0, delegationGestures = 0, deliveryVerified = false, reopenVerified = false, itemReopened = false, handoffOpened = false;
const log = value => process.stdout.write(JSON.stringify(value) + '\n');
function publish(value) {
  seen.push(value); log(value);
  for (const wake of waiters) wake();
}
lines.on('line', line => { try { publish(JSON.parse(line)); } catch { publish({ stage:'actor_invalid_output' }); } });
actor.once('exit', (code, signal) => { actorExited = true; publish({ stage:'actor_exit', code, signal }); });
function waitFor(predicate, ms = 18000) {
  return new Promise((resolve, reject) => {
    let timer;
    const check = () => {
      const index = seen.findIndex(predicate);
      if (index >= 0) { const [value] = seen.splice(index, 1); cleanup(); resolve(value); }
      else if (actorExited) { cleanup(); reject(new Error('actor_exited')); }
    };
    const cleanup = () => { waiters.delete(check); clearTimeout(timer); };
    waiters.add(check);
    timer = setTimeout(() => { cleanup(); reject(new Error('actor_deadline')); }, ms);
    check();
  });
}
async function request(op, name, role) {
  const id = ++sequence;
  actor.stdin.write(JSON.stringify({ id, op, name, role }) + '\n');
  return waitFor(x => x.stage === 'actor_response' && x.id === id);
}
async function appCommand(label, args) {
  try {
    const result = await exec(app, args, { timeout: 25000, maxBuffer: 1024 * 1024 });
    log({ stage:'desktop_command', label, exit:0 });
    return { ok:true, stdout:result.stdout };
  } catch (error) {
    log({ stage:'desktop_command', label, exit:typeof error.code === 'number' ? error.code : null, timedOut:error.killed === true });
    return { ok:false };
  }
}
function parseRows(path) {
  try { return readFileSync(path, 'utf8').split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } }); }
  catch { return []; }
}
try {
  const canonical = realpathSync.native(project) === project;
  log({ stage:'project_path_preflight', interface:'filesystem_readonly', canonical });
  if (!canonical) throw new Error('project_path_not_canonical');
  const pre = await waitFor(x => x.stage === 'preflight');
  const input = await waitFor(x => x.stage === 'native_input');
  const focus = await waitFor(x => x.stage === 'herdr_native_focus');
  const gate = evaluate([pre, input, focus], parseRows(initialInspection));
  log({ ...gate, stage:'persistent_actor_precondition' });
  if (!gate.pass) throw new Error('persistent_actor_precondition_failed');
  const space = await appCommand('space_new', ['do','space.new','--name','COU7 macOS fixture','--folder',project,'--argv','["/usr/bin/printf","COU7_MAC_PROJECT"]']);
  if (!space.ok) throw new Error('desktop_space_new_failed');
  try { const v = JSON.parse(space.stdout); log({ stage:'project_terminal', interface:'Desktop_command', address:v.terminal ?? null }); }
  catch { log({ stage:'project_terminal', interface:'Desktop_command', address:null }); }
  if (!(await appCommand('mod_open', ['do','mod.open','--name','council'])).ok) throw new Error('desktop_mod_open_failed');
  overlayOpened = true;
  const status = await appCommand('workspace_status', ['status']);
  let overlay = false;
  try { overlay = Array.isArray(JSON.parse(status.stdout).overlays) && JSON.parse(status.stdout).overlays.includes('council'); } catch {}
  log({ stage:'workspace_status', interface:'Desktop_command_readonly', councilOverlay:overlay });
  if (!overlay) throw new Error('workspace_overlay_not_observed');
  const lookup = await request('wait', 'Work items', 'AXRadioButton');
  let click;
  if (lookup.ok && lookup.enabled) {
    await appCommand('workspace_shot', ['shot', `${evidence}/workspace-internal.png`]);
    click = await request('press', 'Work items', 'AXRadioButton');
  } else {
    click = await request('visual_press', 'Work items');
  }
  if (!click.ok || click.gestureCount !== 1) throw new Error(click.reason === 'visual_plan_rejected' ? 'visual_plan_rejected' : 'work_items_navigation_unconfirmed');
  const post = await request('wait', 'New work item', 'AXButton');
  log({ stage:'work_items_postcondition', interface:'native_AX_readonly', observed:post.ok === true, enabled:post.enabled === true });
  const after = await request('capture', 'after');
  if (!after.ok) throw new Error('native_after_capture_failed');
  await appCommand('work_items_shot', ['shot', `${evidence}/work-items-internal.png`]);
  let formClick;
  if (post.ok && post.enabled) {
    formClick = await request('press', 'New work item', 'AXButton');
  } else {
    let plan;
    try {
      const result = await exec(process.execPath, [fileURLToPath(new URL('./visual-form-plan.cjs',import.meta.url)), `${evidence}/after-native.png`, fileURLToPath(new URL('.',import.meta.url)), '0', '0'], {timeout:10000});
      plan = JSON.parse(result.stdout);
    } catch { throw new Error('work_items_visual_postcondition_absent'); }
    log({ stage:'work_items_visual_postcondition', interface:'ScreenCaptureKit_and_visual_plan', matched:plan.matched, scores:plan.scores });
    if (!plan.matched) throw new Error('work_items_visual_postcondition_absent');
    formClick = await request('visual_press', 'New work item');
  }
  if (!formClick.ok || formClick.gestureCount !== 1) throw new Error('new_work_item_navigation_unconfirmed');
  const form = await request('wait', 'Save work item', 'AXButton');
  await request('inspect_form');
  const titleClick = await request('visual_press', 'Title field');
  if (!titleClick.ok || titleClick.gestureCount !== 1) throw new Error('title_field_focus_gesture_unconfirmed');
  const focused = await request('focus_info');
  if (!focused.ok) throw new Error('title_focus_ownership_unconfirmed');
  const vision = process.env.COU7_VISION ?? `${process.env.COU7_ROOT}/vision-title`;
  if (!existsSync(vision)) throw new Error('vision_probe_unavailable');
  const typed = await request('type_title_fixture');
  if (!typed.ok || typed.fixtureCharacters !== 23) throw new Error('title_fixture_input_unconfirmed');
  const formCapture = await request('capture', 'title');
  if (!formCapture.ok) throw new Error('form_capture_failed');
  let titleExact = false;
  try {
    const output = await exec(vision, [`${evidence}/title-native.png`, String(titleClick.local[1] - 385)], {timeout:20000});
    titleExact = JSON.parse(output.stdout).titleExact === true;
  } catch {}
  log({ stage:'title_visible_readback', interface:'Vision_owned_window_crop', titleExact });
  log({ stage:'form_postcondition', interface:'native_AX_readonly', saveControlObserved:form.ok === true,
    focusObserved:focused.ok === true, focusedRole:focused.role ?? null });
  if (!titleExact) throw new Error('title_visible_readback_absent');
  await request('inspect_form');
  const criteriaClick = await request('visual_press', 'Criteria field');
  if (!criteriaClick.ok || criteriaClick.gestureCount !== 1) throw new Error('criteria_field_focus_gesture_unconfirmed');
  const criteriaFocus = await request('focus_info');
  if (!criteriaFocus.ok) throw new Error('criteria_focus_ownership_unconfirmed');
  const criteriaTyped = await request('type_criteria_fixture');
  if (!criteriaTyped.ok || criteriaTyped.fixtureCharacters !== 52) throw new Error('criteria_fixture_input_unconfirmed');
  if (!(await request('capture', 'form')).ok) throw new Error('criteria_capture_failed');
  let bothExact = false;
  try {
    if (titleClick.local[1] !== 385) throw new Error('caret_geometry_unavailable');
    const normalized = `${process.env.COU7_ROOT}/ocr-form-${randomUUID()}.png`;
    const norm = await exec(process.execPath, [fileURLToPath(new URL('./normalize-caret.cjs',import.meta.url)), `${evidence}/form-native.png`, normalized], {timeout:10000});
    const normResult = JSON.parse(norm.stdout);
    log({stage:'criteria_ocr_normalization',interface:'private_PNG_copy',verified:normResult.verified === true,caretPresent:normResult.caretPresent === true});
    const output = await exec(vision, [normalized, '0', 'both'], {timeout:20000});
    const recognized = JSON.parse(output.stdout);
    bothExact = recognized.titleExact === true && recognized.criteriaExact === true;
  } catch {}
  log({ stage:'criteria_visible_readback', interface:'Vision_owned_window_crop', titleAndCriteriaExact:bothExact });
  if (!bothExact) throw new Error('criteria_visible_readback_absent');
  const roleClick = await request('visual_press', 'Select role');
  if (!roleClick.ok || roleClick.gestureCount !== 1) throw new Error('role_selection_gesture_unconfirmed');
  await request('inspect_form');
  if (!(await request('capture', 'role')).ok) throw new Error('role_capture_failed');
  let rolePlan;
  try {
    const p = await exec(process.execPath, [fileURLToPath(new URL('./visual-save-plan.cjs',import.meta.url)), `${evidence}/role-native.png`, fileURLToPath(new URL('.',import.meta.url)), '0', '0', `${evidence}/form-native.png`], {timeout:10000});
    rolePlan = JSON.parse(p.stdout);
  } catch {}
  log({ stage:'pre_save_visual_readback', interface:'ScreenCaptureKit_and_Vision', selectedRole:rolePlan?.selectedRoleBorder === true,
    saveEnabled:rolePlan?.saveEnabledAppearance === true, titleAndCriteriaStable:rolePlan?.textStability?.stable === true,
    textStability:rolePlan?.textStability ?? null });
  if (!rolePlan?.matched || !rolePlan?.textStability?.stable) throw new Error('pre_save_visual_readback_absent');
  const observerURL = process.env.COU7_OBSERVER ? pathToFileURL(process.env.COU7_OBSERVER).href : new URL('./observe-created.mjs',import.meta.url).href;
  const { armCreated } = await import(observerURL);
  const observation = await armCreated(project, process.env.COU7_NODE, process.env.COU7_CLI);
  if (!observation.active()) throw new Error('save_observer_unavailable');
  let save, gestureUnknown = false;
  workItemMutationAttempts = 1;
  try { save = await request('visual_press', 'Save work item'); } catch { gestureUnknown = true; }
  workItemMutations = gestureUnknown ? null : save?.gestureCount === 1 ? 1 : 0;
  if (save && !save.ok && !save.gestureCount) { observation.cancel(); await observation.result; throw new Error('save_gesture_guard_rejected'); }
  const created = await observation.result;
  log({ stage:'created_readback', interface:'installed_CLI_readonly', pass:created.pass, reason:created.reason ?? null,
    observation:created.observation, id:created.id ?? null, revision:created.revision ?? null,
    title:created.title ?? null, roleId:created.roleId ?? null, criteria:created.criteria ?? null, state:created.state ?? null,
    projectMatches:created.projectMatches ?? false, jobAbsent:created.jobAbsent ?? false,
    watcherFailed:created.watcherFailed ?? null,
    nativeGestureObserved:save?.ok === true && save.gestureCount === 1, nativeGestureUnknown:gestureUnknown });
  if (!created.pass) throw new Error('save_readback_uncertain');
  createdVerified = true;
  writeFileSync(`${process.env.COU7_ROOT}/ui-created.json`, JSON.stringify({id:created.id,revision:created.revision}));
  ui = save?.ok === true && save.gestureCount === 1 ? 'work_item_created_by_ui' : 'work_item_created_gesture_unconfirmed';
  const detail = await request('wait','Delegate','AXButton');
  const detailInspection = await request('inspect_detail');
  const detailCapture = await request('capture','detail');
  log({stage:'created_detail_observation',interface:'native_AX_and_ScreenCaptureKit',delegateControlObserved:detail.ok === true,
    inspectionComplete:detailInspection.ok === true,captured:detailCapture.ok === true});
  first = detail.ok && detailInspection.ok && detailCapture.ok ? 'delegation_not_attempted' : 'created_detail_not_fully_observed';
  if (detail.ok && detail.enabled && detailInspection.ok && detailCapture.ok && !gestureUnknown) {
    const openDelegate = await request('press','Delegate','AXButton');
    if (!openDelegate.ok || openDelegate.gestureCount !== 1) throw new Error('delegate_form_navigation_unconfirmed');
    const confirm = await request('wait','Confirm delegation','AXButton');
    const formInspection = await request('inspect_delegate');
    const formImage = await request('capture','delegate');
    log({stage:'delegate_form_observation',interface:'native_AX_and_ScreenCaptureKit',confirmControlObserved:confirm.ok === true,
      inspectionComplete:formInspection.ok === true,captured:formImage.ok === true});
    ui = 'work_item_created_delegate_form_open';
    first = confirm.ok && formInspection.ok && formImage.ok ? 'actor_and_confirmation_not_attempted' : 'delegate_form_not_fully_observed';
    if (confirm.ok && formInspection.ok && formImage.ok) {
      delegateFormObserved = true;
      let delegatePlan;
      try {
        const result = await exec(process.execPath, [fileURLToPath(new URL('./visual-delegate-plan.cjs',import.meta.url)), `${evidence}/delegate-native.png`, fileURLToPath(new URL('.',import.meta.url)), '0','0','Actor field'], {timeout:10000});
        delegatePlan = JSON.parse(result.stdout);
      } catch {}
      log({stage:'delegate_form_visual_readback',interface:'ScreenCaptureKit',matched:delegatePlan?.matched === true});
      if (!delegatePlan?.matched) throw new Error('delegate_form_visual_readback_absent');
      const actorClick = await request('visual_press','Actor field');
      if (!actorClick.ok || actorClick.gestureCount !== 1) throw new Error('actor_field_focus_gesture_unconfirmed');
      if (!(await request('focus_info')).ok) throw new Error('actor_focus_ownership_unconfirmed');
      const actorInput = await request('type_actor_fixture');
      if (!actorInput.ok || actorInput.fixtureCharacters !== 8) throw new Error('actor_fixture_input_unconfirmed');
      if (!(await request('capture','actor')).ok) throw new Error('actor_capture_failed');
      let actorExact = false;
      try { const value=await exec(vision,[`${evidence}/actor-native.png`,'0','actor'],{timeout:20000});actorExact=JSON.parse(value.stdout).actorExact === true; } catch {}
      log({stage:'actor_visible_readback',interface:'Vision_owned_window_crop',actorExact});
      ui = actorExact ? 'work_item_created_actor_verified' : 'delegate_form_open_actor_unconfirmed';
      first = actorExact ? 'delegation_confirmation_not_attempted' : 'actor_visible_readback_absent';
      if (actorExact) {
        actorVerified = true;
        const invoke = async args => JSON.parse((await exec(process.env.COU7_NODE,[process.env.COU7_CLI,'work-item',...args,'--project',project],{cwd:project,timeout:15000})).stdout);
        const beforeList = await invoke(['list']), beforeShow = await invoke(['show','--id',created.id]);
        const before = validateCreated(beforeList,beforeShow,project);
        log({stage:'pre_confirm_readback',interface:'installed_CLI_readonly',pass:before.pass,idMatches:before.id === created.id,revision:before.revision ?? null});
        if (!before.pass || before.id !== created.id) throw new Error('pre_confirm_readback_mismatch');
        let confirmPlan;
        try {
          const p = await exec(process.execPath,[fileURLToPath(new URL('./visual-confirm-plan.cjs',import.meta.url)),`${evidence}/actor-native.png`,fileURLToPath(new URL('.',import.meta.url)),'0','0',`${evidence}/actor-native.png`],{timeout:10000});
          confirmPlan=JSON.parse(p.stdout);
        } catch {}
        log({stage:'pre_confirm_visual_readback',interface:'ScreenCaptureKit_and_Vision',matched:confirmPlan?.matched === true,actorPreviouslyExact:actorExact});
        if (!confirmPlan?.matched) throw new Error('pre_confirm_visual_readback_absent');
        if (![process.env.COU7_NODE,process.env.COU7_CLI,process.env.COU7_HC,process.env.COU7_ARCH].every(x=>typeof x==='string' && existsSync(x))) throw new Error('collector_dependencies_unavailable');
        const fixtureCollector=process.env.COU7_FAKE_COLLECTOR;
        const collector=startCollector({node:process.env.COU7_NODE,script:fixtureCollector ?? fileURLToPath(new URL('./collect.mjs',import.meta.url)),
          args:fixtureCollector ? ['on_confirm'] : [process.env.COU7_ROOT,process.env.COU7_HC,process.env.COU7_NODE,process.env.COU7_CLI,project,created.id,process.env.COU7_ARCH],
          onRecord:record=>log({stage:'collector_record',record})});
        const armed=await collector.armed;
        log({stage:'collector_preconfirm',interface:'owned_observer',armed,running:collector.running()});
        if (!armed || !collector.running()) { collector.cancel();await collector.completed;throw new Error('collector_not_armed'); }
        let confirmation,confirmationUnknown=false;
        delegationAttempts = 1;
        try { confirmation=await request('visual_press','Confirm delegation'); } catch { confirmationUnknown=true; }
        delegationGestures=confirmationUnknown ? null : confirmation?.gestureCount===1 ? 1 : 0;
        if (confirmation && !confirmation.ok && !confirmation.gestureCount) {
          collector.cancel();await collector.completed;throw new Error('confirm_gesture_guard_rejected');
        }
        const delivery=await collector.completed;
        const verdict=delivery.records.find(x=>x.stage==='delivery_verdict')?.value;
        const observed=delivery.records.find(x=>x.stage==='delivery_observation')?.value;
        const delivered=delivery.code===0 && verdict?.pass===true && observed?.assignmentCount===1 && observed?.expectedHeading===true && observed?.expectedNext===true;
        log({stage:'delegation_delivery_verdict',interface:'Core_and_installed_CLI',pass:delivered,collectorExit:delivery.code,
          nativeGestureObserved:confirmation?.ok===true && confirmation.gestureCount===1,nativeGestureUnknown:confirmationUnknown});
        if (!delivered) {
          try { const current=await invoke(['show','--id',created.id]); const item=current.item;
            log({stage:'uncertain_delegation_readback',interface:'installed_CLI_readonly',idMatches:item?.id===created.id,
              state:item?.state ?? null,linked:item?.job?.linked ?? false,sessionId:item?.job?.sessionId ?? null,deliveryState:item?.job?.deliveryState ?? null}); } catch {}
          throw new Error('delegation_delivery_unconfirmed');
        }
        deliveryVerified = true;
        ui=confirmation?.ok===true && confirmation.gestureCount===1 ? 'delegation_result_verified' : 'delegation_result_gesture_unconfirmed';
        first='workspace_reopen_not_attempted';
        const overlayState = async label => {
          const result=await appCommand(label,['status']);
          try { const overlays=JSON.parse(result.stdout).overlays;return result.ok && Array.isArray(overlays) ? overlays.includes('council') : null; } catch { return null; }
        };
        const beforeClose=await overlayState('overlay_before_close');
        if (beforeClose !== true) throw new Error('overlay_before_close_unconfirmed');
        if (!(await appCommand('workspace_close',['do','mod.open','--name','council'])).ok) throw new Error('workspace_close_command_failed');
        const afterClose=await overlayState('overlay_after_close');
        log({stage:'workspace_close_observation',interface:'Desktop_command_readonly_status',before:beforeClose,after:afterClose});
        if (afterClose !== false) throw new Error('workspace_close_unconfirmed');
        if (!(await appCommand('workspace_reopen',['do','mod.open','--name','council'])).ok) throw new Error('workspace_reopen_command_failed');
        const afterReopen=await overlayState('overlay_after_reopen');
        log({stage:'workspace_reopen_observation',interface:'Desktop_command_readonly_status',present:afterReopen});
        if (afterReopen !== true) throw new Error('workspace_reopen_unconfirmed');
        reopenVerified = true;
        const workspaceTab=await request('wait','Work items','AXRadioButton');
        const reopenedInspection=await request('inspect_detail');
        const reopenedCapture=await request('capture','reopened');
        log({stage:'reopened_window_observation',interface:'native_AX_and_ScreenCaptureKit',workspaceTabObserved:workspaceTab.ok === true,
          inspectionComplete:reopenedInspection.ok === true,captured:reopenedCapture.ok === true});
        if (!reopenedCapture.ok) throw new Error('reopened_window_capture_failed');
        ui=confirmation?.ok===true && confirmation.gestureCount===1 ? 'delegation_result_workspace_reopened' : 'delegation_result_gesture_unconfirmed';
        first='reopened_handoff_not_observed';
        const finalList=await invoke(['list']), finalShow=await invoke(['show','--id',created.id]), finalItem=finalShow.item;
        const sameItem=finalList.success===true && finalList.project===project && Array.isArray(finalList.items) && finalList.items.length===1 &&
          Array.isArray(finalList.errors) && finalList.errors.length===0 && finalList.items[0].id===created.id && finalShow.success===true &&
          finalShow.project===project && finalItem?.id===created.id && finalItem.title==='macOS native checkpoint' && finalItem.roleId==='verifier' &&
          JSON.stringify(finalItem.criteria)===JSON.stringify(['Name the first heading.','Give a concrete next action.']) && finalItem.state==='result_ready' &&
          finalItem.job?.linked===true && finalItem.job.sessionId===observed?.job?.sessionId && finalItem.job.deliveryState==='acknowledged' && finalItem.job.outcome==='completed' &&
          finalItem.result?.source==='terminal_screen' && finalItem.nextAction==='Review the handoff against the acceptance criteria.' &&
          String(finalItem.result?.output ?? '').includes('Heading: # macOS Native Checkpoint') && String(finalItem.result?.output ?? '').includes('Next action: compare the heading with the saved criteria.');
        log({stage:'reopened_cli_binding',interface:'installed_CLI_readonly',sameItemAndJob:sameItem,id:finalItem?.id ?? null,
          sessionId:finalItem?.job?.sessionId ?? null,revision:finalItem?.lifecycle?.revision ?? null,state:finalItem?.state ?? null,
          nextAction:finalItem?.nextAction ?? null,resultSource:finalItem?.result?.source ?? null});
        if (!sameItem) throw new Error('reopened_item_binding_mismatch');
        const tabClick=workspaceTab.ok && workspaceTab.enabled ? await request('press','Work items','AXRadioButton') : await request('visual_press','Work items');
        if (!tabClick.ok || tabClick.gestureCount!==1) throw new Error('reopened_work_items_navigation_unconfirmed');
        const openItem=await request('wait','Open work item macOS native checkpoint','AXButton');
        await request('inspect_detail');
        const listCapture=await request('capture','reopened-items');
        log({stage:'reopened_item_queue',interface:'native_AX_and_ScreenCaptureKit',openControlObserved:openItem.ok === true,captured:listCapture.ok === true});
        if (!listCapture.ok) throw new Error('reopened_item_control_unavailable');
        const itemClick=openItem.ok && openItem.enabled ? await request('press','Open work item macOS native checkpoint','AXButton') : await request('visual_press','Open work item macOS native checkpoint');
        if (!itemClick.ok || itemClick.gestureCount!==1) throw new Error('reopened_item_navigation_unconfirmed');
        const readHandoff=await request('wait','Read saved handoff','AXButton');
        await request('inspect_detail');
        const itemCapture=await request('capture','reopened-item');
        log({stage:'reopened_item_observation',interface:'native_AX_and_ScreenCaptureKit',handoffControlObserved:readHandoff.ok === true,captured:itemCapture.ok === true});
        if (!readHandoff.ok || !readHandoff.enabled || !itemCapture.ok) throw new Error('reopened_handoff_control_unavailable');
        itemReopened = true;
        const handoffClick=await request('press','Read saved handoff','AXButton');
        if (!handoffClick.ok || handoffClick.gestureCount!==1) throw new Error('handoff_navigation_unconfirmed');
        const backToItem=await request('wait','Back to work item','AXButton');
        await request('inspect_detail');
        const handoffCapture=await request('capture','handoff');
        log({stage:'reopened_handoff_observation',interface:'native_AX_and_ScreenCaptureKit',backControlObserved:backToItem.ok === true,captured:handoffCapture.ok === true});
        if (!backToItem.ok || !handoffCapture.ok) throw new Error('handoff_view_unconfirmed');
        handoffOpened = true;ui='reopened_handoff_view_open';first='handoff_content_and_delegation_not_verified';
        const handoffCopy=await request('copy_handoff',finalItem.result.output);
        const handoffExact=handoffCopy.ok===true && handoffCopy.readAllowed===true && handoffCopy.sentinelSeeded===true && handoffCopy.matchesInstalledCLI===true && handoffCopy.changeObserved===true && handoffCopy.gestureCount===1;
        log({stage:'reopened_handoff_comparison',interface:'native_AX_and_preapproved_pasteboard_compared_with_installed_CLI',exact:handoffExact});
        if (!handoffExact) throw new Error('handoff_content_unconfirmed');
        const returnItem=await request('press','Back to work item','AXButton');
        if (!returnItem.ok || returnItem.gestureCount!==1) throw new Error('handoff_return_unconfirmed');
        const openDelegation=await request('wait','Open delegation','AXButton');
        if (!openDelegation.ok || !openDelegation.enabled) throw new Error('linked_delegation_control_unavailable');
        const delegationClick=await request('press','Open delegation','AXButton');
        if (!delegationClick.ok || delegationClick.gestureCount!==1) throw new Error('linked_delegation_navigation_unconfirmed');
        const copyId=await request('wait','Copy session ID','AXButton');
        await request('inspect_detail');
        const delegationCapture=await request('capture','delegation');
        log({stage:'linked_delegation_observation',interface:'native_AX_and_ScreenCaptureKit',copyControlObserved:copyId.ok===true,captured:delegationCapture.ok===true});
        if (!delegationCapture.ok) throw new Error('linked_delegation_view_unconfirmed');
        let sessionCopy,sessionGesture;
        if (copyId.ok && copyId.enabled) {
          sessionCopy=await request('copy_session',finalItem.job.sessionId);sessionGesture=sessionCopy.gestureCount;
        } else {
          const prepared=await request('prepare_session_copy',finalItem.job.sessionId);
          if (!prepared.ok || !prepared.readAllowed || !prepared.sentinelSeeded) throw new Error('session_copy_precondition_unconfirmed');
          const click=await request('visual_press','Copy session ID');sessionGesture=click.gestureCount;
          if (!click.ok || sessionGesture!==1) throw new Error('linked_session_copy_gesture_unconfirmed');
          sessionCopy=await request('verify_session_copy');
        }
        const sessionExact=sessionCopy.ok===true && sessionCopy.readAllowed===true && sessionCopy.sentinelSeeded===true && sessionCopy.matchesInstalledCLI===true && sessionCopy.changeObserved===true && sessionGesture===1;
        log({stage:'linked_session_comparison',interface:'native_AX_and_preapproved_pasteboard_compared_with_installed_CLI',exact:sessionExact});
        if (!sessionExact) throw new Error('linked_session_unconfirmed');
        if (workItemMutations!==1 || delegationGestures!==1) throw new Error('native_mutation_count_unconfirmed');
        ui='native_full_gate_verified';first='none';
      }
    }
  }
} catch (error) {
  first = /^[a-z_]+$/.test(error.message) ? error.message : 'controller_error';
  ui = handoffOpened ? 'reopened_handoff_view_open' : itemReopened ? 'reopened_item_handoff_unconfirmed' : reopenVerified ? 'workspace_reopened_item_unconfirmed' : deliveryVerified ? 'delegation_result_reopen_unconfirmed' : delegationAttempts && delegationGestures !== 0 ? 'delegation_outcome_unconfirmed' : actorVerified ? 'actor_verified_confirmation_not_sent' : delegateFormObserved ? 'delegate_form_open_actor_unconfirmed' : createdVerified ? 'work_item_created_detail_unconfirmed' : workItemMutations === 0 ? 'incomplete_before_work_item_mutation' : 'save_outcome_unconfirmed';
  if (overlayOpened) {
    try { await request('capture', 'failure'); } catch { log({ stage:'native_failure_capture', ok:false }); }
    await appCommand('failure_shot', ['shot', `${process.env.COU7_ROOT}/failure-internal.png`]);
  }
} finally {
  log({ stage:'controller_summary', ui, firstFailure:first, workItemMutations, workItemMutationAttempts, delegationAttempts, delegationGestures });
  if (!actorExited) {
    try { await request('quit'); } catch { actor.kill('SIGTERM'); }
  }
  lines.close(); actor.stdin.end();
}
