'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const {
  normalizeProxyUrl,
  redactProxyUrl,
  normalizeNoProxy,
  proxyEnv,
  applyProxyEnv,
  detectSystemProxy,
  createNetworkSettings,
  describeNetworkError,
  probeHost,
  testConnectivity
} = require('./meter-cli-network');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-network-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A local server that answers with `handle(socket)`; closed when the test ends. */
async function listen(t, handle) {
  const sockets = new Set();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    handle(socket);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  return server.address().port;
}

/** Reads until `done(buffer)` returns true. */
function collect(socket, done) {
  return new Promise((resolve) => {
    let buf = Buffer.alloc(0);
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (done(buf)) {
        socket.removeListener('data', onData);
        resolve(buf);
      }
    };
    socket.on('data', onData);
  });
}

const isClientHello = buf => buf.length >= 6 && buf[0] === 0x16 && buf[1] === 0x03 && buf[5] === 0x01;

test('proxy addresses are checked, completed and shown without the password', () => {
  assert.equal(normalizeProxyUrl('127.0.0.1:7890'), 'http://127.0.0.1:7890');
  assert.equal(normalizeProxyUrl(' socks5h://user:p%40ss@proxy.local:1080 '), 'socks5h://user:p%40ss@proxy.local:1080');
  assert.equal(normalizeProxyUrl('https://proxy.local'), 'https://proxy.local:443');
  assert.equal(normalizeProxyUrl('http://[::1]:8080'), 'http://[::1]:8080');
  for (const bad of ['', 'ftp://x:21', 'http://a b:80', 'http://x:0', 'http://x:8080/path', 'not a url', null]) {
    assert.equal(normalizeProxyUrl(bad), null, String(bad));
  }
  assert.equal(redactProxyUrl('socks5://u:secret@127.0.0.1:1080'), 'socks5://u:***@127.0.0.1:1080');
  assert.equal(redactProxyUrl('http://127.0.0.1:7890'), 'http://127.0.0.1:7890');

  const noProxy = normalizeNoProxy(' corp.local; 10.0.0.0/8 ,corp.local ');
  for (const entry of ['localhost', '127.0.0.1', '::1', 'corp.local', '10.0.0.0/8']) {
    assert.ok(noProxy.split(',').includes(entry), entry);
  }
  assert.equal(noProxy.split(',').filter(entry => entry === 'corp.local').length, 1);
});

test('the proxy replaces proxy variables in any letter case and is off when disabled', () => {
  assert.deepEqual(proxyEnv({ enabled: false, url: 'http://127.0.0.1:7890' }), {});
  const env = applyProxyEnv({ PATH: '/bin', Https_Proxy: 'http://old:1', no_proxy: 'x' }, { enabled: true, url: 'socks5h://127.0.0.1:1080', noProxy: '' });
  assert.equal(env.PATH, '/bin');
  assert.equal(env.Https_Proxy, undefined);
  assert.equal(env.HTTPS_PROXY, 'socks5://127.0.0.1:1080');
  assert.equal(env.https_proxy, 'socks5://127.0.0.1:1080');
  assert.equal(env.ALL_PROXY, 'socks5://127.0.0.1:1080');
  assert.match(env.NO_PROXY, /localhost/);
  const untouched = { PATH: '/bin', HTTPS_PROXY: 'http://mine:3128' };
  assert.deepEqual(applyProxyEnv(untouched, { enabled: false, url: '' }), untouched);
});

test('the system proxy is read from Windows, macOS or the environment', () => {
  const win = detectSystemProxy({
    platform: 'win32',
    env: {},
    exec: () => [
      'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings',
      '    ProxyEnable    REG_DWORD    0x1',
      '    ProxyServer    REG_SZ    http=127.0.0.1:7890;https=127.0.0.1:7890;socks=127.0.0.1:7891',
      '    ProxyOverride    REG_SZ    localhost;127.*;<local>'
    ].join('\r\n')
  });
  assert.equal(win.url, 'http://127.0.0.1:7890');
  assert.equal(win.noProxy, 'localhost,127.*,<local>');
  assert.match(win.source, /Windows/);

  const off = detectSystemProxy({ platform: 'win32', env: {}, exec: () => '    ProxyEnable    REG_DWORD    0x0\r\n    ProxyServer    REG_SZ    127.0.0.1:7890' });
  assert.equal(off, null);

  const mac = detectSystemProxy({
    platform: 'darwin',
    env: {},
    exec: () => '<dictionary> {\n  HTTPEnable : 0\n  HTTPSEnable : 0\n  SOCKSEnable : 1\n  SOCKSPort : 7891\n  SOCKSProxy : 127.0.0.1\n}'
  });
  assert.equal(mac.url, 'socks5://127.0.0.1:7891');

  const fromEnv = detectSystemProxy({ platform: 'linux', env: { https_proxy: '127.0.0.1:8888', NO_PROXY: 'corp' } });
  assert.deepEqual(fromEnv, { url: 'http://127.0.0.1:8888', noProxy: 'corp', source: '环境变量' });
  assert.equal(detectSystemProxy({ platform: 'win32', env: {}, exec: () => { throw new Error('no reg'); } }), null);
});

test('network settings are validated and kept in a private file', (t) => {
  const dir = tempDir(t);
  const settings = createNetworkSettings({ stateDir: dir });
  assert.deepEqual(settings.get(), { enabled: false, url: '', noProxy: '', display: '' });
  assert.throws(() => settings.update({ enabled: true }), { code: 'INVALID_SETTING' }, 'enabling needs an address');
  assert.throws(() => settings.update({ url: 'ftp://x:21' }), { code: 'INVALID_SETTING' });
  assert.throws(() => settings.update({ enabled: 'yes', url: '127.0.0.1:7890' }), { code: 'INVALID_SETTING' });

  const saved = settings.update({ enabled: true, url: 'http://me:pw@127.0.0.1:7890', noProxy: 'corp.local' });
  assert.equal(saved.display, 'http://me:***@127.0.0.1:7890');
  assert.equal(settings.env().HTTPS_PROXY, 'http://me:pw@127.0.0.1:7890');
  assert.equal(settings.apply({ PATH: '/bin' }).HTTP_PROXY, 'http://me:pw@127.0.0.1:7890');

  const file = path.join(dir, 'cli-console-network.json');
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const reloaded = createNetworkSettings({ stateDir: dir });
  assert.equal(reloaded.get().enabled, true);
  assert.match(reloaded.get().noProxy, /corp\.local/);

  // Clearing the address turns the proxy off only when asked; an enabled proxy needs an address.
  assert.throws(() => reloaded.update({ url: '' }), { code: 'INVALID_SETTING' });
  assert.equal(reloaded.update({ enabled: false, url: '' }).enabled, false);
  assert.deepEqual(reloaded.env(), {});
});

test('connectivity goes through an HTTP proxy with CONNECT and reports what failed', async (t) => {
  const seen = [];
  const port = await listen(t, async (socket) => {
    const head = (await collect(socket, buf => buf.includes('\r\n\r\n'))).toString('latin1');
    seen.push(head);
    if (!/Proxy-Authorization: Basic /.test(head)) {
      socket.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
      return;
    }
    socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
    const hello = await collect(socket, isClientHello);
    seen.push(hello.includes(Buffer.from('oauth2.googleapis.com')) ? 'sni' : 'no-sni');
    socket.destroy();
  });

  await assert.rejects(probeHost('oauth2.googleapis.com', `http://127.0.0.1:${port}`, 3000), /用户名和密码/);
  assert.match(seen[0], /^CONNECT oauth2\.googleapis\.com:443 HTTP\/1\.1\r\n/);

  // With a password the tunnel opens and TLS starts with the right server name.
  await assert.rejects(probeHost('oauth2.googleapis.com', `http://me:pw@127.0.0.1:${port}`, 3000));
  assert.match(seen[1], new RegExp(`Proxy-Authorization: Basic ${Buffer.from('me:pw').toString('base64')}`));
  assert.equal(seen[2], 'sni');
});

test('connectivity goes through a SOCKS5 proxy with a username and password', async (t) => {
  const seen = {};
  const port = await listen(t, async (socket) => {
    const greeting = await collect(socket, buf => buf.length >= 2 && buf.length >= 2 + buf[1]);
    seen.methods = [...greeting.subarray(2)];
    socket.write(Buffer.from([0x05, 0x02]));
    const auth = await collect(socket, buf => buf.length >= 2 && buf.length >= 3 + buf[1] && buf.length >= 3 + buf[1] + buf[2 + buf[1]]);
    const userLen = auth[1];
    seen.user = auth.subarray(2, 2 + userLen).toString();
    seen.pass = auth.subarray(3 + userLen, 3 + userLen + auth[2 + userLen]).toString();
    socket.write(Buffer.from([0x01, 0x00]));
    const request = await collect(socket, buf => buf.length >= 5 && buf.length >= 7 + buf[4]);
    seen.host = request.subarray(5, 5 + request[4]).toString();
    seen.port = request.readUInt16BE(5 + request[4]);
    socket.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0x01, 0xbb]));
    await collect(socket, isClientHello);
    seen.tls = true;
    socket.destroy();
  });
  await assert.rejects(probeHost('cloudcode-pa.googleapis.com', `socks5://u%40x:p%3Ass@127.0.0.1:${port}`, 3000));
  assert.deepEqual(seen, { methods: [0x00, 0x02], user: 'u@x', pass: 'p:ss', host: 'cloudcode-pa.googleapis.com', port: 443, tls: true });
});

test('connectivity results name each service and explain failures in words', async (t) => {
  const result = await testConnectivity({
    proxyUrl: 'http://me:pw@127.0.0.1:9',
    targets: [{ host: 'a.example', label: '甲' }, { host: 'b.example', label: '乙' }],
    probe: async (host, proxy) => {
      assert.equal(proxy, 'http://me:pw@127.0.0.1:9');
      if (host === 'a.example') return 404;
      throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' });
    }
  });
  assert.equal(result.allOk, false);
  assert.equal(result.via, 'http://me:***@127.0.0.1:9');
  assert.deepEqual(result.results.map(r => [r.label, r.ok, r.status || r.error]), [['甲', true, 404], ['乙', false, describeNetworkError({ code: 'ECONNREFUSED' }, true)]]);
  assert.match(result.results[1].error, /代理/);

  // A closed local port: the probe fails quickly with a clear reason.
  const closed = await listen(t, socket => socket.destroy());
  const real = await testConnectivity({ proxyUrl: `http://127.0.0.1:${closed}`, targets: [{ host: 'oauth2.googleapis.com', label: '登录' }], timeoutMs: 3000 });
  assert.equal(real.allOk, false);
  assert.ok(real.results[0].error);
  assert.equal(describeNetworkError({ code: 'ENOTFOUND' }, false), '解析不到域名，可能需要代理');
});
