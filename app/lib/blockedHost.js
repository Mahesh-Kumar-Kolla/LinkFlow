// Stops LinkFlow from being used to reach private networks (SSRF).
function blockedIPv4(host) {
  const p = host.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = p;
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

// Takes a URL object. new URL() already turns forms like http://2130706433 into 127.0.0.1.
export function isBlockedUrl(u) {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || /\.(localhost|local|internal)$/.test(host)) return true;
  if (host.startsWith('[')) {
    const ip = host.slice(1, -1);
    return ip === '::' || ip === '::1' || /^(f[cd]|fe[89ab]|ff)/.test(ip) || ip.startsWith('::ffff:') || ip.startsWith('64:ff9b:');
  }
  return blockedIPv4(host);
}
