const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  isPrivateOrReservedIp,
  validatePublicUrl,
  fetchPublicWebpage,
} = require('../src/utils/safeUrlFetcher');
const importService = require('../src/services/importService');
const {
  Client,
  User,
  ContentImportBatch,
  ImportMappingProfile,
} = require('../src/models');

const makeMockResponse = (body, { status = 200, headers = {} } = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: {
    get: (name) => headers[String(name).toLowerCase()] ?? null,
  },
  text: async () => body,
  body: null,
});

const publicDnsLookup = async () => [{ address: '93.184.216.34', family: 4 }];

const stubImportModels = ({ existingBatch = null } = {}) => {
  const origClientFindOne = Client.findOne;
  const origProfileFindOne = ImportMappingProfile.findOne;
  const origBatchFindOne = ContentImportBatch.findOne;
  const origUserFind = User.find;

  Client.findOne = () => ({
    populate: () => ({
      lean: async () => ({
        _id: 'client-1',
        name: 'Test Client',
        companyName: 'Test Clinic',
        assignedMembers: [{ _id: 'emp-1', name: 'Aarav', status: 'active' }],
      }),
    }),
  });
  ImportMappingProfile.findOne = () => ({ lean: async () => null });
  ContentImportBatch.findOne = () => ({
    select: () => ({ lean: async () => existingBatch }),
  });
  User.find = () => ({
    select: () => ({
      sort: () => ({
        lean: async () => [{ _id: 'emp-1', name: 'Aarav', email: 'a@b.com', role: 'employee' }],
      }),
    }),
  });

  return () => {
    Client.findOne = origClientFindOne;
    ImportMappingProfile.findOne = origProfileFindOne;
    ContentImportBatch.findOne = origBatchFindOne;
    User.find = origUserFind;
  };
};

describe('Fetch Content Calendar by URL & SSRF Security Suite', () => {
  it('1. blocks localhost, private IPv4/IPv6 ranges, link-local, and non-HTTP protocols', async () => {
    assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
    assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
    assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
    assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);

    const blockedUrls = [
      'http://localhost:5000/calendar',
      'http://127.0.0.1/admin',
      'http://10.0.0.1/internal',
      'http://172.16.5.4/secret',
      'http://192.168.0.1/router',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]:3000/',
      'file:///etc/passwd',
      'ftp://example.com/calendar.html',
      'javascript:alert(1)',
      'https://user:pass@example.com/calendar',
    ];

    for (const badUrl of blockedUrls) {
      await assert.rejects(() => validatePublicUrl(badUrl, publicDnsLookup), { statusCode: 400 });
    }
  });

  it('2. blocks domains whose DNS resolves to a private IP and blocks redirects to private IPs', async () => {
    const privateDnsLookup = async () => [{ address: '127.0.0.1', family: 4 }];
    await assert.rejects(
      () => validatePublicUrl('https://evil-rebind.example.com/calendar', privateDnsLookup),
      /private or restricted IP/i
    );

    const redirectFetch = async () =>
      makeMockResponse('', {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data' },
      });

    await assert.rejects(
      () =>
        fetchPublicWebpage('https://example.com/redirect', {
          fetchImpl: redirectFetch,
          lookupFn: publicDnsLookup,
        }),
      /blocked/i
    );
  });

  it('3. rejects invalid, inaccessible, oversized, or non-HTML/JSON responses', async () => {
    await assert.rejects(
      () => validatePublicUrl('not-a-valid-url', publicDnsLookup),
      /Invalid URL/i
    );

    await assert.rejects(
      () =>
        fetchPublicWebpage('https://example.com/missing', {
          fetchImpl: async () => makeMockResponse('Not Found', { status: 404, headers: { 'content-type': 'text/html' } }),
          lookupFn: publicDnsLookup,
        }),
      /404/
    );

    await assert.rejects(
      () =>
        fetchPublicWebpage('https://example.com/file.pdf', {
          fetchImpl: async () => makeMockResponse('%PDF', { status: 200, headers: { 'content-type': 'application/pdf' } }),
          lookupFn: publicDnsLookup,
        }),
      /Unsupported content type/i
    );

    await assert.rejects(
      () =>
        fetchPublicWebpage('https://example.com/huge.html', {
          maxBytes: 100,
          fetchImpl: async () =>
            makeMockResponse('x'.repeat(200), {
              status: 200,
              headers: { 'content-type': 'text/html', 'content-length': '200' },
            }),
          lookupFn: publicDnsLookup,
        }),
      /exceeds maximum allowed size/i
    );
  });

  it('4. fetches and extracts a static HTML table calendar from a public URL', async () => {
    const restore = stubImportModels();
    try {
      const html = `
        <html>
          <head><title>Acme Studio · November 2026</title></head>
          <body>
            <table>
              <thead><tr><th>Date</th><th>Title</th><th>Format</th><th>Platform</th><th>Caption</th></tr></thead>
              <tbody>
                <tr><td>2026-11-02</td><td>Launch Teaser</td><td>Reel</td><td>Instagram</td><td>Coming soon!</td></tr>
                <tr><td>2026-11-05</td><td>Founder Note</td><td>Carousel</td><td>LinkedIn</td><td>Our story</td></tr>
              </tbody>
            </table>
          </body>
        </html>
      `;
      const preview = await importService.parseUrlPreview({
        url: 'https://example.com/calendar.html',
        clientId: 'client-1',
        agencyId: 'agency-1',
        lookupFn: publicDnsLookup,
        fetchImpl: async () => makeMockResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }),
      });

      assert.equal(preview.sourceUrl, 'https://example.com/calendar.html');
      assert.equal(preview.strategy, 'static_table');
      assert.equal(preview.totalPosts, 2);
      assert.equal(preview.posts[0].title, 'Launch Teaser');
      assert.equal(preview.posts[0].scheduledDate, '2026-11-02');
      assert.equal(preview.posts[1].postType, 'carousel');
    } finally {
      restore();
    }
  });

  it('5. extracts JavaScript-generated content and embedded JSON from a public URL', async () => {
    const restore = stubImportModels();
    try {
      const jsHtml = `
        <html>
          <head><title>December 2026 Plan</title></head>
          <body>
            <script>
              const postsByDay = {
                3: [{ format: "reel", theme: "JS URL Reel", hook: "Hook 1" }],
                8: [{ format: "static", theme: "JS URL Static", hook: "Hook 2" }]
              };
            </script>
          </body>
        </html>
      `;
      const jsPreview = await importService.parseUrlPreview({
        url: 'https://example.com/js-calendar',
        clientId: 'client-1',
        agencyId: 'agency-1',
        lookupFn: publicDnsLookup,
        fetchImpl: async () => makeMockResponse(jsHtml, { headers: { 'content-type': 'text/html' } }),
      });

      assert.equal(jsPreview.strategy, 'script_ast');
      assert.equal(jsPreview.totalPosts, 2);
      assert.equal(jsPreview.posts[0].scheduledDate, '2026-12-03');

      const jsonBody = JSON.stringify({
        posts: [
          { title: 'JSON Endpoint Post', scheduledDate: '2026-12-10', format: 'Carousel', platform: 'Instagram' },
        ],
      });
      const jsonPreview = await importService.parseUrlPreview({
        url: 'https://example.com/calendar.json',
        clientId: 'client-1',
        agencyId: 'agency-1',
        lookupFn: publicDnsLookup,
        fetchImpl: async () => makeMockResponse(jsonBody, { headers: { 'content-type': 'application/json' } }),
      });

      assert.equal(jsonPreview.strategy, 'embedded_json');
      assert.equal(jsonPreview.totalPosts, 1);
      assert.equal(jsonPreview.posts[0].title, 'JSON Endpoint Post');
    } finally {
      restore();
    }
  });

  it('6. uses URL fragment (#november) to extract only November 2026 posts instead of October posts', async () => {
    const restore = stubImportModels();
    try {
      const octRows = Array.from({ length: 20 }, (_, i) =>
        `<tr><td>2026-10-${String(i + 1).padStart(2, '0')}</td><td>Oct Post ${i + 1}</td><td>Reel</td></tr>`
      ).join('');
      const novRows = Array.from({ length: 20 }, (_, i) =>
        `<tr><td>2026-11-${String(i + 1).padStart(2, '0')}</td><td>Nov Post ${i + 1}</td><td>Carousel</td></tr>`
      ).join('');

      const multiMonthHtml = `
        <html>
          <head><title>Clinic Playbook 2026</title></head>
          <body>
            <section id="summary"><h2>Executive Summary</h2><p>Overview only</p></section>
            <section id="october">
              <h2>October 2026 Content Calendar</h2>
              <table><thead><tr><th>Date</th><th>Title</th><th>Format</th></tr></thead><tbody>${octRows}</tbody></table>
            </section>
            <section id="november">
              <h2>November 2026 Content Calendar</h2>
              <table><thead><tr><th>Date</th><th>Title</th><th>Format</th></tr></thead><tbody>${novRows}</tbody></table>
            </section>
          </body>
        </html>
      `;

      const novPreview = await importService.parseUrlPreview({
        url: 'https://playbook.example.com/#november',
        fragment: 'november',
        clientId: 'client-1',
        agencyId: 'agency-1',
        lookupFn: publicDnsLookup,
        fetchImpl: async () => makeMockResponse(multiMonthHtml, { headers: { 'content-type': 'text/html' } }),
      });

      assert.equal(novPreview.sourceUrl, 'https://playbook.example.com/#november');
      assert.equal(novPreview.sourceFragment, 'november');
      assert.equal(novPreview.detectedMonth, 'November');
      assert.equal(novPreview.detectedYear, 2026);
      assert.equal(novPreview.totalPosts, 20);
      assert.ok(novPreview.posts.every((p) => p.scheduledDate && p.scheduledDate.startsWith('2026-11-')));

      // Also verify fragment-scoped hashes differ so #october and #november don't collide as duplicates
      const octPreview = await importService.parseUrlPreview({
        url: 'https://playbook.example.com/#october',
        fragment: 'october',
        clientId: 'client-1',
        agencyId: 'agency-1',
        lookupFn: publicDnsLookup,
        fetchImpl: async () => makeMockResponse(multiMonthHtml, { headers: { 'content-type': 'text/html' } }),
      });
      assert.equal(octPreview.totalPosts, 20);
      assert.notEqual(novPreview.fileHash, octPreview.fileHash);
    } finally {
      restore();
    }
  });

  it('7. flags duplicate URL imports and handles empty/SPA pages safely', async () => {
    const restoreDup = stubImportModels({
      existingBatch: {
        fileName: 'https://example.com/cal#november',
        createdAt: new Date('2026-11-01T00:00:00Z'),
        totalPosts: 1,
      },
    });
    try {
      const html = `<html><body><table><thead><tr><th>Date</th><th>Title</th></tr></thead><tbody><tr><td>2026-11-01</td><td>Post 1</td></tr></tbody></table></body></html>`;
      const preview = await importService.parseUrlPreview({
        url: 'https://example.com/cal#november',
        clientId: 'client-1',
        agencyId: 'agency-1',
        lookupFn: publicDnsLookup,
        fetchImpl: async () => makeMockResponse(html, { headers: { 'content-type': 'text/html' } }),
      });
      assert.equal(preview.duplicateCheck.isDuplicate, true);
    } finally {
      restoreDup();
    }

    const restoreSpa = stubImportModels();
    try {
      const spaHtml = `<html><body><div id="root"></div><script src="/assets/app.js"></script></body></html>`;
      const spaPreview = await importService.parseUrlPreview({
        url: 'https://example.com/spa-app',
        clientId: 'client-1',
        agencyId: 'agency-1',
        lookupFn: publicDnsLookup,
        fetchImpl: async () => makeMockResponse(spaHtml, { headers: { 'content-type': 'text/html' } }),
      });
      assert.equal(spaPreview.totalPosts, 0);
      assert.ok(spaPreview.warnings.some((w) => /dynamically in the browser/i.test(w)));
    } finally {
      restoreSpa();
    }
  });
});
