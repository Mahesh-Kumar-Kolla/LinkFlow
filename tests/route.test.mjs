import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/follow/route.js';

const post = async (url) => (await POST(new Request('http://t/', { method: 'POST', body: JSON.stringify({ url }) }))).json();

function fakeFetch(pages, calls) {
  return async (u) => {
    const url = String(u);
    calls.push(url);
    if (url.startsWith('https://www.virustotal.com/')) {
      return Response.json({ data: { attributes: { last_analysis_stats: { malicious: 5, harmless: 60 } } } });
    }
    const location = pages[url];
    return new Response(null, location ? { status: 302, headers: { location } } : { status: 200 });
  };
}

test('does not follow a redirect to a private address', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', fakeFetch({ 'https://short.example/': 'http://169.254.169.254/latest' }, calls));
  const r = await post('https://short.example/');
  assert.equal(r.safety.level, 'danger');
  assert.deepEqual(r.safety.threats, ['BLOCKED_REDIRECT']);
  assert.ok(!calls.some((c) => c.includes('169.254')), 'private address was requested');
});

test('VirusTotal hit on a hop turns the result to danger', async (t) => {
  process.env.VIRUSTOTAL_API_KEY = 'test';
  t.after(() => delete process.env.VIRUSTOTAL_API_KEY);
  t.mock.method(globalThis, 'fetch', fakeFetch({ 'https://a.example/': 'https://b.example/' }, []));
  const r = await post('https://a.example/');
  assert.equal(r.redirects.length, 2);
  assert.equal(r.safety.level, 'danger');
  assert.match(r.safety.message, /5 of 65 engines/);
});
