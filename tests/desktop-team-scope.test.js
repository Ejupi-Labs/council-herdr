import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TeamStore } from '../herdr/mods/council/runtime/team.mjs';

// Load the real Desktop view and builders' callbacks in Node with a small Herdr host substitute.
const hostKey = 'councilDesktopTeamTest';
const hostExports = {
  'gpui-kit': 'View, div, svg',
  'gpui-base': 'Button, Editor, EditorState, h_flex, v_flex, Input, InputState, Textarea, TextareaState',
  herdr: 'agents, appHome, checking, closeOverlay, exec, focused, hc, notify, openOverlay, panes, props, readTextFile, run, spaces, terminals, theme'
};
const hostModules = Object.fromEntries(Object.entries(hostExports).map(([name, exports]) => [
  name, 'data:text/javascript,' + encodeURIComponent(name === 'herdr'
    ? exports.split(', ').map(fn => `export const ${fn} = (...args) => globalThis.${hostKey}.${fn}(...args);`).join('\n')
    : `export const { ${exports} } = globalThis.${hostKey};`)
]));
register('data:text/javascript,' + encodeURIComponent(`
  const modules = ${JSON.stringify(hostModules)};
  export function resolve(specifier, context, next) {
    return Object.hasOwn(modules, specifier)
      ? { url: modules[specifier], shortCircuit: true } : next(specifier, context);
  }
`), import.meta.url);

function element(name = '') {
  const node = { name, nodes: [], click: null };
  const api = {
    child: child => { node.nodes.push(child); return builder; },
    children: children => { node.nodes.push(...children); return builder; },
    id: id => { node.name = id; return builder; },
    accessibility_label: name => { node.accessibleName = name; return builder; },
    on_click: click => { node.click = click; return builder; },
    when: (condition, branch) => condition ? branch(builder) : builder
  };
  const builder = new Proxy(node, { get: (target, key) => key in target ? target[key] : api[key] ?? (() => builder) });
  return builder;
}

function buttonIn(node, id) {
  if (node?.name === id) return node;
  for (const child of node?.nodes ?? []) {
    const found = buttonIn(child, id);
    if (found) return found;
  }
  return null;
}

const cli = fileURLToPath(new URL('../bin/council.js', import.meta.url));
const entry = fileURLToPath(new URL('../herdr/mods/council/runtime/council.mjs', import.meta.url));
const channel = fileURLToPath(new URL('../lib/desktop-team-relay.js', import.meta.url));
const task = '--review the selected project';
const profiles = {
  root: { id: 'reviewer', role: 'Space reviewer', agent: 'codex', permission: 'write' },
  nested: { id: 'reviewer', role: 'Nested reviewer', agent: 'claude', model: 'nested-model', permission: 'read' }
};

async function desktop(t, nestedTeam, {manual=false}={}) {
  const temp = realpathSync.native(mkdtempSync(join(tmpdir(), 'council-team-scope-')));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = join(temp, 'space root');
  const nested = join(root, 'nested project');
  mkdirSync(nested, { recursive: true });
  new TeamStore(root).set(profiles.root);
  new TeamStore(nested).set(profiles.nested);

  const dispatchLog = join(temp, 'dispatch.log');
  const stub = join(temp, 'hc-stub.mjs');
  writeFileSync(stub, `import child from 'node:child_process';
    import { appendFileSync } from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    const original=child.spawnSync;
    child.spawnSync = (program, args, options) => {
      if (program !== 'hc') return original(program,args,options);
      if (args[0] === 'get' || args[0] === 'ls') return { status: 0, stdout: '[]', stderr: '' };
      if (args[0] !== 'run') throw new Error('Unexpected hc operation');
      appendFileSync(process.env.COUNCIL_TEAM_SCOPE_LOG, JSON.stringify(args) + '\\n');
      return { status: 0, stdout: '{"address":"t900"}', stderr: '' };
    };
    syncBuiltinESMExports();`);

  const requests = [];
  const space = { id: 'space', folder: root, machine: manual?null:'project-peer', active: true, tabs: [] };
  const modRoot=join(temp,'app','mods','council');
  if(manual){mkdirSync(modRoot,{recursive:true});writeFileSync(join(modRoot,'config.json'),JSON.stringify({node:process.execPath,cli}));}
  const engine = { node: process.execPath, entry, cli, channel, machine: space.machine, ...(manual?{modRoot}:{}) };
  const localEngine = { ...engine, machine:null };
  let relayScope, loseAck=false, postCount=0, failStart=false, rejection=null;
  const receiver=join(temp,'receiver.mjs');
  writeFileSync(receiver,`import {JobManager} from ${JSON.stringify(new URL('../lib/jobs.js',import.meta.url).href)};import {callTeamMember} from ${JSON.stringify(new URL('../lib/team.js',import.meta.url).href)};let data='';for await(const c of process.stdin)data+=c;const x=JSON.parse(data);console.log(JSON.stringify(await callTeamMember(new JobManager({cwd:process.cwd()}),{member:x.member,sessionId:x.sessionId,task:x.task,timeoutSec:x.timeoutSec})));`);
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (_url,options)=>{
    postCount++;
    const body=JSON.parse(options.body);assert.equal(body.task,task);
    if(rejection)return {text:async()=>JSON.stringify(rejection==='typed'
      ? {success:false,sessionId:relayScope.sessionId,rejection:'not_reserved',code:'team_profile_changed'}
      : {success:false,sessionId:'unknown',error:'ambiguous'})};
    if(manual)return originalFetch(_url,options);
    assert.equal(options.headers.authorization,`Bearer ${'a'.repeat(64)}`);
    const subprocess=spawnSync(process.execPath,['--import',pathToFileURL(stub).href,receiver],{cwd:relayScope.project,input:JSON.stringify({...relayScope,task:body.task}),encoding:'utf8',env:{...process.env,HC_TERMINAL_ID:'',COUNCIL_TEAM_SCOPE_LOG:dispatchLog}});
    if(subprocess.error)throw subprocess.error;if(loseAck)throw Error('synthetic lost acknowledgement');return {text:async()=>subprocess.stdout};
  };
  t.after(()=>{globalThis.fetch=originalFetch});
  let active = space;
  let focusedFolder = nested;
  const state = (initial = '') => {
    let value = initial;
    return {
      value: () => value, set_value: next => { value = next; }, on() {},
      focus() { context.focus = this; }, release() { this.released = true; }
    };
  };
  const clipboard = [];
  const context = {
    focus_handle: () => state(), notify() {}, spawn: callback => pending.push(callback(context)),
    write_to_clipboard: value => clipboard.push(value)
  };
  const pending = [];
  const settle = async () => {
    while (pending.length) await Promise.all(pending.splice(0));
  };
  Object.assign(globalThis[hostKey] ??= {}, {
    View: class {}, div: element, svg: element, h_flex: element, v_flex: element,
    Button: { new: element }, Editor: { new: () => element('fixture-editor') },
    EditorState: { new: options => Object.assign(state(options.value), { options }) },
    Input: { new: () => element() }, Textarea: { new: () => element() },
    InputState: { new: options => state(options?.value) }, TextareaState: { new: () => state() },
    checking: () => true, props: () => ({}), theme: () => ({}), notify: () => {}, spaces: () => [active],
    focused: () => ({ space: active.id, terminal: active.machine?`${active.machine}/t1`:'t1', cwd: focusedFolder }),
    agents: () => [], panes: () => [], terminals: () => [],
    readTextFile: async (path, { on }) => {
      requests.push({ path, on });
      return readFileSync(path, 'utf8');
    },
    exec: async (program, args, options) => {
      requests.push({ args, ...options });
      if(args[1]==='start' && args[0]===channel){relayScope=JSON.parse(args[2]);assert.equal(JSON.stringify(args).includes(task),false);if(failStart)return {code:1,stdout:'',stderr:'synthetic incompatible target'};if(!manual)return {code:0,stdout:JSON.stringify({port:12345,capability:'a'.repeat(64)}),stderr:''};}
      const subprocess = spawnSync(program, ['--import', pathToFileURL(stub).href, ...args],
        { cwd: options.cwd, timeout: options.timeout, encoding: 'utf8',
          env: { ...process.env, HC_TERMINAL_ID: '', HC_SESSION:'council-test-no-core', COUNCIL_TEAM_SCOPE_LOG: dispatchLog,
            ...(manual?{NODE_OPTIONS:`--import=${pathToFileURL(stub).href}`}:{}) } });
      if (subprocess.error) throw subprocess.error;
      return { code: subprocess.status, stdout: subprocess.stdout, stderr: subprocess.stderr };
    }
  });
  const { default: Council } = await import('../herdr/mods/council/main.js');
  const view = new Council();
  view.init({}, context);
  Object.assign(view, {
    folder: root, spaceId: space.id, spaceMachine: space.machine, config: localEngine, engine,
    activitySearch: state(), search: state()
  });
  view.peerEngines.set(space.machine, Promise.resolve(engine));
  const control = id => buttonIn(view.renderContent({}, active), id);
  const action = id => {
    const button = control(id);
    assert.ok(button, `Missing button ${id}`);
    return () => button.click(null, context);
  };
  const click = id => action(id)();
  if (nestedTeam) {
    // The Work items form last read an empty roster. Its Open Team action refreshes the project roster.
    view.workspace.view = 'work-items';
    view.data = { project: nested, folder: nested, git: {}, errors: [] };
    view.workItems.current = { kind: 'create', scope: { project: nested, engine, space: space.id }, roles: [] };
    click('open-work-item-team');
  } else {
    view.navigate(context, 'team');
  }
  await settle();

  return {
    view, space, engine, root, nested, requests, context, action, click, settle, control, clipboard,
    loseAcknowledgement: () => { loseAck=true; }, postCount:()=>postCount,
    setStartFailure: value=>{failStart=value}, setRejection: value=>{rejection=value},
    moveFocus: path => { focusedFolder = path; },
    selectMachine: () => { active = { ...space, id: 'other-space', machine: 'other-peer' }; },
    launches: () => existsSync(dispatchLog) ? readFileSync(dispatchLog, 'utf8').trim().split('\n').map(JSON.parse) : [],
    job: (project, id) => {
      const path = join(project, '.agent_workspace', id, 'job.json');
      return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
    }
  };
}

for (const nestedTeam of [true, false]) {
  test(nestedTeam ? 'Work items Team call keeps the nested roster project and peer' : 'normal Team call still uses the space root', async t => {
    const host = await desktop(t, nestedTeam);
    const { view, engine, root, nested, requests } = host;
    const chosen = nestedTeam ? nested : root;
    const other = nestedTeam ? root : nested;
    const profile = nestedTeam ? profiles.nested : profiles.root;
    assert.equal(view.data.members[0].role, profile.role);
    assert.equal(requests[0].cwd, chosen);
    assert.equal(requests[0].on, engine.machine);

    host.moveFocus(root);
    host.click('call-reviewer');
    view.form.task.set_value(task);
    const id = view.form.sessionId;
    host.moveFocus(nested);
    if (nestedTeam) view.engine = { ...engine, cli: `${fileURLToPath(new URL('../bin/', import.meta.url))}./council.js` };
    host.click('start-task');
    await host.settle();

    const invocations = requests.filter(request => request.args?.[1] === 'start' && request.args?.[0]===channel);
    const installation = requests.find(request => request.path);
    const actualProject = invocations[0] ? JSON.parse(invocations[0].args[2]).project : null;
    const job = host.job(actualProject ?? chosen, id);
    const launches = host.launches();
    assert.deepEqual({
      invocations,
      installation,
      resolvedProfile: job && { role: job.participant.team.role, agent: job.agent, permission: job.permission },
      workerCwds: launches.map(args => args[args.indexOf('--cwd') + 1]),
      otherProjectJob: Boolean(host.job(other, id))
    }, {
      invocations: invocations,
      installation: { path: channel, on: engine.machine },
      resolvedProfile: { role: profile.role, agent: profile.agent, permission: profile.permission },
      workerCwds: [chosen],
      otherProjectJob: false
    });
    assert.equal(invocations.length,1);const scope=JSON.parse(invocations[0].args[2]);assert.equal(scope.project,chosen);assert.equal(scope.machine,engine.machine);assert.equal(scope.member,'reviewer');assert.equal(scope.sessionId,id);assert.equal(JSON.stringify(invocations).includes(task),false);
    assert.equal(job.participant.team.model, profile.model ?? '');
    assert.equal(view.selected.project, chosen);
  });
}

test('manual Gallery Team call uses the verified external CLI relay',async t=>{
  const host=await desktop(t,false,{manual:true});
  host.click('call-reviewer');host.view.form.task.set_value(task);const id=host.view.form.sessionId;
  host.click('start-task');await host.settle();
  assert.equal(host.view.error,'');assert.equal(host.view.selected.id,id);assert.equal(host.postCount(),1);
  assert.equal(host.launches().length,1);assert.equal(host.job(host.root,id).participant.team.id,'reviewer');
  assert.equal(JSON.stringify(host.requests).includes(task),false);
});

test('manual CLI cannot bypass a managed or unknown installation policy',async t=>{
  const host=await desktop(t,false,{manual:true});
  const receipt=join(host.engine.modRoot,'.council-install.json');writeFileSync(receipt,JSON.stringify({owner:'council-herdr/desktop/v1',pinned:true}));
  host.click('call-reviewer');host.view.form.task.set_value(task);const id=host.view.form.sessionId;
  host.click('start-task');await host.settle();
  assert.match(host.view.error,/managed.*own engine/i);assert.equal(host.postCount(),0);assert.equal(host.launches().length,0);assert.ok(!host.view.form.submitted);
  rmSync(receipt);writeFileSync(join(host.engine.modRoot,'config.json'),JSON.stringify({node:process.execPath,cli,unknownPolicy:true}));
  host.click('start-task');await host.settle();assert.match(host.view.error,/configuration is not verified/i);assert.equal(host.postCount(),0);assert.equal(host.launches().length,0);assert.ok(!host.view.form.submitted);
  writeFileSync(join(host.engine.modRoot,'config.json'),JSON.stringify({node:process.execPath,cli}));
  host.click('start-task');await host.settle();assert.equal(host.view.selected.id,id);assert.equal(host.postCount(),1);assert.equal(host.launches().length,1);
});

test('a peer start failure is editable and retries without an earlier POST',async t=>{
  const host=await desktop(t,false);host.click('call-reviewer');host.view.form.task.set_value(task);const id=host.view.form.sessionId;
  host.setStartFailure(true);host.click('start-task');await host.settle();
  assert.match(host.view.error,/could not start/i);assert.ok(!host.view.error.includes('do not resend'));assert.ok(!host.view.form.submitted);assert.equal(host.postCount(),0);assert.equal(host.launches().length,0);
  host.setStartFailure(false);host.click('start-task');await host.settle();assert.equal(host.view.selected.id,id);assert.equal(host.postCount(),1);assert.equal(host.launches().length,1);
});

test('typed rejection permits correction; ambiguous rejection permits only readback',async t=>{
  const host=await desktop(t,false);host.click('call-reviewer');host.view.form.task.set_value(task);const id=host.view.form.sessionId;
  host.setRejection('typed');host.click('start-task');await host.settle();assert.match(host.view.error,/role changed/i);assert.ok(!host.view.form.submitted);assert.equal(host.launches().length,0);
  host.setRejection('ambiguous');host.click('start-task');await host.settle();assert.match(host.view.error,/do not resend/i);assert.equal(host.view.form.sessionId,id);assert.equal(host.view.form.submitted,true);
  host.setRejection(null);host.click('start-task');await host.settle();assert.match(host.view.error,/do not resend/i);assert.equal(host.postCount(),2);assert.equal(host.launches().length,0);
});

test('Desktop reconciles a lost acknowledgement with digest only and does not resend', async t => {
  const host=await desktop(t,false);
  host.click('call-reviewer');host.view.form.task.set_value(task);
  const sessionId=host.view.form.sessionId, start=host.action('start-task');host.loseAcknowledgement();
  start();await host.settle();
  const commands=host.requests.filter(request=>request.args).map(request=>request.args);
  assert.ok(commands.some(args=>args.includes('task-match')));
  assert.equal(JSON.stringify(commands).includes(task),false);
  assert.equal(host.job(host.root,sessionId).sessionId,sessionId);
  assert.equal(host.postCount(),1);assert.equal(host.launches().length,1);
  start();await host.settle();assert.equal(host.postCount(),1);assert.equal(host.launches().length,1);
});

test('a Team form cannot dispatch after focus switches to another peer', async t => {
  const host = await desktop(t, true);
  host.click('call-reviewer');
  host.view.form.task.set_value(task);
  const id = host.view.form.sessionId;
  host.selectMachine();
  host.view.launchTask(host.context);
  await host.settle();
  assert.equal(host.requests.filter(request => request.args?.[1] === 'team').length, 0);
  assert.deepEqual(host.launches(), []);
  assert.equal(host.job(host.root, id), null);
  assert.equal(host.job(host.nested, id), null);
});

test('a stale nested roster button cannot open a call from the normal Team view', async t => {
  const host = await desktop(t, true);
  const callNested = host.action('call-reviewer');
  host.view.navigate(host.context, 'team');
  await host.settle();
  assert.equal(host.view.data.members[0].role, profiles.root.role);
  callNested();
  assert.equal(host.view.form, null);
  assert.deepEqual(host.launches(), []);
});

test('Work items reader controls preserve the exact saved and archived output and original scope', async t => {
  const host = await desktop(t, true);
  const { view, space, engine, nested, context, clipboard, requests } = host;
  const examples = JSON.parse(readFileSync(new URL('../specs/002-work-item-review/contracts/examples.json', import.meta.url)));
  const item = examples.inReview.item;
  const screen = { kind: 'detail', id: item.id, item, scope: { project: nested, anchor: nested, engine, space: space.id } };
  view.tab = 'activity';
  view.workspace.view = 'work-items';
  view.data = { project: nested, folder: nested, git: {}, errors: [] };
  view.workItems.current = screen;
  const requestCount = requests.length;

  const output = '\ufeffRead this\r\nUnicode: \u{1F43B}\nLast line.';
  item.result.output = output;
  host.click('read-work-item-output');
  const editor = view.handoffReader.editor;
  assert.equal(editor.value(), output);
  assert.equal(editor.options.readonly, true);
  assert.equal(context.focus, view.lifecycleFocus.readerCopy);
  assert.match(host.control('copy-reader-handoff').accessibleName, /Copy saved handoff.*Terminal screen capture.*Review the handoff/);
  host.click('copy-reader-handoff');
  host.click('back-from-handoff');
  assert.deepEqual(clipboard, [output]);
  assert.equal(editor.released, true);
  assert.equal(context.focus, view.lifecycleFocus.readOutput);

  screen.archived = { review: examples.archivedReview.archivedReview };
  item.lifecycle.nextAction = 'A next action from the current cycle.';
  assert.equal(host.control('read-work-item-output'), null);
  host.click('frozen-output-toggle');
  assert.equal(view.handoffReader.editor.value(), screen.archived.review.capture.output);
  assert.doesNotMatch(host.control('copy-reader-handoff').accessibleName, /current cycle/);
  const staleCopy = host.action('copy-reader-handoff');
  host.click('back-from-handoff');
  assert.equal(context.focus, view.lifecycleFocus.output);
  staleCopy();
  screen.archived.review.capture.output += 'altered';
  assert.equal(host.control('frozen-output-toggle'), null);

  screen.archived = null;
  const staleReader = host.action('read-work-item-output');
  host.selectMachine();
  staleReader();
  assert.equal(view.handoffReader, null);
  assert.deepEqual(clipboard, [output]);
  assert.equal(requests.length, requestCount);
});
