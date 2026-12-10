const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const {
  parseHtmlContentCalendar,
  prepareAiChunks,
  validateExtractedCalendar,
} = require('../src/services/htmlCalendarParser');
const {
  extractCalendarWithAI,
  mergeAndDeduplicateRecords,
  parseJsonFromText,
} = require('../src/services/aiCalendarExtractor');
const {
  Post,
  Client,
  ContentImportBatch,
  WorkActivity,
} = require('../src/models');
const importService = require('../src/services/importService');
const notificationService = require('../src/services/notificationService');

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  delete process.env.GEMINI_API_KEY;
  delete process.env.Gemini_API_Key;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete process.env.AI_CHUNK_SIZE;
});

describe('HTML Calendar Import Audit & Regression Suite', () => {
  it('1. extracts table-based HTML calendars accurately', async () => {
    const html = `
      <html>
        <head><title>Acme Brand · December 2026 Content Calendar</title></head>
        <body>
          <h1>December 2026 Content Calendar</h1>
          <div class="table-wrap">
            <h2>Week 1: Brand Launch</h2>
            <table>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Format</th>
                <th>Platform</th>
                <th>Content Goal</th>
                <th>Target Audience</th>
                <th>Caption</th>
                <th>Shot List</th>
                <th>CTA</th>
              </tr>
              <tr>
                <td>2026-12-01</td>
                <td>Behind the Scenes</td>
                <td>Reel</td>
                <td>Instagram, Facebook</td>
                <td>Awareness</td>
                <td>Founders</td>
                <td>Meet our team #bts #launch</td>
                <td>Open with studio shot</td>
                <td>Follow for more</td>
              </tr>
              <tr>
                <td>2026-12-03</td>
                <td>Product Carousel</td>
                <td>Carousel</td>
                <td>LinkedIn</td>
                <td>Education</td>
                <td>B2B Buyers</td>
                <td>5 ways to scale</td>
                <td>5 clean slides</td>
                <td>Book a demo</td>
              </tr>
            </table>
          </div>
        </body>
      </html>
    `;

    const res = await parseHtmlContentCalendar(html, 'acme.html');
    assert.equal(res.strategy, 'static_table');
    assert.equal(res.totalPosts, 2);
    assert.equal(res.posts[0].title, 'Behind the Scenes');
    assert.equal(res.posts[0].scheduledDate, '2026-12-01');
    assert.equal(res.posts[0].contentFormat, 'Reel');
    assert.equal(res.posts[0].postType, 'reel');
    assert.deepEqual(res.posts[0].platforms, ['instagram', 'facebook']);
    assert.equal(res.posts[0].contentPillar, 'Awareness');
    assert.equal(res.posts[0].contentPillarSubtype, 'Founders');
    assert.equal(res.posts[0].caption, 'Meet our team #bts #launch');
    assert.deepEqual(res.posts[0].hashtags, ['#bts', '#launch']);
    assert.equal(res.posts[0].weekLabel, 'Week 1: Brand Launch');
    assert.equal(res.posts[1].postType, 'carousel');
    assert.deepEqual(res.posts[1].platforms, ['linkedin']);
  });

  it('2. extracts card-based HTML (structured cards and key:value cards) preserving all fields', async () => {
    const structuredCardHtml = `
      <html>
        <head><title>Glow Studio · Jan 2026</title></head>
        <body>
          <div class="schedule-card" data-date="2026-01-05">
            <h3>Morning Routine Reel</h3>
            <span class="format">Reel</span>
            <p class="caption">Start fresh every day #glow</p>
            <div class="platform">Instagram</div>
            <div class="cta">Save this reel</div>
          </div>
          <div class="schedule-card" data-date="2026-01-08">
            <h3>Ingredient Deep Dive</h3>
            <span class="format">Carousel</span>
            <p class="description">Explain vitamin C benefits</p>
            <div class="platform">Instagram, Pinterest</div>
          </div>
        </body>
      </html>
    `;

    const res1 = await parseHtmlContentCalendar(structuredCardHtml, 'cards.html');
    assert.equal(res1.strategy, 'static_cards');
    assert.equal(res1.totalPosts, 2);
    assert.equal(res1.posts[0].title, 'Morning Routine Reel');
    assert.equal(res1.posts[0].scheduledDate, '2026-01-05');
    assert.equal(res1.posts[0].postType, 'reel');
    assert.equal(res1.posts[0].caption, 'Start fresh every day #glow');
    assert.equal(res1.posts[0].cta, 'Save this reel');
    assert.deepEqual(res1.posts[1].platforms, ['instagram', 'pinterest']);

    const kvCardHtml = `
      <html>
        <body>
          <article>
            <h4>Winter Drop Teaser</h4>
            <div>Date: 2026-01-12</div>
            <div>Format: Video</div>
            <div>Platform: YouTube</div>
            <div>Caption:</div>
            <div>Dropping this Friday!</div>
            <div>CTA: Subscribe now</div>
          </article>
        </body>
      </html>
    `;
    const res2 = await parseHtmlContentCalendar(kvCardHtml, 'kv.html');
    assert.equal(res2.strategy, 'static_cards');
    assert.equal(res2.totalPosts, 1);
    assert.equal(res2.posts[0].title, 'Winter Drop Teaser');
    assert.equal(res2.posts[0].scheduledDate, '2026-01-12');
    assert.equal(res2.posts[0].caption, 'Dropping this Friday!');
  });

  it('3. extracts inline script/JSON calendars via Acorn AST without executing scripts', async () => {
    const html = `
      <html>
        <head><title>RSB Wellness · November 2026</title></head>
        <body>
          <div id="app"></div>
          <script>
            const CTA = "Book your consultation today";
            const WK = [
              ["Week 1: Awareness", "R1,R2"]
            ];
            const DETAILS = [
              ["R1", "Reel", "Hair GFC Overview", "Struggling with hair fall?", "Explain GFC therapy", "Clinic b-roll"],
              ["R2", "Carousel", "5 Skincare Myths", "Stop believing these", "Debunk 5 myths", "5 clean slides"]
            ];
            const SCHEDULE = [
              [4, "R1"],
              [7, "R2"]
            ];
          </script>
        </body>
      </html>
    `;

    const res = await parseHtmlContentCalendar(html, 'script.html');
    assert.equal(res.strategy, 'script_ast');
    assert.equal(res.totalPosts, 2);
    assert.equal(res.posts[0].title, 'Hair GFC Overview');
    assert.equal(res.posts[0].scheduledDate, '2026-11-04');
    assert.equal(res.posts[0].postType, 'reel');
    assert.equal(res.posts[0].cta, 'Book your consultation today');
    assert.equal(res.posts[0].weekLabel, 'Week 1: Awareness');
    assert.equal(res.posts[1].scheduledDate, '2026-11-07');
    assert.equal(res.posts[1].postType, 'carousel');
  });

  it('4. extracts multi-section HTML with 40+ posts across multiple tables', async () => {
    const sections = [1, 2, 3, 4].map((wk) => {
      const rows = Array.from({ length: 11 }, (_, idx) => {
        const day = (wk - 1) * 7 + (idx % 7) + 1;
        const dd = String(Math.min(day, 30)).padStart(2, '0');
        return `
          <tr>
            <td>2026-12-${dd}</td>
            <td>Week ${wk} Post ${idx + 1}</td>
            <td>${idx % 2 === 0 ? 'Reel' : 'Carousel'}</td>
            <td>Instagram</td>
            <td>Caption for W${wk} P${idx + 1}</td>
          </tr>
        `;
      }).join('');
      return `
        <section id="week-${wk}">
          <h2>Week ${wk}: Pillar ${wk}</h2>
          <div class="table-wrap">
            <table>
              <tr><th>Date</th><th>Title</th><th>Format</th><th>Platforms</th><th>Caption</th></tr>
              ${rows}
            </table>
          </div>
        </section>
      `;
    }).join('\n');

    const html = `<html><body><h1>44-Post Master Calendar</h1>${sections}</body></html>`;
    const res = await parseHtmlContentCalendar(html, 'multi-44.html');
    assert.equal(res.strategy, 'static_table');
    assert.equal(res.totalPosts, 44);
    assert.equal(res.posts[0].weekLabel, 'Week 1: Pillar 1');
    assert.equal(res.posts[43].weekLabel, 'Week 4: Pillar 4');
  });

  it('5. processes large HTML across multiple AI chunks without losing posts', async () => {
    process.env.Gemini_API_Key = 'test-gemini-key';
    process.env.AI_CHUNK_SIZE = '400';

    const sections = Array.from({ length: 6 }, (_, i) => {
      const filler = 'Editorial brief details '.repeat(12);
      return `<section id="sec-${i + 1}"><h2>Section ${i + 1}</h2><p>${filler} Post ${i + 1} on 2026-12-0${i + 1}</p></section>`;
    }).join('\n');
    const html = `<html><body><div class="wrapper">${sections}</div></body></html>`;

    const chunks = prepareAiChunks(html, 400);
    assert.ok(chunks.length >= 2, `Expected >= 2 chunks, got ${chunks.length}`);

    let callCount = 0;
    global.fetch = async () => {
      callCount++;
      const idx = callCount;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      plan: { brandName: 'ChunkBrand', campaignName: 'Dec Rollout' },
                      posts: [
                        {
                          title: `AI Post ${idx}`,
                          scheduledDate: `2026-12-0${idx}`,
                          contentFormat: 'Reel',
                          platforms: 'Instagram',
                          caption: `Caption ${idx}`,
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    };

    const res = await parseHtmlContentCalendar(html, 'large-ai.html');
    assert.equal(res.strategy, 'ai_fallback');
    assert.equal(res.aiFallback.used, true);
    assert.equal(res.aiFallback.configured, true);
    assert.equal(res.aiFallback.chunksProcessed, chunks.length);
    assert.equal(res.totalPosts, chunks.length);
    assert.equal(res.plan.brandName, 'ChunkBrand');
  });

  it('6. deduplicates duplicate posts across chunks while preserving richest fields', () => {
    const merged = mergeAndDeduplicateRecords([
      {
        title: 'Holiday Launch',
        scheduledDate: '2026-12-15',
        contentFormat: 'Reel',
        description: 'Short',
        caption: '',
      },
      {
        title: 'Holiday   Launch',
        scheduledDate: '2026-12-15',
        contentFormat: 'Reel',
        description: 'Much longer description from overlapping chunk',
        caption: 'Full holiday caption #festive',
      },
    ]);

    assert.equal(merged.length, 1);
    assert.equal(merged[0].description, 'Much longer description from overlapping chunk');
    assert.equal(merged[0].caption, 'Full holiday caption #festive');
  });

  it('7. rejects unrelated comparison and summary tables while keeping real calendar posts', async () => {
    const html = `
      <html>
        <body>
          <h1>Q4 Strategy</h1>
          <table>
            <tr><th>Before</th><th>After</th><th>Impact</th></tr>
            <tr><td>1 post/week</td><td>5 posts/week</td><td>+40% reach</td></tr>
          </table>
          <table>
            <tr><th>Platform</th><th>Frequency</th></tr>
            <tr><td>Instagram</td><td>3x/week</td></tr>
          </table>
          <table>
            <tr><th>Format</th><th>Count</th><th>Percentage</th></tr>
            <tr><td>Reel</td><td>12</td><td>60%</td></tr>
          </table>
          <table>
            <tr><th>Date</th><th>Title</th><th>Format</th><th>Caption</th></tr>
            <tr><td>2026-12-20</td><td>Real Calendar Post</td><td>Static</td><td>Actual caption</td></tr>
          </table>
        </body>
      </html>
    `;

    const res = await parseHtmlContentCalendar(html, 'with-summary.html');
    assert.equal(res.strategy, 'static_table');
    assert.equal(res.totalPosts, 1);
    assert.equal(res.posts[0].title, 'Real Calendar Post');

    const onlySummaryHtml = `
      <html><body>
        <table>
          <tr><th>Metric</th><th>Target</th><th>Current</th></tr>
          <tr><td>Reach</td><td>100k</td><td>50k</td></tr>
        </table>
      </body></html>
    `;
    const summaryOnly = await parseHtmlContentCalendar(onlySummaryHtml, 'summary-only.html');
    assert.equal(summaryOnly.totalPosts, 0);
  });

  it('8. handles missing dates and optional fields without fabricating data', async () => {
    const html = `
      <html>
        <body>
          <table>
            <tr><th>Date</th><th>Title</th><th>Format</th></tr>
            <tr><td></td><td>Undated Idea Post</td><td>Carousel</td></tr>
            <tr><td>2026-12-22</td><td>Dated Post</td><td>Reel</td></tr>
          </table>
        </body>
      </html>
    `;

    const res = await parseHtmlContentCalendar(html, 'missing-dates.html');
    assert.equal(res.totalPosts, 2);
    assert.equal(res.posts[0].scheduledDate, null);
    assert.deepEqual(res.posts[0].missingFields, ['scheduledDate']);
    assert.equal(res.posts[0].needsReview, true);
    assert.equal(res.posts[0].caption, '');
    assert.equal(res.posts[1].scheduledDate, '2026-12-22');
    assert.equal(res.posts[1].needsReview, false);
    assert.equal(res.postsNeedingReview, 1);
  });

  it('9. handles AI API errors, 429 rate limits, 404 unavailable models, and partial JSON recovery', async () => {
    process.env.GEMINI_API_KEY = 'test-key';

    // 429 rate limit
    global.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
    const rateRes = await extractCalendarWithAI(['chunk one']);
    assert.equal(rateRes.used, true);
    assert.equal(rateRes.records.length, 0);
    assert.match(rateRes.error, /rate limit/i);

    // 404 on first model, succeeds on fallback model
    let attempt = 0;
    global.fetch = async () => {
      attempt++;
      if (attempt === 1) {
        return {
          ok: false,
          status: 404,
          json: async () => ({ error: { message: 'Model not found' } }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      plan: { brandName: 'FallbackOk' },
                      posts: [{ title: 'Recovered Post', scheduledDate: '2026-12-24' }],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      };
    };
    const fallbackRes = await extractCalendarWithAI(['chunk one']);
    assert.equal(attempt, 2);
    assert.equal(fallbackRes.records.length, 1);
    assert.equal(fallbackRes.records[0].title, 'Recovered Post');

    // Partial JSON recovery
    const partial = parseJsonFromText(
      '{"plan":{"brandName":"X"},"posts":[{"title":"Complete Entry","scheduledDate":"2026-12-01"},{"title":"Truncated'
    );
    assert.equal(partial.partial, true);
    assert.equal(partial.posts.length, 1);
    assert.equal(partial.posts[0].title, 'Complete Entry');
  });

  it('10. maps extracted records to Post.js schema and New Content Plan fields via confirmImportPlan', async () => {
    const createdPosts = [];
    const origClientFindOne = Client.findOne;
    const origBatchFindOne = ContentImportBatch.findOne;
    const origBatchCreate = ContentImportBatch.create;
    const origPostCreate = Post.create;
    const origActivityInsert = WorkActivity.insertMany;
    const origNotify = notificationService.createNotification;

    try {
      Client.findOne = () => ({
        populate: async () => ({
          _id: 'client-1',
          name: 'Acme',
          companyName: 'Acme Co',
          assignedMembers: [],
        }),
      });
      ContentImportBatch.findOne = () => ({ lean: async () => null });
      ContentImportBatch.create = async (doc) => ({ _id: 'batch-1', ...doc });
      Post.create = async (doc) => {
        const saved = { _id: `post-${createdPosts.length + 1}`, ...doc };
        createdPosts.push(saved);
        return saved;
      };
      WorkActivity.insertMany = async () => [];
      notificationService.createNotification = async () => ({});

      const result = await importService.confirmImportPlan(
        {
          clientId: 'client-1',
          fileName: 'dec.html',
          fileHash: 'hash-123',
          plan: { brandName: 'Acme Co', campaignName: 'Dec Campaign' },
          posts: [
            {
              title: 'Launch Reel',
              scheduledDate: '2026-12-10',
              scheduledEndDate: '2026-12-12',
              contentFormat: 'Reel',
              postType: 'reel',
              platforms: ['instagram', 'facebook'],
              contentPillar: 'Awareness',
              contentPillarSubtype: 'Founders',
              description: 'Launch brief',
              caption: 'We are live! #launch',
              hashtags: ['#launch'],
              shotList: 'Shot 1, Shot 2',
              onScreenText: 'BIG NEWS',
              cta: 'Click link in bio',
              weekLabel: 'Week 2',
              stage: 'Scripting',
              notes: 'Pin to profile',
            },
          ],
          saveMappingProfile: false,
        },
        { _id: 'user-1', agencyId: 'agency-1', role: 'agency_admin' }
      );

      assert.equal(result.createdCount, 1);
      const saved = createdPosts[0];
      assert.equal(saved.title, 'Launch Reel');
      assert.equal(saved.contentFormat, 'Reel');
      assert.equal(saved.postType, 'reel');
      assert.deepEqual(saved.platforms, ['instagram', 'facebook']);
      assert.equal(saved.scheduledDate.toISOString().slice(0, 10), '2026-12-10');
      assert.equal(saved.scheduledEndDate.toISOString().slice(0, 10), '2026-12-12');
      assert.equal(saved.contentCopy, 'We are live! #launch');
      assert.equal(saved.captions.instagram, 'We are live! #launch');
      assert.equal(saved.captions.facebook, 'We are live! #launch');
      assert.equal(saved.contentPillar, 'Awareness');
      assert.equal(saved.contentPillarSubtype, 'Founders');
      assert.equal(saved.shotList, 'Shot 1, Shot 2');
      assert.equal(saved.onScreenText, 'BIG NEWS');
      assert.equal(saved.cta, 'Click link in bio');
      assert.equal(saved.weekLabel, 'Week 2');
      assert.equal(saved.stage, 'Scripting');
      assert.equal(saved.notes, 'Pin to profile');
      assert.equal(saved.status, 'planned');
      assert.equal(saved.workStatus, 'pending');
    } finally {
      Client.findOne = origClientFindOne;
      ContentImportBatch.findOne = origBatchFindOne;
      ContentImportBatch.create = origBatchCreate;
      Post.create = origPostCreate;
      WorkActivity.insertMany = origActivityInsert;
      notificationService.createNotification = origNotify;
    }
  });

  it('11. extracts JS object with numeric day keys and multiple posts on the same date', async () => {
    const html = `
      <html>
        <head><title>December 2026 Content Calendar</title></head>
        <body>
          <script>
            const postsByDay = {
              5: [{ format: "reel", theme: "Morning Routine", hook: "Start strong", status: "Idea" }],
              14: [
                { format: "reel", theme: "Day 14 Post A", hook: "First hook", lang: "English" },
                { format: "carousel", theme: "Day 14 Post B", hook: "Second hook", lang: "Hindi" }
              ]
            };
          </script>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'day-keys.html');
    assert.equal(res.strategy, 'script_ast');
    assert.equal(res.totalPosts, 3);
    const day14 = res.posts.filter((p) => p.scheduledDate === '2026-12-14');
    assert.equal(day14.length, 2);
    assert.equal(day14[0].title, 'Day 14 Post A');
    assert.equal(day14[1].title, 'Day 14 Post B');
    assert.equal(day14[1].language, 'Hindi');
    assert.equal(day14[0].sourceLocation, 'js:postsByDay.14[0]');
  });

  it('12. extracts nested month -> week -> day -> posts JS objects', async () => {
    const html = `
      <html>
        <body>
          <script>
            const calendarData = {
              "October 2026": {
                "Week 1": {
                  2: [{ topic: "Festive Launch", postType: "Carousel", copy: "Celebrate with us" }]
                },
                "Week 2": {
                  10: [{ topic: "Behind the Scenes", postType: "Reel", copy: "Inside our studio" }]
                }
              }
            };
          </script>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'nested.html');
    assert.equal(res.strategy, 'script_ast');
    assert.equal(res.totalPosts, 2);
    assert.equal(res.posts[0].scheduledDate, '2026-10-02');
    assert.equal(res.posts[0].weekLabel, 'Week 1');
    assert.equal(res.posts[1].scheduledDate, '2026-10-10');
    assert.equal(res.posts[1].weekLabel, 'Week 2');
  });

  it('13. extracts embedded JSON and JSON-LD script blocks', async () => {
    const html = `
      <html>
        <head><title>January 2027 Plan</title></head>
        <body>
          <script type="application/json">
            {
              "posts": [
                { "title": "New Year Kickoff", "scheduledDate": "2027-01-01", "format": "Reel", "platform": "Instagram" },
                { "title": "Client Spotlight", "scheduledDate": "2027-01-05", "format": "Static", "platform": "LinkedIn" }
              ]
            }
          </script>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'embedded.json.html');
    assert.equal(res.strategy, 'embedded_json');
    assert.equal(res.totalPosts, 2);
    assert.equal(res.posts[0].extractionMethod, 'embedded_json');
    assert.equal(res.posts[0].scheduledDate, '2027-01-01');
    assert.deepEqual(res.posts[1].platforms, ['linkedin']);
  });

  it('14. extracts HTML calendar grid and data-* attributes', async () => {
    const html = `
      <html>
        <head><title>March 2027 Grid</title></head>
        <body>
          <div class="calendar-grid">
            <div class="day-cell" data-day="3">
              <div class="post-item" data-title="Grid Reel" data-caption="Quick tip #growth" data-format="Reel"></div>
            </div>
            <div class="day-cell" data-date="2027-03-08" data-title="Women's Day" data-caption="Inspire" data-format="Carousel"></div>
          </div>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'grid.html');
    assert.equal(res.strategy, 'static_cards');
    assert.equal(res.totalPosts, 2);
    assert.equal(res.posts[0].scheduledDate, '2027-03-03');
    assert.equal(res.posts[1].scheduledDate, '2027-03-08');
  });

  it('15. handles different date formats and flags invalid dates without rolling over', async () => {
    const html = `
      <html>
        <body>
          <table>
            <thead><tr><th>Date</th><th>Title</th><th>Format</th></tr></thead>
            <tbody>
              <tr><td>2026-11-05</td><td>ISO Post</td><td>Reel</td></tr>
              <tr><td>14/11/2026</td><td>Slash Post</td><td>Static</td></tr>
              <tr><td>November 20, 2026</td><td>MDY Post</td><td>Carousel</td></tr>
              <tr><td>2026-02-30</td><td>Invalid Feb 30</td><td>Reel</td></tr>
              <tr><td>not-a-date</td><td>Bad Date String</td><td>Reel</td></tr>
            </tbody>
          </table>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'dates.html');
    assert.equal(res.totalPosts, 5);
    assert.equal(res.posts[0].scheduledDate, '2026-11-05');
    assert.equal(res.posts[1].scheduledDate, '2026-11-14');
    assert.equal(res.posts[2].scheduledDate, '2026-11-20');
    assert.equal(res.posts[3].scheduledDate, null);
    assert.equal(res.posts[3].needsReview, true);
    assert.equal(res.posts[4].scheduledDate, null);
    assert.equal(res.posts[4].needsReview, true);
  });

  it('16. maps semantic property variations and preserves originalSourceFields', async () => {
    const html = `
      <html>
        <body>
          <script>
            const items = [
              {
                subject: "Semantic Post",
                publishDate: "2026-11-18",
                content: "Authentic copy #clinic",
                channel: "Instagram, LinkedIn",
                postType: "Carousel",
                lang: "English",
                customCustomMetric: "KPI-42"
              }
            ];
          </script>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'semantic.html');
    assert.equal(res.totalPosts, 1);
    const p = res.posts[0];
    assert.equal(p.title, 'Semantic Post');
    assert.equal(p.scheduledDate, '2026-11-18');
    assert.equal(p.caption, 'Authentic copy #clinic');
    assert.deepEqual(p.platforms, ['instagram', 'linkedin']);
    assert.equal(p.language, 'English');
    assert.equal(p.originalSourceFields.customCustomMetric, 'KPI-42');
    assert.equal(p.unmappedFields.customCustomMetric, 'KPI-42');
  });

  it('17. does NOT assume current month/year when document omits them; flags for review', async () => {
    const html = `
      <html>
        <head><title>Undated Content Plan</title></head>
        <body>
          <script>
            const postsByDay = {
              6: [{ format: "reel", theme: "Undated Day 6 Post", hook: "Test hook" }]
            };
          </script>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'no-month-year.html');
    assert.equal(res.monthYearDetected, false);
    assert.equal(res.detectedYear, null);
    assert.equal(res.detectedMonth, null);
    assert.equal(res.totalPosts, 1);
    assert.equal(res.posts[0].scheduledDate, null);
    assert.equal(res.posts[0].rawDate, '6');
    assert.equal(res.posts[0].needsReview, true);
  });

  it('18. detects duplicate records and separates empty records into skippedRecords', async () => {
    const html = `
      <html>
        <head><title>November 2026</title></head>
        <body>
          <script>
            const list = [
              { date: "2026-11-01", title: "Dup Post", format: "Reel", caption: "Same" },
              { date: "2026-11-01", title: "Dup Post", format: "Reel", caption: "Same" },
              { date: "", title: "", caption: "" }
            ];
          </script>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'dup-empty.html');
    assert.equal(res.totalPosts, 2);
    assert.equal(res.duplicateCount, 1);
    assert.equal(res.posts[1].isDuplicate, true);
    assert.equal(res.skippedRecords.length, 1);
  });

  it('19. handles malformed JS, multiple script tags, and unsupported expressions safely', async () => {
    const html = `
      <html>
        <head><title>November 2026</title></head>
        <body>
          <script>
            const broken = [1, 2, ;
          </script>
          <script>
            const dynamicEl = document.getElementById('root');
            const validPosts = [
              { date: "2026-11-09", title: "Safe Extracted Post", format: "Static" }
            ];
          </script>
        </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(html, 'malformed-multi.html');
    assert.equal(res.strategy, 'script_ast');
    assert.equal(res.totalPosts, 1);
    assert.equal(res.posts[0].title, 'Safe Extracted Post');
    assert.ok(res.warnings.some((w) => /malformed/i.test(w)));
    assert.ok(res.warnings.some((w) => /Unsupported JavaScript expression/i.test(w)));
  });

  it('20. handles empty HTML files gracefully without throwing', async () => {
    const res = await parseHtmlContentCalendar('', 'empty.html');
    assert.equal(res.totalPosts, 0);
    assert.ok(res.warnings.length > 0);
  });

  it('21. handles large HTML files with 100+ posts cleanly', async () => {
    const rows = Array.from({ length: 120 }, (_, i) => {
      const day = (i % 28) + 1;
      return `{ date: "2026-11-${String(day).padStart(2, '0')}", title: "Bulk Post ${i + 1}", format: "Reel", caption: "Body ${i + 1}" }`;
    }).join(',\n');
    const html = `<html><head><title>November 2026</title></head><body><script>const posts = [\n${rows}\n];</script></body></html>`;
    const res = await parseHtmlContentCalendar(html, 'large-120.html');
    assert.equal(res.strategy, 'script_ast');
    assert.equal(res.totalPosts, 120);
  });

  it('22. regression: extracts all 15 posts (including 2 on Nov 14) from November 2026 Dr. Alankar Tiwari calendar', async () => {
    const nov2026Html = `
      <!DOCTYPE html>
      <html>
      <head><title>November 2026 Content Calendar — Dr. Alankar Tiwari</title></head>
      <body>
        <h1>November 2026 Content Calendar</h1>
        <script>
          const postsByDay = {
            6: [{ format: "reel", formatLabel: "🎬 Reel", tag: "🩺 Movember", lang: "Hinglish", theme: "Belly Fat & Testosterone", hook: "“Pet ki charbi aur girta Testosterone: Kyun mard 40 ke baad thakne lagte hain.”", status: "💡 Idea" }],
            7: [{ format: "carousel", formatLabel: "🗂️ Carousel", tag: "📚 Myth Buster", lang: "English", theme: "3 Tests Every Indian Man Must Do", hook: "“Blood sugar normal hai, phir bhi heart attack kyun? Ye 3 hidden tests sab kuch bata dete hain.”", status: "💡 Idea" }],
            9: [{ format: "static", formatLabel: "🖼️ Static", tag: "🩺 Movember", lang: "Hindi", theme: "Men's Mental Stress & Blood Pressure", hook: "“Khamosh stress mardon ka BP sabse zyada badhata hai — 3 warning signs mat chhupaiye.”", status: "🚀 Posted", posted: true }],
            11: [{ format: "reel", formatLabel: "🎬 Reel", tag: "📚 Myth Buster", lang: "Hinglish", theme: "Normal Fasting Sugar Trap", hook: "“Fasting sugar 95 hai toh aap safe hain? Doctor ka sach suniye.”", status: "💡 Idea" }],
            12: [{ format: "static", formatLabel: "🖼️ Static", tag: "🩺 Movember", lang: "English", theme: "Why Men Ignore Chest Tightness", hook: "“Gas samajhkar jo chhod diya, woh dil ka pehla ishara tha.”", status: "💡 Idea" }],
            14: [
              { format: "reel", formatLabel: "🎬 Reel", tag: "💙 Diabetes Day", lang: "Hindi", theme: "World Diabetes Day Anthem Reel", hook: "“विश्व मधुमेह दिवस: एक संकल्प — बिना डर के डायबिटीज़ को जीतना।”", status: "💡 Idea" },
              { format: "carousel", formatLabel: "🗂️ Carousel", tag: "👶 Children's Day", lang: "Hindi", theme: "Paediatric Type-1 Diabetes", hook: "“बच्चा अचानक बिस्तर गीला करने लगा है और वजन घट रहा है? इसे नजरअंदाज मत कीजिए।”", status: "🚀 Posted", posted: true }
            ],
            15: [{ format: "reel", formatLabel: "🎬 Reel", tag: "🥗 Diet & Habit", lang: "Hinglish", theme: "Walking 10 Minutes After Meals", hook: "“Khane ke baad sirf 10 minute ki walk — sugar spike ko 30% kam kar sakti hai.”", status: "💡 Idea" }],
            17: [{ format: "carousel", formatLabel: "🗂️ Carousel", tag: "💙 Diabetes Day", lang: "English", theme: "HbA1c Explained in 5 Slides", hook: "“Aapki 3 mahine ki sugar memory — HbA1c ko aasan bhasha mein samjhiye.”", status: "💡 Idea" }],
            19: [{ format: "reel", formatLabel: "🎬 Reel", tag: "👨‍👩‍👧 Family Health", lang: "Hindi", theme: "International Men's Day Tribute", hook: "“अंतरराष्ट्रीय पुरुष दिवस: जो हर किसी का ध्यान रखता है, आज उसकी सेहत की बारी है।”", status: "💡 Idea" }],
            21: [{ format: "static", formatLabel: "🖼️ Static", tag: "🥗 Diet & Habit", lang: "Hinglish", theme: "Winter Morning BP Surge", hook: "“Sardi ki subah BP kyun badhta hai? Bed se uthne ke pehle 2 minute ka rule.”", status: "💡 Idea" }],
            24: [{ format: "reel", formatLabel: "🎬 Reel", tag: "📚 Myth Buster", lang: "English", theme: "Fruit Juice vs Whole Fruit", hook: "“Fresh orange juice healthy lagta hai — par aapke pancreas ke liye woh 4 chammach cheeni hai.”", status: "💡 Idea" }],
            26: [{ format: "carousel", formatLabel: "🗂️ Carousel", tag: "🥗 Diet & Habit", lang: "Hinglish", theme: "Indian Thali Portion Reset", hook: "“Roti chhodni nahi hai — sirf thali ka anupaat badalna hai.”", status: "💡 Idea" }],
            28: [{ format: "reel", formatLabel: "🎬 Reel", tag: "🩺 Movember", lang: "Hindi", theme: "Prostate & Urinary Health After 50", hook: "“रात में बार-बार उठना सिर्फ उम्र की बात नहीं — समय पर जांच जरूरी है।”", status: "💡 Idea" }],
            30: [{ format: "static", formatLabel: "🖼️ Static", tag: "👨‍👩‍👧 Family Health", lang: "English", theme: "December Readiness Health Checklist", hook: "“Naye mahine se pehle apni 4 basic health numbers note kar lijiye.”", status: "💡 Idea" }]
          };
        </script>
      </body>
      </html>
    `;
    const res = await parseHtmlContentCalendar(nov2026Html, 'november-2026-content-calendar-v2.html');
    assert.equal(res.strategy, 'script_ast');
    assert.equal(res.detectedYear, 2026);
    assert.equal(res.detectedMonth, 'November');
    assert.equal(res.totalPosts, 15);
    const nov14 = res.posts.filter((p) => p.scheduledDate === '2026-11-14');
    assert.equal(nov14.length, 2);
    assert.equal(nov14[0].title, 'World Diabetes Day Anthem Reel');
    assert.equal(nov14[1].title, 'Paediatric Type-1 Diabetes');
    assert.equal(nov14[0].language, 'Hindi');
    assert.equal(nov14[0].contentPillar, '💙 Diabetes Day');
    assert.equal(res.posts[0].scheduledDate, '2026-11-06');
    assert.equal(res.posts[0].language, 'Hinglish');
    assert.equal(res.posts[0].postType, 'reel');
  });
});
