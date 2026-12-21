const crypto = require('crypto');
const cheerio = require('cheerio');
const acorn = require('acorn');
const { extractCalendarWithAI, DEFAULT_CHUNK_SIZE } = require('./aiCalendarExtractor');

const VALID_PLATFORMS = ['instagram', 'facebook', 'linkedin', 'twitter', 'pinterest', 'youtube', 'other'];

const META_SYMBOL = Symbol('extractMeta');

const CANONICAL_FIELDS = [
  'title',
  'scheduledDate',
  'scheduledEndDate',
  'contentFormat',
  'contentPillar',
  'contentPillarSubtype',
  'description',
  'shotList',
  'onScreenText',
  'cta',
  'platforms',
  'platform',
  'weekLabel',
  'stage',
  'status',
  'language',
  'mediaReferences',
  'notes',
  'hashtags',
  'caption',
  'ignore',
];

const MONTH_MAP = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const cleanText = (str = '') =>
  String(str || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const sanitizeHtmlForDom = (rawHtml = '') => {
  let html = String(rawHtml || '');
  html = html.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of ['script', 'style', 'noscript', 'iframe', 'svg', 'object', 'embed']) {
    html = html.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'), ' ');
    html = html.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), ' ');
  }
  html = html.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  return html;
};

const normalizePostType = (raw = '') => {
  const val = String(raw).toLowerCase().trim();
  if (!val) return 'text';
  if (/reel|short/.test(val)) return 'reel';
  if (/carousel|swipe|multi|slider/.test(val)) return 'carousel';
  if (/story|stories/.test(val)) return 'story';
  if (/video|vlog|igtv|clip|motion/.test(val)) return 'video';
  if (/image|static|photo|graphic|poster|infographic|meme|banner|post/.test(val)) return 'image';
  return 'text';
};

const normalizePlatforms = (raw = '') => {
  const lower = String(raw).toLowerCase();
  const found = [];
  if (/instagram|\big\b/.test(lower)) found.push('instagram');
  if (/facebook|\bfb\b/.test(lower)) found.push('facebook');
  if (/linkedin|\bli\b/.test(lower)) found.push('linkedin');
  if (/twitter|\bx\.com\b|\btweet\b/.test(lower)) found.push('twitter');
  if (/pinterest/.test(lower)) found.push('pinterest');
  if (/youtube|\byt\b/.test(lower)) found.push('youtube');
  if (/\bother\b/.test(lower)) found.push('other');
  return Array.from(new Set(found.filter((p) => VALID_PLATFORMS.includes(p))));
};

const extractHashtags = (raw = '') => {
  const matches = String(raw).match(/#[a-zA-Z0-9_]+/g) || [];
  return Array.from(new Set(matches));
};

const makeValidatedUtcDate = (year, monthIndex, day) => {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(monthIndex) ||
    !Number.isInteger(day) ||
    monthIndex < 0 ||
    monthIndex > 11 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const d = new Date(Date.UTC(year, monthIndex, day));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== monthIndex ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d.toISOString().slice(0, 10);
};

const parseFlexibleDate = (
  raw = '',
  defaultYear = null,
  defaultMonth = null
) => {
  const str = String(raw || '').trim();
  if (!str) return null;

  const dayOnlyMatch = str.match(/^(?:day\s*)?(\d{1,2})$/i);
  if (dayOnlyMatch) {
    if (defaultYear === null || defaultYear === undefined || defaultMonth === null || defaultMonth === undefined) {
      return null;
    }
    const day = Number(dayOnlyMatch[1]);
    return makeValidatedUtcDate(defaultYear, defaultMonth, day);
  }

  const isoMatch = str.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    return makeValidatedUtcDate(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  const slashMatch = str.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    let month;
    let day;
    if (a > 12) {
      day = a;
      month = b - 1;
    } else if (b > 12) {
      month = a - 1;
      day = b;
    } else {
      day = a;
      month = b - 1;
    }
    return makeValidatedUtcDate(y, month, day);
  }

  const mdyMatch = str.match(/\b([a-zA-Z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/);
  if (mdyMatch && MONTH_MAP[mdyMatch[1].toLowerCase()] !== undefined) {
    const month = MONTH_MAP[mdyMatch[1].toLowerCase()];
    const day = Number(mdyMatch[2]);
    const year = mdyMatch[3] ? Number(mdyMatch[3]) : defaultYear;
    if (year === null || year === undefined) return null;
    return makeValidatedUtcDate(year, month, day);
  }

  const dmyMatch = str.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]+)(?:,?\s*(\d{4}))?\b/);
  if (dmyMatch && MONTH_MAP[dmyMatch[2].toLowerCase()] !== undefined) {
    const day = Number(dmyMatch[1]);
    const month = MONTH_MAP[dmyMatch[2].toLowerCase()];
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : defaultYear;
    if (year === null || year === undefined) return null;
    return makeValidatedUtcDate(year, month, day);
  }

  return null;
};

// ============================================================================
// STRATEGY A: Static HTML extraction using Cheerio
// ============================================================================

const extractMetadataWithCheerio = ($) => {
  const titleTagText = cleanText($('title').first().text());
  const h1Text = cleanText($('h1').first().text());
  const headerText = cleanText($('header').first().text());

  const plan = {
    brandName: '',
    campaignName: h1Text || titleTagText || '',
    dateRange: '',
    strategyGoals: '',
    contentMix: [],
    weeklyThemes: [],
    contentPillars: [],
    keyDates: [],
    postingFrequency: '',
  };

  const bodyLines = cleanText($('body').text())
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of bodyLines) {
    let m;
    if (!plan.brandName && (m = line.match(/^(?:brand|client|company)(?:\s*name)?\s*[:\-–]\s*(.+)$/i))) {
      plan.brandName = m[1].trim();
    }
    if ((m = line.match(/^(?:campaign|plan|calendar)(?:\s*name|\s*title)?\s*[:\-–]\s*(.+)$/i))) {
      if (!plan.campaignName || plan.campaignName === titleTagText) plan.campaignName = m[1].trim();
    }
    if (!plan.dateRange && (m = line.match(/^(?:date\s*range|period|timeline|duration|month)\s*[:\-–]\s*(.+)$/i))) {
      plan.dateRange = m[1].trim();
    }
    if (!plan.strategyGoals && (m = line.match(/^(?:goals?|objectives?|strategy|content\s*strategy|campaign\s*goal)\s*[:\-–]\s*(.+)$/i))) {
      plan.strategyGoals = m[1].trim();
    }
    if (!plan.postingFrequency && (m = line.match(/^(?:posting\s*frequency|frequency|cadence|schedule)\s*[:\-–]\s*(.+)$/i))) {
      plan.postingFrequency = m[1].trim();
    }
    if (plan.contentMix.length === 0 && (m = line.match(/^(?:content\s*mix|format\s*mix)\s*[:\-–]\s*(.+)$/i))) {
      plan.contentMix = m[1].split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
    }
    if (plan.contentPillars.length === 0 && (m = line.match(/^(?:content\s*pillars?|pillars?)\s*[:\-–]\s*(.+)$/i))) {
      plan.contentPillars = m[1].split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
    }
    if ((m = line.match(/^(week\s*\d+)\s*[:\-–]\s*(.+)$/i))) {
      const exists = plan.weeklyThemes.some((w) => w.week.toLowerCase() === m[1].toLowerCase());
      if (!exists) plan.weeklyThemes.push({ week: m[1], theme: m[2].trim(), focus: '' });
    }
    if ((m = line.match(/^(?:key\s*date|milestone|launch)\s*[:\-–]\s*(.+)$/i))) {
      plan.keyDates.push({ date: parseFlexibleDate(m[1]) || '', label: m[1].trim() });
    }
  }

  $('div, section, article').each((_, el) => {
    const $el = $(el);
    const $h = $el.children('h2, h3, h4').first();
    if (!$h.length) return;
    const heading = cleanText($h.text()).toLowerCase();
    const listItems = $el.find('> ul > li, > ol > li').map((__, li) => cleanText($(li).text())).get().filter(Boolean);
    const pText = cleanText($el.children('p').first().text());

    if (/goal|strategy|objective/.test(heading) && !plan.strategyGoals) {
      plan.strategyGoals = pText || listItems.join('; ');
    } else if (/content\s*mix|format\s*mix/.test(heading) && plan.contentMix.length === 0) {
      plan.contentMix = listItems.length > 0 ? listItems : pText.split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
    } else if (/weekly\s*themes?/.test(heading) && plan.weeklyThemes.length === 0) {
      for (const item of listItems) {
        const parts = item.split(/\s*[·:\-–]\s*/);
        plan.weeklyThemes.push({
          week: parts[0]?.trim() || 'Week',
          theme: parts.slice(1).join(' · ').trim() || item,
          focus: '',
        });
      }
    } else if (/content\s*pillars?|pillars?/.test(heading) && plan.contentPillars.length === 0) {
      plan.contentPillars = listItems.length > 0 ? listItems : pText.split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
    } else if (/key\s*dates?|milestones?/.test(heading) && plan.keyDates.length === 0) {
      for (const item of listItems) {
        plan.keyDates.push({ date: parseFlexibleDate(item) || '', label: item });
      }
    } else if (/posting\s*rhythm|frequency|cadence/.test(heading) && !plan.postingFrequency) {
      plan.postingFrequency = listItems[0] || pText;
    }
  });

  $('table').each((_, tbl) => {
    $(tbl).find('tr').each((__, tr) => {
      const cells = $(tr).children('th, td');
      if (cells.length === 2) {
        const k = cleanText($(cells[0]).text());
        const v = cleanText($(cells[1]).text());
        if (/brand|client|company/i.test(k) && !plan.brandName) plan.brandName = v;
        if (/campaign|plan/i.test(k) && !plan.campaignName) plan.campaignName = v;
        if (/date\s*range|period|timeline/i.test(k) && !plan.dateRange) plan.dateRange = v;
        if (/goal|strategy|objective/i.test(k) && !plan.strategyGoals) plan.strategyGoals = v;
        if (/frequency|cadence/i.test(k) && !plan.postingFrequency) plan.postingFrequency = v;
      }
    });
  });

  if (!plan.dateRange) {
    const rangeMatch = headerText.match(/(\d{1,2}\s+[A-Za-z]+\s*[–\-to]+\s*\d{1,2}\s+[A-Za-z]+\s*\d{4})/);
    if (rangeMatch) {
      plan.dateRange = rangeMatch[1];
    } else {
      const monthYearMatch = `${titleTagText} ${headerText}`.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
      if (monthYearMatch) plan.dateRange = `${monthYearMatch[1]} ${monthYearMatch[2]}`;
    }
  }

  if (!plan.brandName && titleTagText.includes('·')) {
    plan.brandName = cleanText(titleTagText.split('·')[0]);
  }
  if (!plan.brandName && titleTagText.includes('–')) {
    plan.brandName = cleanText(titleTagText.split('–')[0]);
  }
  if (!plan.brandName && headerText) {
    const headerP = cleanText($('header p').first().text());
    if (headerP.includes('·')) {
      plan.brandName = cleanText(headerP.split('·')[0]);
    }
  }
  if (!plan.brandName && plan.campaignName) {
    const m = plan.campaignName.match(/content\s*calendar\s*(?:for\s+|[-–:]\s*)?(.+)/i);
    if (m && m[1]) plan.brandName = cleanText(m[1]);
  }
  if (!plan.strategyGoals) {
    const lead = cleanText($('p.lead').first().text());
    if (lead) plan.strategyGoals = lead;
  }

  return plan;
};

const NON_CALENDAR_TABLE_HEADER_RE =
  /^(?:before|after|old|new|change|reason|metric|metrics|kpi|target|current|benchmark|pros|cons|comparison|summary|count|percentage|percent|total|share|ratio|rule|check|crew|kit|cast|wardrobe|time|timestamp|source|reference|plan\s*[ab])$/i;

const extractTableRecordsWithCheerio = ($) => {
  const records = [];
  const rawKeySet = new Set();

  $('table').each((_, tbl) => {
    const $tbl = $(tbl);
    if ($tbl.closest('nav, header, footer, .technical-treatment').length > 0) return;
    const rows = $tbl.find('tr').toArray();
    if (rows.length < 2) return;

    const headerCells = $(rows[0]).children('th, td').toArray();
    if (headerCells.length < 2) return;

    const headers = headerCells.map((cell, idx) => cleanText($(cell).text()) || `Column ${idx + 1}`);
    if (headers.length === 2 && /^(field|property|key|metric|overview|platform|format|type|pillar)$/i.test(headers[0])) return;

    const nonCalendarHeaderHits = headers.filter((h) => NON_CALENDAR_TABLE_HEADER_RE.test(h)).length;
    const hasPostSignalHeader = headers.some((h) =>
      /date|title|topic|post|headline|caption|copy|description|brief|concept|shot|cta/i.test(h)
    );
    const hasCalendarHeader = headers.some((h) =>
      /date|title|topic|post|headline|caption|copy|format|type|pillar|platform|cta/i.test(h)
    );
    if (!hasCalendarHeader && nonCalendarHeaderHits >= 1) return;
    if (nonCalendarHeaderHits >= 1 && !hasPostSignalHeader) return;
    if (!hasPostSignalHeader) return;

    let weekLabel = '';
    let prevHeading = $tbl.prevAll('h1, h2, h3, h4').first();
    if (!prevHeading.length) {
      prevHeading = $tbl.parent().prevAll('h1, h2, h3, h4').first();
    }
    if (!prevHeading.length) {
      prevHeading = $tbl.closest('section, article').find('h1, h2, h3, h4').first();
    }
    if (prevHeading.length) {
      const hTxt = cleanText(prevHeading.text());
      if (/week\s*\d+/i.test(hTxt)) weekLabel = hTxt;
    }

    for (let r = 1; r < rows.length; r++) {
      const cells = $(rows[r]).children('td, th').toArray();
      if (cells.length === 0) continue;

      const rec = {};
      let nonEmpty = 0;
      headers.forEach((hdr, idx) => {
        const val = cells[idx] ? cleanText($(cells[idx]).text()) : '';
        if (val) nonEmpty++;
        rec[hdr] = val;
        rawKeySet.add(hdr);
      });

      if (nonEmpty === 0) continue;
      if (weekLabel && !Object.keys(rec).some((k) => /week/i.test(k))) {
        rec['Week'] = weekLabel;
        rawKeySet.add('Week');
      }
      records.push(rec);
    }
  });

  if (records.length === 0) return null;
  return {
    strategy: 'static_table',
    rawKeys: Array.from(rawKeySet),
    records,
  };
};

const extractCardRecordsWithCheerio = ($) => {
  const records = [];
  const rawKeySet = new Set();

  // 1. Support structured calendar schedule cards (.schedule-card, .cal-row, [data-date])
  const structuredCards = $('.schedule-card, .cal-row, [data-cal-item], [data-post-id]')
    .filter((_, el) => $(el).closest('nav, header, footer').length === 0)
    .toArray();

  if (structuredCards.length > 0) {
    for (const node of structuredCards) {
      const $node = $(node);
      const rec = {};
      const title = cleanText(
        $node.find('h2, h3, h4, strong, .title, .cal-title').first().text()
      );
      const text = cleanText($node.text());
      const dateAttr = $node.attr('data-date') || '';
      const dateMatch =
        dateAttr ||
        (text.match(/\b(?:post\s*on\s*)?(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*|\d{4}-\d{2}-\d{2})\b/i)?.[1] ||
          '');
      const formatMatch = text.match(/\b(Reel|Carousel|Static|Story\s*Set|Story|Video)\b/i)?.[1] || '';
      const weekMatch = text.match(/\b(Week\s*\d+)\b/i)?.[1] || '';

      if (title) {
        rec['Title'] = title;
        rawKeySet.add('Title');
      }
      if (dateMatch) {
        rec['Date'] = dateMatch;
        rawKeySet.add('Date');
      }
      if (formatMatch) {
        rec['Format'] = formatMatch;
        rawKeySet.add('Format');
      }
      if (weekMatch) {
        rec['Week'] = weekMatch;
        rawKeySet.add('Week');
      }
      if (text && !title) {
        rec['Title'] = text.split('\n')[0].slice(0, 120);
        rawKeySet.add('Title');
      }

      const fieldSelectors = [
        ['Caption', '.caption, .copy, [data-field="caption"]'],
        ['Description', '.description, .desc, .brief, [data-field="description"]'],
        ['Platform', '.platform, .platforms, [data-field="platform"]'],
        ['Pillar', '.pillar, .goal, [data-field="pillar"]'],
        ['CTA', '.cta, [data-field="cta"]'],
        ['Hashtags', '.hashtags, [data-field="hashtags"]'],
        ['Shot List', '.shot-list, .visuals, [data-field="shotList"]'],
        ['On-Screen Text', '.on-screen-text, .hook, [data-field="onScreenText"]'],
        ['Notes', '.notes, [data-field="notes"]'],
      ];
      for (const [label, sel] of fieldSelectors) {
        const val = cleanText($node.find(sel).first().text());
        if (val && !rec[label]) {
          rec[label] = val;
          rawKeySet.add(label);
        }
      }

      const cardLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      for (const line of cardLines) {
        const kv = line.match(/^([A-Za-z0-9 /\-&]{2,32})\s*[:\-–]\s*(.+)$/);
        if (kv) {
          const k = kv[1].trim();
          const v = kv[2].trim();
          if (!rec[k]) {
            rec[k] = v;
            rawKeySet.add(k);
          }
        }
      }

      if (!rec['Description']) {
        const pTexts = $node
          .find('p')
          .map((__, p) => cleanText($(p).text()))
          .get()
          .filter((p) => p && p !== title);
        if (pTexts.length > 0) {
          rec['Description'] = pTexts.join('\n');
          rawKeySet.add('Description');
        }
      }

      if (rec['Title'] && (rec['Date'] || rec['Format'] || rec['Week'])) {
        records.push(rec);
      }
    }
    if (records.length > 0) {
      return {
        strategy: 'static_cards',
        rawKeys: Array.from(rawKeySet),
        records,
      };
    }
  }

  // 2. Fallback to key:value labeled cards
  const candidates = $('article, section, li, div').filter((_, el) => {
    const $el = $(el);
    if ($el.closest('nav, header, footer').length > 0) return false;
    if ($el.find('article').length > 0) return false;
    const txt = cleanText($el.text());
    if (txt.length < 25 || txt.length > 5000) return false;

    let hits = 0;
    if (/(?:caption|copy)\s*:/i.test(txt)) hits++;
    if (/(?:shot\s*list|visual\s*instructions?|visual)\s*:/i.test(txt)) hits++;
    if (/(?:cta|call\s*to\s*action)\s*:/i.test(txt)) hits++;
    if (/(?:hashtags?|tags?)\s*:/i.test(txt)) hits++;
    if (/(?:pillar|format|type|platform|goal|audience)\s*:/i.test(txt)) hits++;
    if (/(?:date|day)\s*:/i.test(txt) || $el.attr('data-date')) hits++;
    return hits >= 2;
  }).toArray();

  const innermost = candidates.filter(
    (node) => !candidates.some((other) => other !== node && $.contains(node, other))
  );

  for (const node of innermost) {
    const $node = $(node);
    const rec = {};
    const dataDate = $node.attr('data-date');
    if (dataDate) {
      rec['Date'] = cleanText(dataDate);
      rawKeySet.add('Date');
    }

    const heading = cleanText($node.find('h2, h3, h4, h5, h6').first().text());
    if (heading && !/:$/.test(heading)) {
      rec['Title'] = heading;
      rawKeySet.add('Title');
    }

    const lines = cleanText($node.text()).split('\n').map((l) => l.trim()).filter(Boolean);
    let currentKey = null;
    for (const line of lines) {
      const m = line.match(/^([A-Za-z0-9 /\-&]{2,32})\s*[:\-–]\s*(.*)$/);
      if (m) {
        currentKey = m[1].trim();
        const val = m[2].trim();
        if (val) {
          rec[currentKey] = rec[currentKey] ? `${rec[currentKey]}\n${val}` : val;
        } else if (!rec[currentKey]) {
          rec[currentKey] = '';
        }
        rawKeySet.add(currentKey);
      } else if (currentKey) {
        rec[currentKey] = rec[currentKey] ? `${rec[currentKey]}\n${line}` : line;
      }
    }

    if (Object.keys(rec).length >= 2) {
      records.push(rec);
    }
  }

  // 3. Fallback to data-* attribute blocks & calendar grid cells
  if (records.length === 0) {
    $('[data-date], [data-day], .day-cell, .calendar-day, .cal-cell, .calendar-cell').each((idx, el) => {
      const $el = $(el);
      if ($el.closest('nav, header, footer').length > 0) return;

      const dataDate = cleanText($el.attr('data-date') || '');
      const dataDay = cleanText($el.attr('data-day') || '');
      const cellDayText = dataDate || dataDay || cleanText($el.find('.day-num, .day-number, .date-num, .cal-day-num').first().text());
      const dayMatch = cellDayText.match(/^\d{1,2}$/) ? cellDayText : (dataDate || '');

      const attrTitle = cleanText($el.attr('data-title') || $el.attr('data-topic') || '');
      const attrCaption = cleanText($el.attr('data-caption') || $el.attr('data-description') || '');
      const attrFormat = cleanText($el.attr('data-format') || $el.attr('data-type') || '');
      const attrPlatform = cleanText($el.attr('data-platform') || $el.attr('data-platforms') || '');

      if (attrTitle || attrCaption) {
        const rec = {};
        if (dayMatch) { rec['Date'] = dayMatch; rawKeySet.add('Date'); }
        if (attrTitle) { rec['Title'] = attrTitle; rawKeySet.add('Title'); }
        if (attrCaption) { rec['Caption'] = attrCaption; rawKeySet.add('Caption'); }
        if (attrFormat) { rec['Format'] = attrFormat; rawKeySet.add('Format'); }
        if (attrPlatform) { rec['Platform'] = attrPlatform; rawKeySet.add('Platform'); }
        rec[META_SYMBOL] = {
          extractionMethod: 'html_data_attr',
          sourceLocation: `dom:data-attr#${idx + 1}`,
        };
        records.push(rec);
        return;
      }

      const subItems = $el.find('.post, .post-item, .post-card, .event, .cal-event, li').toArray();
      if (subItems.length > 0 && dayMatch) {
        subItems.forEach((subEl, subIdx) => {
          const $sub = $(subEl);
          const subTitle = cleanText($sub.attr('data-title') || $sub.find('h3, h4, h5, strong, .title').first().text() || $sub.text());
          const subCaption = cleanText($sub.attr('data-caption') || $sub.find('p, .caption, .desc').first().text());
          const subFormat = cleanText($sub.attr('data-format') || $sub.find('.badge, .format, .tag').first().text());
          if (!subTitle) return;
          const rec = {
            Date: dayMatch,
            Title: subTitle,
          };
          rawKeySet.add('Date');
          rawKeySet.add('Title');
          if (subCaption && subCaption !== subTitle) {
            rec['Caption'] = subCaption;
            rawKeySet.add('Caption');
          }
          if (subFormat && subFormat !== subTitle) {
            rec['Format'] = subFormat;
            rawKeySet.add('Format');
          }
          rec[META_SYMBOL] = {
            extractionMethod: 'html_calendar_grid',
            sourceLocation: `dom:grid#${idx + 1}.${subIdx + 1}`,
          };
          records.push(rec);
        });
      }
    });
  }

  for (let i = 0; i < records.length; i++) {
    if (!records[i][META_SYMBOL]) {
      records[i][META_SYMBOL] = {
        extractionMethod: 'html_card',
        sourceLocation: `dom:card#${i + 1}`,
      };
    }
  }

  if (records.length === 0) return null;
  return {
    strategy: 'static_cards',
    rawKeys: Array.from(rawKeySet),
    records,
  };
};

// ============================================================================
// STRATEGY 2: Embedded JSON / JSON-LD Extraction
// ============================================================================

const isDayLikeKey = (key) => {
  const k = String(key || '').trim();
  if (/^(?:day\s*)?([1-9]|[12]\d|3[01])$/i.test(k)) return k.match(/\d{1,2}/)[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(k)) return k;
  if (/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s*\d{4})?$/i.test(k)) return k;
  return null;
};

const isMonthLikeKey = (key) => {
  const k = String(key || '').trim();
  const m = k.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b(?:\s+(\d{4}))?/i);
  if (!m) return null;
  return { monthName: m[1], year: m[2] ? Number(m[2]) : null, raw: k };
};

const isWeekLikeKey = (key) => /^(?:week|wk)\s*[-_ ]?\s*\d+/i.test(String(key || '').trim());

const looksLikePostObject = (obj) => {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const keys = Object.keys(obj);
  if (keys.length === 0) return false;
  // Reject workflow status-legend objects like { approval, content, design, posting }
  if (
    keys.includes('approval') &&
    keys.includes('design') &&
    keys.includes('posting') &&
    !keys.some((k) => /^(?:title|topic|date|scheduledDate)$/i.test(k))
  ) {
    return false;
  }
  // Reject weekly-theme metadata objects like { week: 1, theme: "..." } or { title: "Week 1: ...", theme: "..." }
  if (
    keys.some((k) => /^(?:theme|focus|weeklyTheme)$/i.test(k)) &&
    (
      (keys.some((k) => /^(?:week|weekNo|weekLabel)$/i.test(k)) &&
        !keys.some((k) => /^(?:date|scheduledDate|publishDate|postDate|title|topic|copy|caption)$/i.test(k))) ||
      (typeof obj.title === 'string' && /^Week\s*\d+\s*[:\-–]/i.test(obj.title.trim()))
    )
  ) {
    return false;
  }
  const hasContentSignal = keys.some((k) =>
    /^(?:title|topic|theme|subject|name|headline|caption|description|hook|copy|content|concept|shotList|onScreenText|t|n|c|h|g)$/i.test(k)
  );
  const hasScheduleOrTypeSignal = keys.some((k) =>
    /^(?:date|scheduledDate|publishDate|postDate|day|d|format|type|postType|contentType|formatLabel|platform|platforms|channel|pillar|tag|status|stage|postId|id|f)$/i.test(k)
  );
  return hasContentSignal || (keys.length >= 2 && hasScheduleOrTypeSignal);
};

const extractPostsFromNestedValue = (
  val,
  context = {},
  outRecords = [],
  rawKeySet = new Set(),
  sourcePrefix = 'data',
  extractionMethod = 'script_ast'
) => {
  if (!val || typeof val !== 'object') return;

  if (Array.isArray(val)) {
    val.forEach((item, idx) => {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        if (Array.isArray(item.posts) || Array.isArray(item.items) || Array.isArray(item.days) || item.days && typeof item.days === 'object') {
          const nextCtx = { ...context };
          if (item.week || item.weekLabel || item.h) nextCtx.weekLabel = cleanText(item.week || item.weekLabel || item.h);
          if (item.month) nextCtx.monthHint = cleanText(item.month);
          if (item.year) nextCtx.yearHint = Number(item.year);
          extractPostsFromNestedValue(item.posts || item.items || item.days, nextCtx, outRecords, rawKeySet, `${sourcePrefix}[${idx}]`, extractionMethod);
          return;
        }
        if (looksLikePostObject(item)) {
          const rec = {};
          for (const [k, v] of Object.entries(item)) {
            const strVal = flattenValueToString(v);
            rec[k] = strVal;
            rawKeySet.add(k);
          }
          if (context.dayKey && !rec.date && !rec.scheduledDate && !rec.day && !rec.d && !rec.publishDate) {
            if (context.monthHint && /^\d{1,2}$/.test(String(context.dayKey))) {
              rec.date = context.yearHint
                ? `${context.monthHint} ${context.dayKey}, ${context.yearHint}`
                : `${context.monthHint} ${context.dayKey}`;
            } else {
              rec.date = String(context.dayKey);
            }
            rawKeySet.add('date');
          }
          if (context.weekLabel && !rec.week && !rec.weekLabel) {
            rec.weekLabel = context.weekLabel;
            rawKeySet.add('weekLabel');
          }
          rec[META_SYMBOL] = {
            extractionMethod,
            sourceLocation: `${sourcePrefix}[${idx}]`,
          };
          outRecords.push(rec);
        }
      }
    });
    return;
  }

  // Plain object: could be single post object OR container keyed by day/week/month/posts
  if (looksLikePostObject(val) && !Object.values(val).some((v) => Array.isArray(v) && v.some((x) => looksLikePostObject(x)))) {
    const rec = {};
    for (const [k, v] of Object.entries(val)) {
      rec[k] = flattenValueToString(v);
      rawKeySet.add(k);
    }
    if (context.dayKey && !rec.date && !rec.scheduledDate && !rec.day && !rec.d && !rec.publishDate) {
      rec.date = context.monthHint && /^\d{1,2}$/.test(String(context.dayKey))
        ? (context.yearHint ? `${context.monthHint} ${context.dayKey}, ${context.yearHint}` : `${context.monthHint} ${context.dayKey}`)
        : String(context.dayKey);
      rawKeySet.add('date');
    }
    if (context.weekLabel && !rec.week && !rec.weekLabel) {
      rec.weekLabel = context.weekLabel;
      rawKeySet.add('weekLabel');
    }
    rec[META_SYMBOL] = {
      extractionMethod,
      sourceLocation: sourcePrefix,
    };
    outRecords.push(rec);
    return;
  }

  for (const [key, child] of Object.entries(val)) {
    if (!child || typeof child !== 'object') continue;
    const nextCtx = { ...context };
    const dayKey = isDayLikeKey(key);
    const monthInfo = isMonthLikeKey(key);
    if (dayKey) {
      nextCtx.dayKey = dayKey;
    } else if (monthInfo) {
      nextCtx.monthHint = monthInfo.monthName;
      if (monthInfo.year) nextCtx.yearHint = monthInfo.year;
    } else if (isWeekLikeKey(key)) {
      nextCtx.weekLabel = key;
    }
    extractPostsFromNestedValue(child, nextCtx, outRecords, rawKeySet, `${sourcePrefix}.${key}`, extractionMethod);
  }
};

const extractEmbeddedJsonRecords = (rawHtml = '') => {
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  const records = [];
  const rawKeySet = new Set();
  const warnings = [];
  let match;
  let jsonBlockIndex = 0;

  while ((match = scriptRe.exec(rawHtml)) !== null) {
    const attrs = match[1] || '';
    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    const scriptType = (typeMatch ? typeMatch[1] : '').toLowerCase();
    if (!scriptType.includes('json')) continue;

    jsonBlockIndex += 1;
    const body = (match[2] || '').trim();
    if (!body) continue;

    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch (err) {
      warnings.push(`Malformed JSON in <script type="${scriptType}"> #${jsonBlockIndex}: ${err.message}`);
      continue;
    }

    const candidates = [];
    if (Array.isArray(parsed)) {
      candidates.push(parsed);
    } else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed['@graph'])) candidates.push(parsed['@graph']);
      else if (Array.isArray(parsed.itemListElement)) candidates.push(parsed.itemListElement.map((el) => el.item || el));
      else candidates.push(parsed);
    }

    for (const candidate of candidates) {
      extractPostsFromNestedValue(
        candidate,
        {},
        records,
        rawKeySet,
        `script[type="${scriptType}"]#${jsonBlockIndex}`,
        'embedded_json'
      );
    }
  }

  if (records.length === 0) {
    return warnings.length > 0 ? { strategy: 'embedded_json', rawKeys: [], records: [], warnings } : null;
  }
  return {
    strategy: 'embedded_json',
    rawKeys: Array.from(rawKeySet),
    records,
    warnings,
  };
};

// ============================================================================
// STRATEGY B: JavaScript-generated HTML via Acorn AST (Zero Execution)
// ============================================================================

const evalAstNode = (node, env, diagnostics = null) => {
  if (!node) return undefined;
  switch (node.type) {
    case 'Literal':
      return node.value;
    case 'TemplateLiteral': {
      let out = '';
      for (let i = 0; i < node.quasis.length; i++) {
        out += node.quasis[i].value.cooked ?? node.quasis[i].value.raw ?? '';
        if (i < node.expressions.length) {
          const exprVal = evalAstNode(node.expressions[i], env, diagnostics);
          out += exprVal !== undefined && exprVal !== null ? String(exprVal) : '';
        }
      }
      return out;
    }
    case 'Identifier':
      return Object.prototype.hasOwnProperty.call(env, node.name) ? env[node.name] : undefined;
    case 'UnaryExpression': {
      const arg = evalAstNode(node.argument, env, diagnostics);
      if (node.operator === '-') return -Number(arg);
      if (node.operator === '+') return +Number(arg);
      if (node.operator === '!') return !arg;
      if (diagnostics) diagnostics.unsupportedExpressions.add(`UnaryExpression(${node.operator})`);
      return undefined;
    }
    case 'BinaryExpression': {
      const left = evalAstNode(node.left, env, diagnostics);
      const right = evalAstNode(node.right, env, diagnostics);
      if (node.operator === '+') {
        if (typeof left === 'number' && typeof right === 'number') return left + right;
        return `${left ?? ''}${right ?? ''}`;
      }
      if (diagnostics) diagnostics.unsupportedExpressions.add(`BinaryExpression(${node.operator})`);
      return undefined;
    }
    case 'ArrayExpression': {
      const arr = [];
      for (const el of node.elements) {
        if (!el) {
          arr.push(null);
        } else if (el.type === 'SpreadElement') {
          const spreadVal = evalAstNode(el.argument, env, diagnostics);
          if (Array.isArray(spreadVal)) arr.push(...spreadVal);
        } else {
          arr.push(evalAstNode(el, env, diagnostics));
        }
      }
      return arr;
    }
    case 'ObjectExpression': {
      const obj = {};
      for (const prop of node.properties) {
        if (prop.type === 'SpreadElement') {
          const spreadVal = evalAstNode(prop.argument, env, diagnostics);
          if (spreadVal && typeof spreadVal === 'object' && !Array.isArray(spreadVal)) {
            Object.assign(obj, spreadVal);
          }
          continue;
        }
        if (prop.type !== 'Property') continue;
        let key;
        if (prop.computed) {
          key = String(evalAstNode(prop.key, env, diagnostics) ?? '');
        } else if (prop.key.type === 'Identifier') {
          key = prop.key.name;
        } else if (prop.key.type === 'Literal') {
          key = String(prop.key.value);
        }
        if (key) {
          obj[key] = evalAstNode(prop.value, env, diagnostics);
        }
      }
      return obj;
    }
    case 'MemberExpression': {
      const obj = evalAstNode(node.object, env, diagnostics);
      if (!obj || typeof obj !== 'object') return undefined;
      const propKey = node.computed
        ? evalAstNode(node.property, env, diagnostics)
        : node.property?.name;
      return propKey !== undefined ? obj[propKey] : undefined;
    }
    case 'ArrowFunctionExpression':
    case 'FunctionExpression': {
      if (node.body?.type === 'BlockStatement') {
        const ret = node.body.body.find((s) => s.type === 'ReturnStatement');
        if (ret?.argument) return evalAstNode(ret.argument, env, diagnostics);
      } else if (node.body) {
        return evalAstNode(node.body, env, diagnostics);
      }
      return undefined;
    }
    default:
      if (diagnostics) diagnostics.unsupportedExpressions.add(node.type);
      return undefined;
  }
};

const formatObjectToReadable = (obj) => {
  if (!obj || typeof obj !== 'object') return cleanText(String(obj ?? ''));
  const parts = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue;
    const str = Array.isArray(v)
      ? v.map((item) => (typeof item === 'object' ? formatObjectToReadable(item) : cleanText(String(item ?? '')))).filter(Boolean).join(', ')
      : typeof v === 'object'
        ? formatObjectToReadable(v)
        : cleanText(String(v));
    if (str) {
      parts.push(`${k}: ${str}`);
    }
  }
  return parts.join(' · ');
};

const flattenValueToString = (val) => {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) {
    return val
      .map((v) => {
        if (v === undefined || v === null) return '';
        if (typeof v === 'object') return formatObjectToReadable(v);
        return cleanText(String(v));
      })
      .filter(Boolean)
      .join('\n');
  }
  if (typeof val === 'object') return formatObjectToReadable(val);
  return cleanText(String(val));
};

const extractScriptRecordsWithAcorn = (rawHtml = '') => {
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  const env = {};
  const records = [];
  const rawKeySet = new Set();
  const weeklyThemes = [];
  const diagnostics = {
    malformedScripts: [],
    unsupportedExpressions: new Set(),
  };
  let match;
  let scriptIndex = 0;

  while ((match = scriptRe.exec(rawHtml)) !== null) {
    const attrs = match[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    const scriptType = (typeMatch ? typeMatch[1] : '').toLowerCase();
    if (scriptType && scriptType.includes('json')) continue;

    scriptIndex += 1;
    const body = (match[2] || '').trim();
    if (!body) continue;

    let ast;
    try {
      ast = acorn.parse(body, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
    } catch {
      try {
        ast = acorn.parse(body, { ecmaVersion: 'latest', sourceType: 'module' });
      } catch (err) {
        diagnostics.malformedScripts.push(`Script #${scriptIndex}: ${err.message}`);
        continue;
      }
    }

    for (const stmt of ast.body || []) {
      if (stmt.type === 'VariableDeclaration') {
        for (const decl of stmt.declarations) {
          if (decl.id?.type === 'Identifier' && decl.init) {
            const val = evalAstNode(decl.init, env, diagnostics);
            if (val !== undefined) {
              env[decl.id.name] = val;
            }
          }
        }
      } else if (stmt.type === 'FunctionDeclaration' && stmt.id?.name && stmt.body?.type === 'BlockStatement') {
        const ret = stmt.body.body.find((s) => s.type === 'ReturnStatement');
        if (ret?.argument) {
          const val = evalAstNode(ret.argument, env, diagnostics);
          if (val !== undefined) {
            env[`${stmt.id.name}()`] = val;
          }
        }
      } else if (stmt.type === 'ExpressionStatement' && stmt.expression?.type === 'AssignmentExpression') {
        const expr = stmt.expression;
        let assignName = null;
        if (expr.left?.type === 'Identifier') assignName = expr.left.name;
        else if (expr.left?.type === 'MemberExpression' && expr.left.property?.name) {
          assignName = expr.left.property.name;
        }
        if (assignName) {
          const val = evalAstNode(expr.right, env, diagnostics);
          if (val !== undefined) env[assignName] = val;
        }
      }
    }
  }

  const detailIndex = new Map();
  const tupleDetailIndex = new Map();
  const labelLookup = new Map();
  const weekById = new Map();
  const detailSourceArrays = new Set();

  // 1. Build lookup maps for object dictionaries (e.g. bucket/pillar maps like B={intro:["Brand Introduction",...]})
  for (const val of Object.values(env)) {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      for (const [k, v] of Object.entries(val)) {
        if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'string') {
          labelLookup.set(String(k), cleanText(v[0]));
        } else if (v && typeof v === 'object' && !Array.isArray(v)) {
          detailIndex.set(String(k), v);
        }
      }
    }
  }

  // 2. Build week groupings from tuple arrays like WK=[["Week 1: Introduce","R1,R2,R3,R4"]]
  for (const val of Object.values(env)) {
    if (!Array.isArray(val) || val.length === 0) continue;
    const looksLikeWeekArray = val.every(
      (item) =>
        Array.isArray(item) &&
        item.length >= 2 &&
        typeof item[0] === 'string' &&
        /week\s*\d+/i.test(item[0]) &&
        typeof item[1] === 'string'
    );
    if (looksLikeWeekArray) {
      detailSourceArrays.add(val);
      for (const item of val) {
        const weekStr = cleanText(item[0]);
        const parts = weekStr.split(/\s*[:\-–]\s*/);
        weeklyThemes.push({
          week: parts[0]?.trim() || weekStr,
          theme: parts.slice(1).join(' · ').trim() || '',
          focus: '',
        });
        const ids = item[1].split(',').map((s) => s.trim()).filter(Boolean);
        for (const id of ids) {
          weekById.set(id, weekStr);
        }
      }
    }
  }

  // Helper to convert a positional tuple array (e.g. ["R1","intro","Title","Hook","Concept","Shoot"]) into a semantic object
  const convertTupleToObject = (tuple) => {
    const obj = {};
    const remaining = [];
    const formatRe = /^(?:reel|static|carousel|static\s*\/\s*carousel|story|stories|video|image|graphic|post|text)$/i;

    tuple.forEach((cell, idx) => {
      const str = flattenValueToString(cell);
      if (!str) return;
      if (idx === 0 && /^[A-Za-z]{1,4}\d{1,4}$/.test(str)) {
        obj.id = str;
        return;
      }
      if (!obj.format && formatRe.test(str)) {
        obj.format = str;
        return;
      }
      if (!obj.bucket && labelLookup.has(str)) {
        obj.bucket = labelLookup.get(str);
        return;
      }
      remaining.push(str);
    });

    if (remaining.length >= 1) obj.title = remaining[0];
    if (remaining.length === 2) {
      obj.description = remaining[1];
    } else if (remaining.length === 3) {
      obj.onScreenText = remaining[1];
      obj.description = remaining[2];
    } else if (remaining.length >= 4) {
      obj.onScreenText = remaining[1];
      obj.description = remaining[2];
      obj.shotList = remaining.slice(3).join('\n');
    }

    if (!obj.format && obj.id && /^R\d+$/i.test(obj.id)) {
      obj.format = 'Reel';
    }
    return obj;
  };

  // 3. Index object detail items AND tuple detail items
  for (const val of Object.values(env)) {
    if (!Array.isArray(val)) continue;
    for (const item of val) {
      if (Array.isArray(item) && item.length >= 3 && typeof item[0] === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(item[0])) {
        const converted = convertTupleToObject(item);
        if (converted.id && converted.title) {
          tupleDetailIndex.set(String(converted.id), converted);
        }
      } else if (item && typeof item === 'object' && !Array.isArray(item) && !Array.isArray(item.posts)) {
        const idKey = item.id ?? item.postId ?? item.slug;
        if (idKey !== undefined && (item.title || item.t || item.n || item.caption || item.cap || item.concept || item.c || item.g)) {
          detailIndex.set(String(idKey), item);
        }
      }
    }
  }

  // Track which arrays are purely referenced as detail tables by another calendar array
  for (const val of Object.values(env)) {
    if (!Array.isArray(val)) continue;
    const hasObjectRefs = val.some(
      (item) =>
        (item && typeof item === 'object' && !Array.isArray(item) && (item.postId !== undefined || item.refId !== undefined)) ||
        (item && typeof item === 'object' && !Array.isArray(item) && Array.isArray(item.posts) && item.posts.some((p) => typeof p === 'string' || typeof p === 'number'))
    );
    const hasTupleRefs = val.some(
      (item) =>
        Array.isArray(item) &&
        item.length >= 2 &&
        item.length <= 4 &&
        item.some((cell) => typeof cell === 'string' && (tupleDetailIndex.has(cell) || detailIndex.has(cell)))
    );
    if (hasObjectRefs || hasTupleRefs) {
      for (const otherVal of Object.values(env)) {
        if (otherVal === val || !Array.isArray(otherVal)) continue;
        if (
          otherVal.some((o) => o && typeof o === 'object' && !Array.isArray(o) && o.id !== undefined && o.date === undefined && o.d === undefined) ||
          otherVal.some((o) => Array.isArray(o) && o.length >= 3 && typeof o[0] === 'string' && tupleDetailIndex.has(o[0]))
        ) {
          detailSourceArrays.add(otherVal);
        }
      }
    }
  }

  const pushRawObject = (obj, weekLabel = '', sourceLocation = 'js:script') => {
    let merged = { ...obj };
    const refId = merged.postId ?? merged.refId;
    if (refId !== undefined) {
      if (detailIndex.has(String(refId))) {
        merged = { ...detailIndex.get(String(refId)), ...merged };
      } else if (tupleDetailIndex.has(String(refId))) {
        merged = { ...tupleDetailIndex.get(String(refId)), ...merged };
      }
    }

    const rec = {};
    for (const [k, v] of Object.entries(merged)) {
      const strVal = flattenValueToString(v);
      rec[k] = strVal;
      rawKeySet.add(k);
    }
    if (weekLabel && !rec.week && !rec.weekLabel) {
      rec.weekLabel = weekLabel;
      rawKeySet.add('weekLabel');
    }
    if (env.CTA && !rec.cta && !rec.x) {
      rec.cta = String(env.CTA);
      rawKeySet.add('cta');
    }
    rec[META_SYMBOL] = {
      extractionMethod: 'script_ast',
      sourceLocation,
    };
    records.push(rec);
  };

  for (const [varName, val] of Object.entries(env)) {
    if (Array.isArray(val)) {
      if (val.length === 0 || detailSourceArrays.has(val)) continue;

      val.forEach((item, idx) => {
        if (Array.isArray(item) && item.length >= 2) {
          // Tuple schedule row, e.g. [1, "R1"] or ["2026-12-01", "R1"]
          const refCell = item.find((c) => typeof c === 'string' && (tupleDetailIndex.has(c) || detailIndex.has(c)));
          if (refCell) {
            const otherCells = item.filter((c) => c !== refCell);
            const dateCandidate = otherCells.find(
              (c) => typeof c === 'number' || (typeof c === 'string' && (/^\d{1,2}$/.test(c.trim()) || /\d{4}-\d{2}-\d{2}/.test(c)))
            );
            const detailObj = tupleDetailIndex.get(refCell) || detailIndex.get(refCell) || {};
            const mergedObj = {
              ...detailObj,
              ...(dateCandidate !== undefined ? { date: String(dateCandidate) } : {}),
            };
            pushRawObject(mergedObj, weekById.get(refCell) || '', `js:${varName}[${idx}]`);
          } else if (item.length >= 3) {
            // Standalone tuple array row (no separate schedule array)
            const converted = convertTupleToObject(item);
            if (converted.title) {
              pushRawObject(converted, converted.id ? (weekById.get(converted.id) || '') : '', `js:${varName}[${idx}]`);
            }
          }
        } else if (item && typeof item === 'object' && Array.isArray(item.posts)) {
          const weekLabel = cleanText(item.h || item.week || '');
          const weekTheme = cleanText((item.p || item.theme || '').replace(/^theme\s*:\s*/i, ''));
          if (weekLabel) weeklyThemes.push({ week: weekLabel, theme: weekTheme, focus: '' });

          item.posts.forEach((p, pIdx) => {
            const loc = `js:${varName}[${idx}].posts[${pIdx}]`;
            if (p && typeof p === 'object') {
              pushRawObject(p, weekLabel, loc);
            } else if ((typeof p === 'string' || typeof p === 'number') && detailIndex.has(String(p))) {
              pushRawObject(detailIndex.get(String(p)), weekLabel, loc);
            } else if ((typeof p === 'string' || typeof p === 'number') && tupleDetailIndex.has(String(p))) {
              pushRawObject(tupleDetailIndex.get(String(p)), weekLabel, loc);
            }
          });
        } else if (
          item &&
          typeof item === 'object' &&
          looksLikePostObject(item)
        ) {
          pushRawObject(item, '', `js:${varName}[${idx}]`);
        }
      });
    } else if (val && typeof val === 'object') {
      // Handle day-keyed objects (e.g. postsByDay = { 6: [...], 14: [...] }), nested month->week->day->posts, or { posts: [...] }
      const objKeys = Object.keys(val);
      const hasCalendarContainerShape = objKeys.some(
        (k) =>
          isDayLikeKey(k) !== null ||
          isMonthLikeKey(k) !== null ||
          isWeekLikeKey(k) ||
          /^(?:posts|items|days|weeks|months|calendar|schedule|entries)$/i.test(k)
      );
      if (hasCalendarContainerShape) {
        extractPostsFromNestedValue(val, {}, records, rawKeySet, `js:${varName}`, 'script_ast');
      }
    }
  }

  // Detect optional year/month hints in JS variables
  let detectedYear = null;
  let detectedMonth = null;
  for (const [k, v] of Object.entries(env)) {
    if (/year/i.test(k) && typeof v === 'number' && v >= 2000 && v <= 2100) {
      detectedYear = v;
    } else if (/month/i.test(k) && typeof v === 'string' && MONTH_MAP[v.trim().toLowerCase()] !== undefined) {
      detectedMonth = MONTH_MAP[v.trim().toLowerCase()];
    }
  }

  const warnings = [];
  if (diagnostics.malformedScripts.length > 0) {
    warnings.push(`Skipped ${diagnostics.malformedScripts.length} malformed <script> block(s): ${diagnostics.malformedScripts[0]}`);
  }
  if (diagnostics.unsupportedExpressions.size > 0) {
    warnings.push(
      `Unsupported JavaScript expression(s) ignored safely without execution: ${Array.from(diagnostics.unsupportedExpressions).join(', ')}`
    );
  }

  if (records.length === 0) {
    return warnings.length > 0
      ? {
          strategy: 'script_ast',
          rawKeys: [],
          records: [],
          weeklyThemes,
          warnings,
          malformedScripts: diagnostics.malformedScripts,
          unsupportedExpressions: Array.from(diagnostics.unsupportedExpressions),
          detectedYear,
          detectedMonth,
        }
      : null;
  }
  return {
    strategy: 'script_ast',
    rawKeys: Array.from(rawKeySet),
    records,
    weeklyThemes,
    warnings,
    malformedScripts: diagnostics.malformedScripts,
    unsupportedExpressions: Array.from(diagnostics.unsupportedExpressions),
    detectedYear,
    detectedMonth,
  };
};

// ============================================================================
// AUTOMATIC FIELD MAPPING + PROFILE SIGNATURE
// ============================================================================

const SYNONYM_RULES = [
  { target: 'scheduledDate', re: /^(?:date|start\s*date|scheduled\s*date|publish(?:ing)?\s*date|post\s*date|go\s*live(?:\s*date)?|day|d)$/i },
  { target: 'scheduledEndDate', re: /^(?:end\s*date|ending\s*date|endDate|scheduled\s*end\s*date|to\s*date)$/i },
  { target: 'title', re: /^(?:title|topic|theme|subject|name|post\s*title|post\s*idea|creative\s*topic|content\s*plan|headline|hook\s*title)$/i },
  { target: 'contentFormat', re: /^(?:type|format|content\s*type|content\s*format|post\s*type|media\s*type|deliverable|f)$/i },
  { target: 'contentPillar', re: /^(?:pillar|content\s*pillar|contentPillar|content\s*goal|contentGoal|goal|category|cat|bucket|st|pl)$/i },
  { target: 'contentPillarSubtype', re: /^(?:target\s*audience|audience|tg|subtype|pillar\s*subtype|segment)$/i },
  { target: 'description', re: /^(?:concept|description|brief|summary|details|visual\s*concept|idea\s*description|why|rationale|g)$/i },
  { target: 'shotList', re: /^(?:shot\s*list|shotList|shots|visual\s*instructions?|visual\s*direction|visuals?|scenes?|slides?|b-?roll|slide\s*plan|v)$/i },
  { target: 'onScreenText', re: /^(?:on[-\s]*screen\s*text|onScreenText|text\s*overlay|screen\s*text|opening\s*line(?:\s*options)?|ost|hook|h)$/i },
  { target: 'cta', re: /^(?:cta|call\s*to\s*action|x)$/i },
  { target: 'platforms', re: /^(?:platform|platforms|target\s*platforms?|channel|channels|social\s*network|socialPlatform|network)$/i },
  { target: 'weekLabel', re: /^(?:week|week\s*label|weekLabel|week\s*no)$/i },
  { target: 'stage', re: /^(?:stage|workflow\s*stage)$/i },
  { target: 'status', re: /^(?:status|approval\s*status|post\s*status)$/i },
  { target: 'language', re: /^(?:lang|language|locale)$/i },
  { target: 'mediaReferences', re: /^(?:media|media\s*urls?|media\s*references?|image|video|asset|thumbnail)$/i },
  { target: 'notes', re: /^(?:notes?|remarks?|canvas|special|nt)$/i },
  { target: 'hashtags', re: /^(?:hashtags?|tags)$/i },
  { target: 'caption', re: /^(?:caption|copy|content\s*copy|post\s*copy|cap|caption\s*direction|content)$/i },
];

const suggestFieldMappings = (rawKeys = [], records = []) => {
  const mappings = {};
  const unrecognizedKeys = [];
  const lowerKeySet = new Set(rawKeys.map((k) => cleanText(k).toLowerCase()));

  const sampleValues = (key) =>
    records.slice(0, 10).map((r) => String(r[key] ?? '').trim()).filter(Boolean);

  for (const key of rawKeys) {
    const cleanKey = cleanText(key).replace(/[:*]/g, '');

    if (cleanKey === 't') {
      const vals = sampleValues(key);
      const looksLikeFormat = vals.length > 0 && vals.every((v) => /^(reel|static|carousel|story|video|image|text)$/i.test(v));
      mappings[key] = looksLikeFormat ? 'contentFormat' : 'title';
      continue;
    }
    if (cleanKey === 'n') {
      const vals = sampleValues(key);
      const allNumeric = vals.length > 0 && vals.every((v) => /^\d+$/.test(v));
      mappings[key] = allNumeric ? 'ignore' : 'title';
      continue;
    }
    if (cleanKey === 'c') {
      const hasGoalOrDesc = rawKeys.some((k) => /^(?:g|goal|description|concept)$/i.test(k));
      mappings[key] = hasGoalOrDesc ? 'caption' : 'description';
      continue;
    }
    if (/^formatlabel$/i.test(cleanKey)) {
      mappings[key] = lowerKeySet.has('format') ? 'ignore' : 'contentFormat';
      continue;
    }
    if (/^tag$/i.test(cleanKey)) {
      const vals = sampleValues(key);
      const hasHashtag = vals.some((v) => /#[a-zA-Z0-9_]+/.test(v));
      mappings[key] = hasHashtag ? 'hashtags' : 'contentPillar';
      continue;
    }
    if (/^(?:s|postId|id|no|sr|s\.no|#|month)$/i.test(cleanKey)) {
      mappings[key] = 'ignore';
      continue;
    }

    let matched = null;
    for (const rule of SYNONYM_RULES) {
      if (rule.re.test(cleanKey)) {
        matched = rule.target;
        break;
      }
    }

    if (!matched) {
      const lower = cleanKey.toLowerCase();
      if (lower.includes('date')) matched = 'scheduledDate';
      else if (lower.includes('title') || lower.includes('topic') || lower.includes('idea')) matched = 'title';
      else if (lower.includes('format') || lower.includes('type')) matched = 'contentFormat';
      else if (lower.includes('goal') || lower.includes('pillar')) matched = 'contentPillar';
      else if (lower.includes('audience')) matched = 'contentPillarSubtype';
      else if (lower.includes('shot') || lower.includes('visual')) matched = 'shotList';
      else if (lower.includes('screen') || lower.includes('overlay') || lower.includes('hook')) matched = 'onScreenText';
      else if (lower.includes('cta') || lower.includes('action')) matched = 'cta';
      else if (lower.includes('platform') || lower.includes('channel')) matched = 'platforms';
      else if (lower.includes('caption') || lower.includes('copy')) matched = 'caption';
      else if (lower.includes('hashtag')) matched = 'hashtags';
      else if (lower.includes('week')) matched = 'weekLabel';
      else if (lower.includes('note') || lower.includes('remark')) matched = 'notes';
      else if (lower.includes('desc') || lower.includes('concept') || lower.includes('brief')) matched = 'description';
    }

    if (matched) {
      mappings[key] = matched;
    } else {
      mappings[key] = 'unmapped';
      unrecognizedKeys.push(key);
    }
  }

  return { mappings, unrecognizedKeys };
};

const computeStructureSignature = (strategy, rawKeys = []) => {
  const normalized = [...rawKeys].map((k) => cleanText(k).toLowerCase()).sort().join('|');
  return crypto.createHash('sha256').update(`${strategy}::${normalized}`).digest('hex');
};

const applyMappingToRecords = (
  records = [],
  fieldMappings = {},
  { defaultYear = null, defaultMonth = null, defaultPlatforms = [], strategy = 'static_table' }
) => {
  return records.map((rec, index) => {
    const mapped = {};
    const unmappedFields = {};
    const originalSourceFields = {};
    const detectedFields = [];
    const unmappedFieldsList = [];

    for (const [rawKey, rawVal] of Object.entries(rec)) {
      const val = cleanText(rawVal);
      if (val) originalSourceFields[rawKey] = val;
      if (!val) continue;
      const target = fieldMappings[rawKey];
      if (!target || target === 'ignore' || target === 'unmapped') {
        if (target === 'unmapped') {
          unmappedFields[rawKey] = val;
          unmappedFieldsList.push(rawKey);
        }
        continue;
      }
      if (
        target !== 'mediaReferences' &&
        /^data:(?:video|image|audio|application)\/[^;]+;base64,/i.test(val)
      ) {
        continue;
      }
      detectedFields.push(rawKey);
      mapped[target] = mapped[target] ? `${mapped[target]}\n${val}` : val;
    }

    const rawDate = cleanText(mapped.scheduledDate || '');
    const titleCandidate = cleanText(mapped.title || '');
    const titleAsDate =
      !rawDate && titleCandidate
        ? parseFlexibleDate(titleCandidate, defaultYear, defaultMonth)
        : null;
    const effectiveRawDate = rawDate || (titleAsDate ? titleCandidate : '');
    const parsedDate = parseFlexibleDate(effectiveRawDate, defaultYear, defaultMonth);
    const parsedEndDate = parseFlexibleDate(mapped.scheduledEndDate || '', defaultYear, defaultMonth);
    const contentFormat = cleanText(mapped.contentFormat || '');
    const postType = normalizePostType(contentFormat);
    const rowPlatforms = normalizePlatforms(mapped.platforms || mapped.platform || '');
    const platforms = rowPlatforms.length > 0 ? rowPlatforms : defaultPlatforms;
    const caption = cleanText(mapped.caption || '');
    const hashtags = Array.from(
      new Set([...extractHashtags(mapped.hashtags || ''), ...extractHashtags(caption)])
    );
    const ctaRaw = cleanText(mapped.cta || '');
    const cta = /^none\.?$/i.test(ctaRaw) ? '' : ctaRaw;
    const language = cleanText(mapped.language || '');
    const status = cleanText(mapped.status || '');
    const stage = cleanText(mapped.stage || status || '');
    const mediaReferences = cleanText(mapped.mediaReferences || '')
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const meta = rec[META_SYMBOL] || {};
    const extractionMethod = meta.extractionMethod || strategy;
    const sourceLocation = meta.sourceLocation || `${strategy}#${index + 1}`;

    const mappedTitle = titleAsDate ? '' : titleCandidate;
    const missingFields = [];
    const validationWarnings = [];
    if (!mappedTitle) {
      missingFields.push('title');
      validationWarnings.push('Missing title');
    }
    if (!parsedDate) {
      missingFields.push('scheduledDate');
      if (effectiveRawDate && /^\d{1,2}$/.test(effectiveRawDate) && (defaultYear === null || defaultMonth === null)) {
        validationWarnings.push(`Month/year missing for day "${effectiveRawDate}"`);
      } else if (effectiveRawDate) {
        validationWarnings.push(`Invalid or unparsed date "${effectiveRawDate}"`);
      } else {
        validationWarnings.push('Missing scheduledDate');
      }
    }

    const hasRealTitle = Boolean(mappedTitle);
    const hasContent = Boolean(caption || mapped.description || mapped.onScreenText || mapped.shotList);
    const isEmptyRecord = !hasRealTitle && !effectiveRawDate && !hasContent;

    let confidenceScore = 0;
    if (hasRealTitle) confidenceScore += 25;
    if (parsedDate) confidenceScore += 25;
    else if (effectiveRawDate) confidenceScore += 10;
    if (contentFormat) confidenceScore += 15;
    if (hasContent) confidenceScore += 15;
    if (platforms.length > 0 || mapped.contentPillar) confidenceScore += 10;
    const totalNonEmptyKeys = detectedFields.length + unmappedFieldsList.length;
    if (totalNonEmptyKeys > 0) {
      confidenceScore += Math.round((detectedFields.length / totalNonEmptyKeys) * 10);
    }
    confidenceScore = Math.max(0, Math.min(100, confidenceScore));

    return {
      tempId: `import-${index + 1}`,
      title: mappedTitle || `Imported Post #${index + 1}`,
      scheduledDate: parsedDate,
      scheduledEndDate: parsedEndDate,
      rawDate: effectiveRawDate,
      postType,
      contentFormat,
      contentPillar: cleanText(mapped.contentPillar || ''),
      contentPillarSubtype: cleanText(mapped.contentPillarSubtype || ''),
      description: cleanText(mapped.description || ''),
      shotList: cleanText(mapped.shotList || ''),
      onScreenText: cleanText(mapped.onScreenText || ''),
      caption,
      hashtags,
      cta,
      platforms,
      weekLabel: cleanText(mapped.weekLabel || ''),
      stage,
      status,
      language,
      mediaReferences,
      notes: cleanText(mapped.notes || ''),
      unmappedFields,
      originalSourceFields,
      detectedFields,
      unmappedFieldsList,
      sourceLocation,
      extractionMethod,
      confidenceScore,
      validationWarnings,
      isDuplicate: false,
      isEmptyRecord,
      priority: 'medium',
      missingFields,
      needsReview: missingFields.length > 0,
    };
  });
};

// ============================================================================
// VALIDATION & SECTION-AWARE CHUNKING FOR AI FALLBACK
// ============================================================================

const validateExtractedCalendar = (extracted, savedFieldMappings, defaultContext) => {
  if (!extracted || !Array.isArray(extracted.records) || extracted.records.length === 0) {
    return false;
  }

  const autoMap = suggestFieldMappings(extracted.rawKeys || [], extracted.records);
  const effectiveMappings = savedFieldMappings
    ? { ...autoMap.mappings, ...savedFieldMappings }
    : autoMap.mappings;

  const mappedTargets = new Set(Object.values(effectiveMappings));
  const hasCoreField =
    mappedTargets.has('title') ||
    mappedTargets.has('caption') ||
    mappedTargets.has('description') ||
    mappedTargets.has('onScreenText');
  if (!hasCoreField) return false;

  const mappedPosts = applyMappingToRecords(
    extracted.records,
    effectiveMappings,
    { ...defaultContext, strategy: extracted.strategy || 'static_table' }
  );

  const validPostCount = mappedPosts.filter((p) => {
    const hasRealTitle = p.title && !/^Imported Post #\d+$/i.test(p.title);
    const hasPostSignal = Boolean(
      p.scheduledDate ||
        p.rawDate ||
        p.contentFormat ||
        p.description ||
        p.caption ||
        p.onScreenText ||
        p.contentPillar ||
        p.shotList ||
        p.cta ||
        (p.platforms && p.platforms.length > 0)
    );
    return hasRealTitle && hasPostSignal;
  }).length;

  return validPostCount >= 1 && validPostCount / mappedPosts.length >= 0.4;
};

const scoreExtractedCalendar = (extracted, savedFieldMappings, defaultContext) => {
  if (!validateExtractedCalendar(extracted, savedFieldMappings, defaultContext)) {
    return 0;
  }
  const autoMap = suggestFieldMappings(extracted.rawKeys || [], extracted.records);
  const effectiveMappings = savedFieldMappings
    ? { ...autoMap.mappings, ...savedFieldMappings }
    : autoMap.mappings;
  const mappedPosts = applyMappingToRecords(
    extracted.records,
    effectiveMappings,
    { ...defaultContext, strategy: extracted.strategy || 'static_table' }
  );
  let score = 0;
  for (const p of mappedPosts) {
    const hasRealTitle = Boolean(p.title && !/^Imported Post #\d+$/i.test(p.title));
    if (hasRealTitle && p.scheduledDate) score += 3;
    else if (hasRealTitle && p.rawDate) score += 2;
    else if (hasRealTitle) score += 1;
    if (p.caption || p.description) score += 0.5;
  }
  return score;
};

const stripEmbeddedBase64Media = (raw = '') =>
  String(raw || '').replace(
    /data:(?:video|image|audio|application)\/[^;"'\s)]+;base64,[A-Za-z0-9+/=]{100,}/gi,
    '[embedded-media-omitted]'
  );

const prepareAiChunks = (rawHtml = '', maxChunkSize = Number(process.env.AI_CHUNK_SIZE) || DEFAULT_CHUNK_SIZE) => {
  const $doc = cheerio.load(stripEmbeddedBase64Media(String(rawHtml || '')));

  const inlineScripts = [];
  $doc('script').each((idx, el) => {
    if ($doc(el).attr('src')) return;
    const code = ($doc(el).html() || '').trim();
    if (code.length > 30) {
      inlineScripts.push(`[Script Block #${idx + 1}]\n${code}`);
    }
  });

  // Remove non-content elements before extracting DOM sections
  $doc('script, style, noscript, iframe, svg, object, embed, link, meta, nav, footer').remove();

  const blocks = [];
  const sectionNodes = $doc('section, main > div[id], body > div[id], article').toArray();
  const topSections = sectionNodes.filter(
    (node) => !sectionNodes.some((other) => other !== node && $doc.contains(other, node))
  );

  if (topSections.length > 0) {
    for (const sec of topSections) {
      const $sec = $doc(sec);
      const id = $sec.attr('id') ? `#${$sec.attr('id')}` : '';
      const heading = cleanText($sec.find('h1, h2, h3').first().text());
      const headerTag = [id, heading].filter(Boolean).join(' - ');
      const text = cleanText($sec.text());
      if (text.length > 20) {
        blocks.push(headerTag ? `[Section: ${headerTag}]\n${text}` : text);
      }
    }
  } else {
    const bodyText = cleanText($doc('body').text());
    if (bodyText) blocks.push(`[Page Content]\n${bodyText}`);
  }

  for (const scriptBlock of inlineScripts) {
    blocks.push(scriptBlock);
  }

  if (blocks.length === 0) return [];

  const chunks = [];
  let current = '';

  for (const block of blocks) {
    if (block.length > maxChunkSize) {
      if (current.trim()) {
        chunks.push(current.trim());
        current = '';
      }
      // Split oversized block cleanly at line boundaries with controlled overlap
      let start = 0;
      const overlap = 500;
      while (start < block.length) {
        let end = Math.min(block.length, start + maxChunkSize);
        if (end < block.length) {
          const nl = block.lastIndexOf('\n', end);
          if (nl > start + Math.floor(maxChunkSize * 0.6)) end = nl;
        }
        chunks.push(block.slice(start, end).trim());
        if (end >= block.length) break;
        start = Math.max(start + 1, end - overlap);
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${block}` : block;
    if (candidate.length > maxChunkSize) {
      chunks.push(current.trim());
      current = block;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks;
};

// ============================================================================
// MAIN ADAPTIVE ENTRYPOINT
// ============================================================================

const parseSectionHint = (sectionHint = '') => {
  const raw = String(sectionHint || '').replace(/^#/, '').trim();
  if (!raw) return null;
  const normalized = raw.toLowerCase();
  const words = normalized.replace(/[-_]+/g, ' ').trim();
  const monthTokenMatch = words.match(/\b(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/i);
  const targetMonthIndex = monthTokenMatch ? MONTH_MAP[monthTokenMatch[1].toLowerCase()] : null;
  const yearTokenMatch = words.match(/\b(20\d{2})\b/);
  const targetYear = yearTokenMatch ? Number(yearTokenMatch[1]) : null;
  return { raw, normalized, words, targetMonthIndex, targetYear };
};

const resolveDomScopeForFragment = ($, hintInfo) => {
  if (!hintInfo) return { $scope: $, matchedLabel: null, scopedYear: null, scopedMonth: null };
  const { normalized, words } = hintInfo;

  let matchedEl = null;
  $('[id], [data-section], [data-month], [data-tab]').each((_, el) => {
    if (matchedEl) return;
    const $el = $(el);
    const attrs = [
      $el.attr('id'),
      $el.attr('data-section'),
      $el.attr('data-month'),
      $el.attr('data-tab'),
    ]
      .filter(Boolean)
      .map((s) => s.toLowerCase().trim());
    if (attrs.some((a) => a === normalized || a.includes(normalized))) {
      matchedEl = el;
    }
  });

  if (!matchedEl) {
    $('section, article, div').each((_, el) => {
      if (matchedEl) return;
      const $el = $(el);
      const heading = cleanText($el.children('h1, h2, h3, h4').first().text()).toLowerCase();
      if (heading && heading.includes(words)) {
        matchedEl = el;
      }
    });
  }

  if (!matchedEl) {
    return { $scope: $, matchedLabel: null, scopedYear: null, scopedMonth: null };
  }

  const scopedHtml = $.html(matchedEl);
  const $scope = cheerio.load(scopedHtml);
  const headingText = cleanText($scope('h1, h2, h3, h4').first().text());
  const yMatch = headingText.match(/\b(20\d{2})\b/);
  const mMatch = headingText.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/i);

  return {
    $scope,
    matchedLabel: headingText || hintInfo.raw,
    scopedYear: yMatch ? Number(yMatch[1]) : null,
    scopedMonth: mMatch ? MONTH_MAP[mMatch[1].toLowerCase()] : null,
  };
};

const parseHtmlContentCalendar = async (
  htmlBufferOrString,
  fileName = 'calendar.html',
  options = {}
) => {
  const rawHtml = Buffer.isBuffer(htmlBufferOrString)
    ? htmlBufferOrString.toString('utf8')
    : String(htmlBufferOrString || '');

  const hintInfo = parseSectionHint(options.sectionHint || '');
  const hashInput = hintInfo ? `${hintInfo.normalized}::${rawHtml}` : rawHtml;
  const fileHash = crypto.createHash('sha256').update(hashInput).digest('hex');
  const sanitizedHtml = sanitizeHtmlForDom(rawHtml);
  const $ = cheerio.load(sanitizedHtml);

  const plan = extractMetadataWithCheerio($);
  const domScope = resolveDomScopeForFragment($, hintInfo);
  const $targetDom = domScope.$scope;

  const dateSourceText = [
    domScope.matchedLabel,
    plan.dateRange,
    plan.campaignName,
    $('title').first().text(),
    $('h1, h2').first().text(),
  ].filter(Boolean).join(' ');
  const yearMatch = dateSourceText.match(/\b(20\d{2})\b/);
  let defaultYear = domScope.scopedYear ?? hintInfo?.targetYear ?? (yearMatch ? Number(yearMatch[1]) : null);
  const monthMatch = dateSourceText.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/i);
  let defaultMonth =
    domScope.scopedMonth ??
    hintInfo?.targetMonthIndex ??
    (monthMatch ? MONTH_MAP[monthMatch[1].toLowerCase()] : null);
  const defaultPlatforms = normalizePlatforms(`${$('title').first().text()} ${$('header').first().text()}`);
  let validationContext = { defaultYear, defaultMonth, defaultPlatforms };

  let extracted = null;
  const strategyDiagnosticsWarnings = [];

  const tableResult = extractTableRecordsWithCheerio($targetDom);
  if (validateExtractedCalendar(tableResult, options.savedFieldMappings, validationContext)) {
    extracted = tableResult;
  } else if ($targetDom !== $) {
    const fullTableResult = extractTableRecordsWithCheerio($);
    if (validateExtractedCalendar(fullTableResult, options.savedFieldMappings, validationContext)) {
      extracted = fullTableResult;
    }
  }

  if (!extracted) {
    const jsonResult = extractEmbeddedJsonRecords(rawHtml);
    if (jsonResult?.warnings?.length) strategyDiagnosticsWarnings.push(...jsonResult.warnings);
    if (validateExtractedCalendar(jsonResult, options.savedFieldMappings, validationContext)) {
      extracted = jsonResult;
    }
  }

  // Always check JS AST when either no table/JSON was found OR when a page has both
  // a small/partial static table and a richer JS-generated calendar dataset.
  const scriptResult = extractScriptRecordsWithAcorn(rawHtml);
  if (scriptResult?.warnings?.length && !extracted) {
    strategyDiagnosticsWarnings.push(...scriptResult.warnings);
  }
  if (scriptResult) {
    const scriptCtx = {
      defaultYear: defaultYear ?? scriptResult.detectedYear ?? null,
      defaultMonth: defaultMonth ?? scriptResult.detectedMonth ?? null,
      defaultPlatforms,
    };
    const scriptScore = scoreExtractedCalendar(
      scriptResult,
      options.savedFieldMappings,
      scriptCtx
    );
    const currentScore = extracted
      ? scoreExtractedCalendar(extracted, options.savedFieldMappings, validationContext)
      : 0;

    if (scriptScore > currentScore) {
      if (defaultYear === null && scriptResult.detectedYear !== null) defaultYear = scriptResult.detectedYear;
      if (defaultMonth === null && scriptResult.detectedMonth !== null) defaultMonth = scriptResult.detectedMonth;
      validationContext = { defaultYear, defaultMonth, defaultPlatforms };
      extracted = scriptResult;
      if (scriptResult.warnings?.length) {
        strategyDiagnosticsWarnings.push(...scriptResult.warnings);
      }
      if (plan.weeklyThemes.length === 0 && scriptResult.weeklyThemes?.length > 0) {
        plan.weeklyThemes = scriptResult.weeklyThemes;
      }
    }
  }

  if (!extracted) {
    const cardResult = extractCardRecordsWithCheerio($targetDom);
    if (validateExtractedCalendar(cardResult, options.savedFieldMappings, validationContext)) {
      extracted = cardResult;
    } else if ($targetDom !== $) {
      const fullCardResult = extractCardRecordsWithCheerio($);
      if (validateExtractedCalendar(fullCardResult, options.savedFieldMappings, validationContext)) {
        extracted = fullCardResult;
      }
    }
  }

  let aiInfo = { used: false, configured: false, error: null, chunksProcessed: 0, warnings: [] };
  const aiRuntimeConfig = options.aiRuntimeConfig || null;
  const aiEnabledInSettings = aiRuntimeConfig ? aiRuntimeConfig.aiEnabled !== false : true;
  const autoFallbackInSettings = aiRuntimeConfig
    ? aiRuntimeConfig.autoFallbackEnabled !== false
    : true;
  const hasAgencyAiKey = Boolean(
    aiRuntimeConfig &&
      Object.values(aiRuntimeConfig.providersById || {}).some((p) => p?.isActive && p?.apiKey)
  );
  const isAiConfigured =
    hasAgencyAiKey ||
    Boolean(
      process.env.GEMINI_API_KEY ||
        process.env.Gemini_API_Key ||
        process.env.OPENAI_API_KEY ||
        process.env.OpenAI_API_Key ||
        process.env.ANTHROPIC_API_KEY
    );

  let shouldRunAi = Boolean(options.forceAi) || (!extracted && autoFallbackInSettings);
  if (
    !shouldRunAi &&
    extracted &&
    autoFallbackInSettings &&
    isAiConfigured &&
    !options.savedFieldMappings
  ) {
    const preAutoMap = suggestFieldMappings(extracted.rawKeys || [], extracted.records || []);
    const preMapped = applyMappingToRecords(extracted.records || [], preAutoMap.mappings, {
      ...validationContext,
      strategy: extracted.strategy,
    }).filter((p) => !p.isEmptyRecord);
    if (preMapped.length > 0) {
      const preNeedsReview = preMapped.filter((p) => p.needsReview).length;
      const preMappedOk = preMapped.length - preNeedsReview;
      const hasEmbeddedMediaBlob = (extracted.records || []).some((rec) =>
        Object.values(rec || {}).some((v) =>
          /^data:(?:video|image|audio)\/[^;]+;base64,/i.test(String(v || '').trim())
        )
      );
      if (
        preMappedOk === 0 ||
        preNeedsReview / preMapped.length >= 0.6 ||
        hasEmbeddedMediaBlob
      ) {
        shouldRunAi = true;
      }
    }
  }

  if (shouldRunAi && aiEnabledInSettings) {
    const chunks = prepareAiChunks(rawHtml);
    const aiRes = await extractCalendarWithAI(
      chunks.length > 0 ? chunks : cleanText($('body').text()),
      { aiRuntimeConfig, agencyId: options.agencyId }
    );
    aiInfo = {
      used: aiRes.used,
      configured: aiRes.configured,
      error: aiRes.error,
      chunksProcessed: aiRes.chunksProcessed || 0,
      warnings: aiRes.warnings || [],
    };
    if (aiRes.records.length > 0) {
      const keySet = new Set();
      for (const rec of aiRes.records) {
        Object.keys(rec).forEach((k) => keySet.add(k));
      }
      const aiCandidate = {
        strategy: 'ai_fallback',
        rawKeys: Array.from(keySet),
        records: aiRes.records,
      };
      if (!extracted || options.forceAi) {
        extracted = aiCandidate;
      } else {
        const aiScore = scoreExtractedCalendar(aiCandidate, null, validationContext);
        const curScore = scoreExtractedCalendar(extracted, options.savedFieldMappings, validationContext);
        if (aiScore >= curScore || aiRes.records.length > 0) {
          extracted = aiCandidate;
        }
      }
      if (aiRes.plan) {
        if (!plan.brandName && aiRes.plan.brandName) plan.brandName = aiRes.plan.brandName;
        if (!plan.campaignName && aiRes.plan.campaignName) plan.campaignName = aiRes.plan.campaignName;
        if (!plan.dateRange && aiRes.plan.dateRange) plan.dateRange = aiRes.plan.dateRange;
        if (!plan.strategyGoals && aiRes.plan.strategyGoals) plan.strategyGoals = aiRes.plan.strategyGoals;
      }
    }
  }

  const strategy = extracted
    ? extracted.strategy
    : aiInfo.used
      ? 'ai_fallback'
      : 'static_table';
  const rawKeys = extracted ? extracted.rawKeys : [];
  const rawRecords = extracted ? extracted.records : [];
  const structureSignature = computeStructureSignature(strategy, rawKeys);

  const autoMap = suggestFieldMappings(rawKeys, rawRecords);
  const effectiveMappings = options.savedFieldMappings
    ? { ...autoMap.mappings, ...options.savedFieldMappings }
    : autoMap.mappings;

  const unrecognizedKeys = rawKeys.filter(
    (k) => !effectiveMappings[k] || effectiveMappings[k] === 'unmapped'
  );

  let mappedAll = applyMappingToRecords(rawRecords, effectiveMappings, {
    ...validationContext,
    strategy,
  });

  let sectionFilterApplied = null;
  if (hintInfo && mappedAll.length > 0) {
    const bySourceOrField = mappedAll.filter((post) => {
      const hay = [
        post.sourceLocation,
        post.weekLabel,
        post.rawDate,
        ...Object.values(post.originalSourceFields || {}),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(hintInfo.normalized) || hay.includes(hintInfo.words);
    });

    const byTargetMonth =
      hintInfo.targetMonthIndex !== null
        ? mappedAll.filter((post) => {
            if (!post.scheduledDate) return false;
            const m = Number(post.scheduledDate.slice(5, 7)) - 1;
            return m === hintInfo.targetMonthIndex;
          })
        : [];

    const matchedSubset = byTargetMonth.length > 0 ? byTargetMonth : bySourceOrField;
    if (matchedSubset.length > 0 && matchedSubset.length < mappedAll.length) {
      sectionFilterApplied = `Filtered to section #${hintInfo.raw}: selected ${matchedSubset.length} of ${mappedAll.length} posts.`;
      mappedAll = matchedSubset;
    }
  }

  const skippedRecords = [];
  const posts = [];
  const seenSignatures = new Set();
  let duplicateCount = 0;

  for (const post of mappedAll) {
    if (post.isEmptyRecord) {
      skippedRecords.push({
        tempId: post.tempId,
        reason: 'Empty record (no title, date, or content)',
        sourceLocation: post.sourceLocation,
        originalSourceFields: post.originalSourceFields,
      });
      continue;
    }

    const dupKey = [
      cleanText(post.title).toLowerCase(),
      post.scheduledDate || post.rawDate || '',
      cleanText(post.contentFormat).toLowerCase(),
      cleanText(post.caption || post.onScreenText || post.description).toLowerCase().slice(0, 80),
    ].join('|');

    if (seenSignatures.has(dupKey)) {
      post.isDuplicate = true;
      post.validationWarnings.push('Duplicate record detected in file');
      duplicateCount += 1;
    } else {
      seenSignatures.add(dupKey);
    }

    posts.push(post);
  }

  const isLikelyDynamicSpa =
    rawRecords.length === 0 &&
    (/<div\s+id=["'](?:root|__next|app)["'][^>]*>\s*<\/div>/i.test(rawHtml) ||
      (cleanText($('body').text()).length < 150 && /<script\b[^>]*src=/i.test(rawHtml)));

  const warnings = [...strategyDiagnosticsWarnings];
  if (sectionFilterApplied) {
    warnings.push(sectionFilterApplied);
  }
  if (rawRecords.length === 0) {
    if (isLikelyDynamicSpa) {
      warnings.push(
        'This webpage appears to render content dynamically in the browser (SPA shell) and no static or embedded calendar data was found in the initial HTML.'
      );
    } else {
      warnings.push(
        aiInfo.error
          ? `No structured posts detected. ${aiInfo.error}`
          : 'No structured posts could be automatically detected in this HTML file.'
      );
    }
  }
  if (Array.isArray(aiInfo.warnings) && aiInfo.warnings.length > 0) {
    warnings.push(...aiInfo.warnings);
  }
  if (unrecognizedKeys.length > 0) {
    warnings.push(
      `Unrecognized column(s)/key(s) detected: ${unrecognizedKeys.join(', ')}. You can map them manually below and save as a reusable profile.`
    );
  }
  if ((defaultYear === null || defaultMonth === null) && posts.some((p) => !p.scheduledDate && p.rawDate)) {
    warnings.push(
      'Month or year could not be reliably determined from the document. Dates without an explicit month/year were flagged for manual review instead of guessing.'
    );
  }
  if (duplicateCount > 0) {
    warnings.push(`${duplicateCount} duplicate post(s) detected in the imported file. Review or exclude duplicates before confirming.`);
  }
  if (skippedRecords.length > 0) {
    warnings.push(`${skippedRecords.length} empty record(s) were separated into the skipped records list.`);
  }

  const contentTypeBreakdown = {};
  const derivedPillars = new Set(plan.contentPillars);
  const validDates = [];

  for (const p of posts) {
    const typeKey = p.contentFormat || p.postType || 'unknown';
    contentTypeBreakdown[typeKey] = (contentTypeBreakdown[typeKey] || 0) + 1;
    if (p.contentPillar) derivedPillars.add(p.contentPillar);
    if (p.scheduledDate) validDates.push(p.scheduledDate);
  }

  plan.contentPillars = Array.from(derivedPillars);
  if (!plan.dateRange && validDates.length > 0) {
    validDates.sort();
    plan.dateRange = validDates.length === 1 ? validDates[0] : `${validDates[0]} to ${validDates[validDates.length - 1]}`;
  }
  if (plan.contentMix.length === 0 && Object.keys(contentTypeBreakdown).length > 0) {
    plan.contentMix = Object.entries(contentTypeBreakdown).map(([k, v]) => `${k} (${v})`);
  }

  const postsNeedingReview = posts.filter((p) => p.needsReview).length;
  if (postsNeedingReview > 0) {
    warnings.push(`${postsNeedingReview} post(s) have missing title or date and need review.`);
  }
  if (!plan.brandName) {
    warnings.push('Company/brand name was not found in the HTML header. Please select the target client.');
  }

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  return {
    fileName,
    fileHash,
    strategy,
    structureSignature,
    rawKeys,
    rawRecords,
    fieldMappings: effectiveMappings,
    unrecognizedKeys,
    canonicalFields: CANONICAL_FIELDS,
    aiFallback: aiInfo,
    plan,
    detectedYear: defaultYear,
    detectedMonth: defaultMonth !== null ? monthNames[defaultMonth] : null,
    detectedMonthIndex: defaultMonth,
    monthYearDetected: defaultYear !== null && defaultMonth !== null,
    totalPosts: posts.length,
    mappedPostsCount: posts.length - postsNeedingReview,
    postsNeedingReview,
    duplicateCount,
    skippedRecords,
    contentTypeBreakdown,
    posts,
    warnings,
  };
};

module.exports = {
  parseHtmlContentCalendar,
  parseFlexibleDate,
  normalizePostType,
  normalizePlatforms,
  suggestFieldMappings,
  applyMappingToRecords,
  computeStructureSignature,
  prepareAiChunks,
  validateExtractedCalendar,
  extractEmbeddedJsonRecords,
  extractScriptRecordsWithAcorn,
};
