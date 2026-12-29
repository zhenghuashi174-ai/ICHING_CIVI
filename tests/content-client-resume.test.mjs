// Controller-level concurrency fixtures, never evidence of native browser/cloud events.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createContentController, CACHE_KEY } from '../content-client.js';

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function fixture({ hold = [1], fail = [], cached } = {}) {
  let version = 1, active = 0, maximumActive = 0;
  const gates = new Map(hold.map(n => [n, deferred()]));
  const starts = new Map(), requests = [], renders = [], states = [];
  const started = n => {
    if (!starts.has(n)) starts.set(n, deferred());
    return starts.get(n);
  };
  const fetcher = async raw => {
    const url = new URL(raw, 'https://fixture.invalid');
    if (url.pathname.endsWith('/version')) {
      const call = requests.length + 1, captured = version;
      requests.push(captured);
      active++; maximumActive = Math.max(maximumActive, active);
      started(call).resolve();
      try {
        await gates.get(call)?.promise;
        if (fail.includes(call)) return new Response('unavailable', { status: 503 });
        return Response.json({ data: { publicVersion: captured, releaseId: 'release-' + captured } });
      } finally { active--; }
    }
    const pinned = Number(url.searchParams.get('publicVersion'));
    if (url.pathname.endsWith('/articles') || url.pathname.endsWith('/issues'))
      return Response.json({ publicVersion: pinned, releaseId: 'release-' + pinned, data: [], pagination: { page: 1, pageSize: 100, total: 0 } });
    return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 });
  };
  const controller = createContentController({
    fetcher,
    storage: { getItem: () => cached, setItem: (key, value) => { assert.equal(key, CACHE_KEY); cached = value; } },
    render: value => renders.push(value.publicVersion),
    status: value => states.push(value),
  });
  return {
    controller, requests, renders, states,
    publish: value => { version = value; },
    started: n => started(n).promise,
    release: n => gates.get(n)?.resolve(),
    releaseAll: () => gates.forEach(gate => gate.resolve()),
    maximumActive: () => maximumActive,
    cached: () => cached,
  };
}

test('a restore during an older in-flight check follows up and reads the newly published version', async t => {
  const f = fixture(); t.after(f.releaseAll);
  const first = f.controller.check('initial'); await f.started(1);
  f.publish(2);
  const restored = f.controller.check('pageshow'); f.release(1);
  await Promise.all([first, restored]);
  assert.deepEqual(f.requests, [1, 2]);
  assert.deepEqual(f.renders, [1, 2]);
  assert.deepEqual(f.states.map(s => s.trigger), ['initial', 'pageshow']);
  assert.equal(JSON.parse(f.cached()).publicVersion, 2);
  assert.equal(f.maximumActive(), 1);
});

test('a resume burst coalesces one follow-up and periodic ticks do not build a backlog', async t => {
  const f = fixture(); t.after(f.releaseAll);
  const first = f.controller.check('initial'); await f.started(1); f.publish(2);
  const waiting = ['focus', 'visibility', 'pageshow', 'interval', 'interval'].map(reason => f.controller.check(reason));
  f.release(1); await Promise.all([first, ...waiting]);
  assert.deepEqual(f.requests, [1, 2]);
  assert.deepEqual(f.states.map(s => s.trigger), ['initial', 'focus']);
  assert.equal(f.maximumActive(), 1);
});

test('a failed check preserves the confirmed cache while a queued restore can recover', async t => {
  const cached = JSON.stringify({ schema: 1, publicVersion: 1, releaseId: 'release-1', articles: [], issues: [], archiveArticles: [], pages: { about: null, 'author-guidelines': null }, copy: null, board: null, publication: null });
  const f = fixture({ fail: [1], cached }); t.after(f.releaseAll);
  const first = f.controller.check('initial'); await f.started(1); f.publish(2);
  const restored = f.controller.check('visibility');
  assert.equal(f.cached(), cached);
  f.release(1); await Promise.all([first, restored]);
  assert.deepEqual(f.states.map(s => [s.state, s.version, s.trigger]), [['stale', 1, 'initial'], ['current', 2, 'visibility']]);
  assert.deepEqual(f.renders, [1, 2]);
  assert.equal(JSON.parse(f.cached()).publicVersion, 2);
});

test('stop discards a queued restore without changing the existing in-flight completion or manual checks', async t => {
  const f = fixture(); t.after(f.releaseAll);
  const first = f.controller.check('initial'); await f.started(1); f.publish(2);
  const restored = f.controller.check('pageshow'); f.controller.stop(); f.release(1);
  await Promise.all([first, restored]);
  assert.deepEqual(f.requests, [1]);
  await f.controller.check('manual');
  assert.deepEqual(f.renders, [1, 2]);
  assert.deepEqual(f.states.map(s => s.trigger), ['initial', 'manual']);
});

test('another restore during the follow-up is retained and checks remain serialized', async t => {
  const f = fixture({ hold: [1, 2] }); t.after(f.releaseAll);
  const first = f.controller.check('initial'); await f.started(1); f.publish(2);
  const restored = f.controller.check('pageshow'); f.release(1);
  const followUpStarted = await Promise.race([f.started(2).then(() => true), first.then(() => false)]);
  assert.equal(followUpStarted, true, 'The first restore must not disappear behind the older check');
  f.publish(3); const focused = f.controller.check('focus'); f.release(2);
  await Promise.all([first, restored, focused]);
  assert.deepEqual(f.requests, [1, 2, 3]);
  assert.deepEqual(f.renders, [1, 2, 3]);
  assert.equal(f.maximumActive(), 1);
});
