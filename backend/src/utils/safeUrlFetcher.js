const dns = require('dns').promises;
const net = require('net');
const ApiError = require('./ApiError');

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB (matches HTML file upload limit)
const MAX_REDIRECTS = 5;

const ALLOWED_CONTENT_TYPES = [
  'text/html',
  'application/xhtml+xml',
  'text/plain',
  'application/json',
  'application/ld+json',
];

/**
 * Check if an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * carrier-grade NAT, multicast, or unspecified ranges.
 */
const isPrivateOrReservedIp = (ip) => {
  if (!ip || typeof ip !== 'string') return true;
  let normalized = ip.trim().toLowerCase();

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) {
      normalized = mapped;
    }
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8 ("this network")
    if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a >= 224) return true; // Multicast / Reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    const clean = normalized.split('%')[0];
    if (clean === '::' || clean === '::1') return true; // Unspecified / Loopback
    if (clean.startsWith('fe80:') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (clean.startsWith('fc') || clean.startsWith('fd')) {
      return true; // Unique local address fc00::/7
    }
    if (clean.startsWith('ff')) {
      return true; // Multicast ff00::/8
    }
    return false;
  }

  return true;
};

const isBlockedHostname = (hostname) => {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host);
  }
  return false;
};

/**
 * Validate URL syntax, protocol, host, and DNS resolution (SSRF protection).
 */
const validatePublicUrl = async (rawUrl, lookupFn = dns.lookup) => {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new ApiError('A valid public website URL is required', 400);
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ApiError('Invalid URL format. Please enter a full http:// or https:// URL.', 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiError('Only HTTP and HTTPS URLs are allowed', 400);
  }

  if (parsed.username || parsed.password) {
    throw new ApiError('URLs with embedded credentials are not allowed', 400);
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(hostname)) {
    throw new ApiError('Access to localhost or private/internal network addresses is blocked', 400);
  }

  if (!net.isIP(hostname)) {
    let records;
    try {
      records = await lookupFn(hostname, { all: true });
    } catch {
      throw new ApiError(`Could not resolve hostname "${hostname}"`, 400);
    }

    if (!Array.isArray(records) || records.length === 0) {
      throw new ApiError(`No DNS records found for "${hostname}"`, 400);
    }

    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new ApiError('URL resolves to a private or restricted IP address', 400);
      }
    }
  }

  return parsed;
};

const readBodyWithLimit = async (response, maxBytes) => {
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    throw new ApiError(`Remote page exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB)`, 413);
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    const text = await response.text();
    const buf = Buffer.from(text, 'utf8');
    if (buf.length > maxBytes) {
      throw new ApiError(`Remote page exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB)`, 413);
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel errors
        }
        throw new ApiError(`Remote page exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB)`, 413);
      }
      chunks.push(Buffer.from(value));
    }
  }

  return Buffer.concat(chunks, total);
};

/**
 * Fetch a public webpage safely with SSRF checks, redirect validation,
 * timeout, content-type enforcement, and byte-size cap.
 */
const fetchPublicWebpage = async (rawUrl, options = {}) => {
  const {
    fragment = '',
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    fetchImpl = global.fetch,
    lookupFn = dns.lookup,
  } = options;

  if (typeof fetchImpl !== 'function') {
    throw new ApiError('HTTP fetch is not available in this runtime', 500);
  }

  const initialParsed = await validatePublicUrl(rawUrl, lookupFn);
  const resolvedFragment = String(fragment || initialParsed.hash || '')
    .replace(/^#/, '')
    .trim();

  let currentUrl = new URL(initialParsed.toString());
  currentUrl.hash = '';

  let response = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      response = await fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SocialFlow-CalendarFetcher/1.0 (+https://socialflow.app)',
          Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.1',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err?.name === 'AbortError') {
        throw new ApiError('Timed out while fetching the remote webpage', 504);
      }
      throw new ApiError('Unable to reach the target URL. Please verify the website is publicly accessible.', 502);
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new ApiError('Remote server returned an invalid redirect response', 502);
      }
      if (hop === MAX_REDIRECTS) {
        throw new ApiError('Too many redirects while fetching the target URL', 400);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      const validatedNext = await validatePublicUrl(nextUrl, lookupFn);
      currentUrl = new URL(validatedNext.toString());
      currentUrl.hash = '';
      continue;
    }

    break;
  }

  if (!response || !response.ok) {
    throw new ApiError(
      `Remote server responded with status ${response?.status || 'unknown'}`,
      response?.status === 404 ? 404 : 502
    );
  }

  const rawContentType = (response.headers.get('content-type') || 'text/html').toLowerCase();
  const mimeType = rawContentType.split(';')[0].trim();
  const isAllowed = ALLOWED_CONTENT_TYPES.some((allowed) => mimeType === allowed);
  if (!isAllowed) {
    throw new ApiError(`Unsupported content type "${mimeType}". Only HTML or JSON pages can be imported.`, 400);
  }

  const buffer = await readBodyWithLimit(response, maxBytes);
  const finalBaseUrl = currentUrl.toString();
  const canonicalUrl = resolvedFragment ? `${finalBaseUrl}#${resolvedFragment}` : finalBaseUrl;

  return {
    buffer,
    html: buffer.toString('utf8'),
    contentType: mimeType,
    finalUrl: finalBaseUrl,
    canonicalUrl,
    fragment: resolvedFragment,
  };
};

module.exports = {
  isPrivateOrReservedIp,
  isBlockedHostname,
  validatePublicUrl,
  fetchPublicWebpage,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_BYTES,
};
