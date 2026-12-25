const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { EventEmitter, once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');

const chrome = process.env.CHROME_BIN || (process.platform === 'win32'
  ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
      .filter(Boolean)
      .map(root => path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      .find(existsSync) || 'chrome.exe'
  : process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : 'google-chrome');

function openBrowser(profile) {
  const browser = spawn(chrome, [
    '--headless', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-pipe', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const requests = new Map();
  const events = new EventEmitter();
  const exited = new Promise(resolve => browser.once('close', resolve));
  let nextId = 0;
  let buffer = '';
  let stopped;

  function stop(error) {
    stopped ||= error;
    for (const request of requests.values()) request.reject(stopped);
  }

  browser.on('error', stop);
  browser.on('close', code => stop(new Error(`Chrome exited (${code})`)));
  browser.stdio[3].on('error', stop);
  browser.stdio[4].on('error', stop);
  browser.stdio[4].setEncoding('utf8');
  browser.stdio[4].on('data', chunk => {
    buffer += chunk;
    let end;
    // Chrome's CDP pipe sends null-delimited JSON messages on file descriptor 4.
    while ((end = buffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const request = requests.get(message.id);
      if (request) {
        if (message.error) request.reject(new Error(message.error.message));
        else request.resolve(message.result);
      } else if (message.method) {
        events.emit(message.method, message.params, message.sessionId);
      }
    }
  });

  async function send(method, params = {}, sessionId) {
    if (stopped) throw stopped;
    const id = ++nextId;
    const { promise, resolve, reject } = Promise.withResolvers();
    requests.set(id, { resolve, reject });
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for Chrome: ${method}`)), 10_000);
    try {
      browser.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
      return await promise;
    } finally {
      clearTimeout(timer);
      requests.delete(id);
    }
  }

  async function close() {
    if (!stopped) {
      try { await send('Browser.close'); } catch { /* Chrome may close before responding. */ }
    }
    const timer = setTimeout(() => browser.kill(), 2_000);
    try { await exited; } finally { clearTimeout(timer); }
  }

  return { send, events, close };
}

// Open the real standalone file; no local server, external requests or npm packages are needed.
test('knowledge network works from file:// in Chrome', async () => {
  const profile = await mkdtemp(path.join(tmpdir(), 'rl-network-chrome-'));
  const browser = openBrowser(profile);
  const pageErrors = [];
  try {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => browser.send(method, params, sessionId);
    const evaluate = async expression => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    browser.events.on('Runtime.exceptionThrown', ({ exceptionDetails }, session) => {
      if (session === sessionId) pageErrors.push(exceptionDetails.exception?.description || exceptionDetails.text);
    });
    browser.events.on('Log.entryAdded', ({ entry }, session) => {
      if (session === sessionId && entry.level === 'error') pageErrors.push(entry.text);
    });
    await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable')]);
    const loadTimeout = AbortSignal.timeout(10_000);
    const [navigation] = await Promise.all([
      send('Page.navigate', { url: pathToFileURL(path.join(__dirname, 'index.html')).href }),
      once(browser.events, 'Page.loadEventFired', { signal: loadTimeout }),
    ]);
    assert.equal(navigation.errorText, undefined);
    assert.equal(await evaluate('location.protocol'), 'file:');
    assert.equal(await evaluate('[...document.styleSheets].some(sheet => sheet.href?.endsWith("/style.css"))'), true);

    const counts = await evaluate('({ topics: RL_GRAPH.nodes.length, edges: RL_GRAPH.edges.length })');
    assert.ok(counts.topics > 0 && counts.edges > 0);
    const graphState = () => evaluate(`({
      ids: [...document.querySelectorAll('#graph .node')].filter(el => getComputedStyle(el).display !== 'none').map(el => el.dataset.id),
      edges: [...document.querySelectorAll('#graph .edge')].filter(el => getComputedStyle(el).display !== 'none').length,
      topics: document.querySelectorAll('#topics button').length
    })`);
    const set = (id, value, event) => evaluate(`(() => {
      const input = document.getElementById(${JSON.stringify(id)});
      input.value = ${JSON.stringify(value)};
      input.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true }));
    })()`);
    const before = await graphState();
    assert.equal(before.ids.length, counts.topics);
    assert.equal(before.edges, counts.edges);
    assert.equal(before.topics, counts.topics);

    await set('search', 'pPo', 'input');
    assert.deepEqual(await graphState(), { ids: ['policy-gradient'], edges: 0, topics: 1 });
    assert.equal(await evaluate(`(() => {
      const node = document.querySelector('#graph [data-id="policy-gradient"]');
      node.focus();
      return document.activeElement === node && node.tabIndex === 0;
    })()`), true);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.equal(await evaluate(`document.querySelector('#graph [data-id="policy-gradient"]').getAttribute('aria-pressed')`), 'true');
    assert.equal(await evaluate(`document.querySelector('#details a')?.href`),
      'https://github.com/ZaynLeung/Reinforcement-Learning-Frontier/blob/main/docs/algorithms.md#policy-gradient');

    await set('search', '', 'input');
    await set('group', 'algorithms', 'change');
    const algorithms = await evaluate(`RL_GRAPH.nodes.filter(node => node.group === 'algorithms').map(node => node.id)`);
    assert.ok(algorithms.length > 1 && algorithms.length < counts.topics);
    assert.deepEqual((await graphState()).ids, algorithms);
    await set('group', '', 'change');
    await set('relation', 'uses', 'change');
    const uses = await evaluate(`(() => {
      const edges = RL_GRAPH.edges.filter(edge => edge.type === 'uses');
      const ids = new Set(edges.flatMap(edge => [edge.source, edge.target]));
      return { ids: RL_GRAPH.nodes.filter(node => ids.has(node.id)).map(node => node.id), edges: edges.length, topics: ids.size };
    })()`);
    assert.ok(uses.edges > 0 && uses.edges < counts.edges);
    assert.deepEqual(await graphState(), uses);
    assert.equal(await evaluate(`document.querySelector('#graph [data-id="policy-gradient"]').getAttribute('aria-pressed')`), 'true');

    await evaluate(`document.getElementById('zoom-in').click()`);
    assert.equal(await evaluate(`document.getElementById('zoom-out').disabled`), false);
    await evaluate(`document.getElementById('reset').click()`);
    assert.deepEqual(await graphState(), before);
    assert.deepEqual(await evaluate(`['search', 'group', 'relation'].map(id => document.getElementById(id).value)`), ['', '', '']);
    assert.equal(await evaluate(`document.getElementById('zoom-out').disabled`), true);
    assert.equal(await evaluate(`document.querySelector('#graph [aria-pressed="true"]') === null`), true);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
