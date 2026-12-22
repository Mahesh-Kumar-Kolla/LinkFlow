import test from 'node:test';
import assert from 'node:assert/strict';
import { vtUrlId, vtVerdict, pickUrls, checkVirusTotal } from '../app/lib/virustotal.js';
import { isBlockedUrl } from '../app/lib/blockedHost.js';

test('url id is base64url without padding', () => {
  assert.equal(vtUrlId('http://www.example.com/'), Buffer.from('http://www.example.com/').toString('base64url'));
  assert.doesNotMatch(vtUrlId('https://example.com/?q=ü>>>???'), /[+/=]/);
});

test('verdicts', () => {
  assert.equal(vtVerdict({ malicious: 3, harmless: 60 }).verdict, 'malicious');
  assert.equal(vtVerdict({ malicious: 1, harmless: 60 }).verdict, 'suspicious');
  assert.equal(vtVerdict({ harmless: 60 }).verdict, 'clean');
  assert.equal(vtVerdict(undefined).verdict, 'unknown');
});

test('final URL first, no repeats, at most 4', () => {
  assert.deepEqual(pickUrls(['a', 'b', 'a', 'c', 'd', 'e']), ['e', 'a', 'b', 'c']);
});

test('no key means no lookup', async () => {
  assert.equal(await checkVirusTotal(['http://a.com/'], '', () => assert.fail('called')), null);
});

test('handles not found, rate limit and network errors', async () => {
  const reply = { 'http://a.com/': 404, 'http://b.com/': 429 };
  const fake = async (u) => {
    const url = Buffer.from(u.split('/').pop(), 'base64url').toString();
    if (!reply[url]) throw new Error('offline');
    return { status: reply[url], ok: false };
  };
  const out = await checkVirusTotal(['http://a.com/', 'http://b.com/', 'http://c.com/'], 'key', fake);
  assert.deepEqual(Object.fromEntries(out.map((r) => [r.url, r.verdict])), {
    'http://a.com/': 'not_found', 'http://b.com/': 'rate_limited', 'http://c.com/': 'error',
  });
});

test('private addresses are blocked', () => {
  for (const u of ['http://localhost', 'http://127.0.0.1', 'http://2130706433', 'http://0x7f.1', 'http://10.1.1.1', 'http://172.16.0.1',
    'http://172.31.255.1', 'http://192.168.1.1', 'http://169.254.169.254', 'http://[::1]', 'http://[fd00::1]', 'http://[::ffff:127.0.0.1]',
    'http://localhost.', 'http://nas.local', 'ftp://example.com']) assert.equal(isBlockedUrl(new URL(u)), true, u);
});

test('public addresses are allowed', () => {
  for (const u of ['https://example.com', 'http://8.8.8.8', 'http://172.32.0.1', 'http://100.128.0.1', 'https://10.example.com', 'http://[2606:4700::1111]'])
    assert.equal(isBlockedUrl(new URL(u)), false, u);
});
