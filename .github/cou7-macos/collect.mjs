import { execFile } from 'node:child_process';
import { existsSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const [root, hc, node, cli, project, itemId, archProbe] = process.argv.slice(2);
const emit = (stage, value) => process.stdout.write(JSON.stringify({ stage, value }) + '\n');
async function command(file, args, options = {}) {
  const r = await exec(file, args, { cwd:project, timeout:90000, maxBuffer:1024*1024, ...options });
  return JSON.parse(r.stdout);
}
function ready() {
  const path = join(root, 'fixture-ready.json');
  return new Promise((resolve, reject) => {
    let timer, done = false;
    const finish = error => {
      if (done) return; done = true; clearTimeout(timer); watcher.close();
      if (error) reject(error); else { try { resolve(JSON.parse(readFileSync(path, 'utf8'))); } catch { reject(new Error('fixture_ready_invalid')); } }
    };
    const check = () => { if (existsSync(path)) finish(); };
    const watcher = watch(root, check);
    timer = setTimeout(() => finish(new Error('fixture_ready_not_observed')), 70000);
    emit('collector_armed', { interface:'filesystem_event', target:'owned_synthetic_fixture' });
    check();
  });
}
try {
  const fixture = await ready();
  if (!/^t[0-9a-z]+$/.test(fixture.address) || !Number.isSafeInteger(fixture.pid) || fixture.pid <= 0) throw new Error('fixture_ready_invalid');
  const participant = await command(hc, ['get','--json',fixture.address]);
  const terminals = await command(hc, ['ls','--all','--json']);
  const workers = terminals.terminals.filter(x => x.name?.startsWith('c-job-'));
  if (workers.length !== 1) throw new Error('owned_worker_not_unique');
  const worker = workers[0];
  const processInfo = await command(archProbe, [node, String(fixture.pid)]);
  const participantWait = command(hc, ['wait','--json',fixture.address,'--timeout','80']);
  const workerWait = command(hc, ['wait','--json',worker.address,'--timeout','80']);
  writeFileSync(join(root, 'fixture-release.txt'), 'release');
  const [p, w] = await Promise.all([participantWait, workerWait]);
  let pidAlive = true;
  try { process.kill(fixture.pid, 0); } catch (error) { if (error.code === 'ESRCH') pidAlive = false; else throw error; }
  const item = (await command(node, [cli,'work-item','show','--id',itemId])).item;
  const created = JSON.parse(readFileSync(join(root, 'ui-created.json'), 'utf8'));
  const session = item.job?.sessionId;
  if (!session) throw new Error('item_session_missing');
  const status = await command(node, [cli,'status','--session',session]);
  const result = await command(node, [cli,'result','--session',session]);
  const events = readFileSync(join(root, 'fixture-events.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  const launches = readFileSync(join(root, 'fixture-launches.txt'),'utf8').trim().split('\n').filter(Boolean);
  const output = String(item.result?.output ?? '');
  const record = { interface:'Core_and_installed_CLI', id:item.id, title:item.title, criteria:item.criteria,
    roleId:item.roleId, revision:item.lifecycle?.revision, createdRevision:created.revision, state:item.state, nextAction:item.nextAction, job:item.job,
    participantBefore:{address:participant.address, turn:participant.turn, state:participant.state, status:participant.status?.state},
    participantWait:{ended:p.ended, reason:p.reason, turn:p.turn, status:p.status},
    workerBefore:{address:worker.address, state:worker.state, turn:worker.turn},
    workerWait:{ended:w.ended, reason:w.reason, exitCode:w.exit_code},
    fixturePidAliveAfterWorker:pidAlive, fixtureProcess:processInfo,
    jobReadback:{sessionId:status.sessionId, state:status.state, deliveryState:status.deliveryState,
      address:status.participant?.address, power:status.participant?.power, workerAddress:status.worker?.address},
    resultReadback:{sessionId:result.sessionId, ready:result.ready, turn:result.turn},
    resultSource:item.result?.source, captureScope:item.result?.captureScope,
    expectedHeading:output.includes('Heading: # macOS Native Checkpoint'),
    expectedNext:output.includes('Next action: compare the heading with the saved criteria.'),
    events:events.map(x => x.event), assignmentCount:events.filter(x => x.event === 'assignment').length, launchCount:launches.length };
  emit('delivery_observation', record);
  const ok = item.id === itemId && created.id === itemId && Number.isSafeInteger(created.revision) && created.revision >= 1 &&
    item.lifecycle?.revision >= created.revision && item.title === 'macOS native checkpoint' && item.roleId === 'verifier' &&
    JSON.stringify(item.criteria) === JSON.stringify(['Name the first heading.', 'Give a concrete next action.']) &&
    item.lifecycle?.revision >= 1 && item.state === 'result_ready' && item.job?.linked === true &&
    item.job.deliveryState === 'acknowledged' && item.job.outcome === 'completed' &&
    status.sessionId === session && result.sessionId === session && result.ready === true && status.deliveryState === 'acknowledged' &&
    item.job.address === fixture.address && status.participant?.address === fixture.address && status.participant?.power === 'off' && status.worker?.address === worker.address && worker.state === 'live' &&
    p.ended === true && p.reason === 'status' && p.status === 'done' && p.turn > participant.turn && participant.status?.state === 'working' && result.turn === p.turn &&
    w.ended === true && w.reason === 'exit' && w.exit_code === 0 && processInfo.pathMatchesOwnedBinary === true && processInfo.translated === false && processInfo.sameUid === true &&
    !pidAlive && record.expectedHeading && record.expectedNext && record.resultSource === 'terminal_screen' &&
    item.nextAction === 'Review the handoff against the acceptance criteria.' && record.assignmentCount === 1 && launches.length === 1 &&
    events.filter(x => x.event === 'result').length === 1 && !events.some(x => x.event === 'error');
  emit('delivery_verdict', { pass:ok });
  if (!ok) process.exitCode = 1;
} catch (error) {
  const code = /^[a-z_]+$/.test(error.message) ? error.message : 'collection_exception';
  emit('delivery_failure', { code });
  process.exitCode = 1;
}
