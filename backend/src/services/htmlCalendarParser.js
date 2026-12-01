const crypto = require('crypto');

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const STRIP_CONTENT_TAGS = new Set(['script', 'style', 'noscript', 'iframe', 'svg', 'object', 'embed']);

const VALID_PLATFORMS = ['instagram', 'facebook', 'linkedin', 'twitter', 'pinterest', 'youtube'];

const HTML_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&ndash;': '–',
  '&mdash;': '—',
  '&bull;': '•',
  '&hellip;': '...',
  '&rsquo;': "'",
  '&lsquo;': "'",
  '&rdquo;': '"',
  '&ldquo;': '"',
};

const decodeEntities = (str = '') =>
  String(str)
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&[a-z0-9#]+;/gi, (entity) => HTML_ENTITIES[entity.toLowerCase()] ?? entity);

const cleanText = (str = '') =>
  decodeEntities(String(str))
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/**
 * Strip dangerous tags, comments, and inline event handlers before parsing.
 */
const sanitizeHtml = (rawHtml = '') => {
  let html = String(rawHtml || '');
  html = html.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of STRIP_CONTENT_TAGS) {
    const re = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    html = html.replace(re, ' ');
    const selfRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    html = html.replace(selfRe, ' ');
  }
  return html;
};

const parseAttributes = (attrStr = '') => {
  const attrs = {};
  const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRe.exec(attrStr)) !== null) {
    const key = match[1].toLowerCase();
    if (key.startsWith('on')) continue; // strip event handlers
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeEntities(val);
  }
  return attrs;
};

/**
 * Lightweight zero-dependency HTML-to-tree parser.
 */
const parseHtmlToTree = (rawHtml) => {
  const html = sanitizeHtml(rawHtml);
  const root = { type: 'element', tag: 'root', attrs: {}, children: [], parent: null };
  let current = root;

  const tokenRe = /<\/?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let match;

  while ((match = tokenRe.exec(html)) !== null) {
    if (match[3] !== undefined) {
      const text = match[3];
      if (text) {
        current.children.push({ type: 'text', text });
      }
      continue;
    }

    const fullTag = match[0];
    const tag = match[1].toLowerCase();
    const attrStr = match[2] || '';
    const isClosing = fullTag.startsWith('</');
    const isSelfClosing = fullTag.endsWith('/>') || VOID_TAGS.has(tag);

    if (isClosing) {
      let ptr = current;
      while (ptr && ptr !== root && ptr.tag !== tag) {
        ptr = ptr.parent;
      }
      if (ptr && ptr.tag === tag && ptr.parent) {
        current = ptr.parent;
      }
    } else {
      const node = {
        type: 'element',
        tag,
        attrs: parseAttributes(attrStr),
        children: [],
        parent: current,
      };
      current.children.push(node);
      if (!isSelfClosing) {
        current = node;
      }
    }
  }

  return root;
};

const getNodeText = (node, preserveBreaks = false) => {
  if (!node) return '';
  if (node.type === 'text') return node.text;
  if (node.tag === 'br') return '\n';

  const blockTags = new Set(['p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote']);
  const parts = [];
  for (const child of node.children || []) {
    parts.push(getNodeText(child, preserveBreaks));
  }
  let joined = parts.join(preserveBreaks && blockTags.has(node.tag) ? '\n' : ' ');
  if (preserveBreaks && blockTags.has(node.tag)) {
    joined = `${joined}\n`;
  }
  return cleanText(joined);
};

const findAll = (node, predicate, results = []) => {
  if (!node || node.type !== 'element') return results;
  if (predicate(node)) results.push(node);
  for (const child of node.children || []) {
    findAll(child, predicate, results);
  }
  return results;
};

const findFirst = (node, predicate) => {
  if (!node || node.type !== 'element') return null;
  if (predicate(node)) return node;
  for (const child of node.children || []) {
    const found = findFirst(child, predicate);
    if (found) return found;
  }
  return null;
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
  return Array.from(new Set(found.filter((p) => VALID_PLATFORMS.includes(p))));
};

const extractHashtags = (raw = '') => {
  const matches = String(raw).match(/#[a-zA-Z0-9_]+/g) || [];
  return Array.from(new Set(matches));
};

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

const parseFlexibleDate = (
  raw = '',
  defaultYear = new Date().getUTCFullYear(),
  defaultMonth = null
) => {
  const str = String(raw || '').trim();
  if (!str) return null;

  // Pure day-of-month number (e.g. "2", "14", "28") when defaultMonth is known
  if (/^\d{1,2}$/.test(str) && defaultMonth !== null) {
    const day = Number(str);
    if (day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(defaultYear, defaultMonth, day));
      if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
  }

  // ISO YYYY-MM-DD
  const isoMatch = str.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const d = new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }

  // DD/MM/YYYY or DD-MM-YYYY or MM/DD/YYYY
  const slashMatch = str.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (slashMatch) {
    let a = Number(slashMatch[1]);
    let b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    let month, day;
    if (a > 12) {
      day = a;
      month = b - 1;
    } else if (b > 12) {
      month = a - 1;
      day = b;
    } else {
      // Default DD/MM/YYYY
      day = a;
      month = b - 1;
    }
    const d = new Date(Date.UTC(y, month, day));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }

  // "Month DD, YYYY" or "Month DD"
  const mdyMatch = str.match(/\b([a-zA-Z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/);
  if (mdyMatch && MONTH_MAP[mdyMatch[1].toLowerCase()] !== undefined) {
    const month = MONTH_MAP[mdyMatch[1].toLowerCase()];
    const day = Number(mdyMatch[2]);
    const year = mdyMatch[3] ? Number(mdyMatch[3]) : defaultYear;
    const d = new Date(Date.UTC(year, month, day));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }

  // "DD Month YYYY" or "DD Month"
  const dmyMatch = str.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]+)(?:,?\s*(\d{4}))?\b/);
  if (dmyMatch && MONTH_MAP[dmyMatch[2].toLowerCase()] !== undefined) {
    const day = Number(dmyMatch[1]);
    const month = MONTH_MAP[dmyMatch[2].toLowerCase()];
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : defaultYear;
    const d = new Date(Date.UTC(year, month, day));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }

  return null;
};

const HEADER_FIELD_MAP = [
  { field: 'scheduledDate', re: /^(date|scheduled\s*date|publish\s*date|post\s*date|day|go\s*live)$/i },
  { field: 'title', re: /^(title|topic|post\s*title|subject|headline|idea|hook|theme)$/i },
  { field: 'contentFormat', re: /^(type|format|content\s*type|content\s*format|post\s*type|media\s*type)$/i },
  { field: 'contentPillar', re: /^(pillar|content\s*pillar|category|bucket)$/i },
  { field: 'description', re: /^(concept|description|brief|summary|details|visual\s*concept|idea\s*description)$/i },
  { field: 'shotList', re: /^(shot\s*list|visual\s*instructions?|visuals?|scenes?|b-?roll|production\s*notes?)$/i },
  { field: 'onScreenText', re: /^(on[-\s]*screen\s*text|text\s*overlay|screen\s*text|hook\s*text|overlay)$/i },
  { field: 'caption', re: /^(caption|copy|post\s*copy|body|text)$/i },
  { field: 'hashtags', re: /^(hashtags?|tags?)$/i },
  { field: 'cta', re: /^(cta|call\s*to\s*action)$/i },
  { field: 'platform', re: /^(platform|platforms|channel|channels|network)$/i },
  { field: 'weekLabel', re: /^(week|week\s*label)$/i },
  { field: 'priority', re: /^(priority|urgency)$/i },
];

const mapHeaderToField = (headerText = '') => {
  const clean = cleanText(headerText).replace(/[:*]/g, '').trim();
  for (const entry of HEADER_FIELD_MAP) {
    if (entry.re.test(clean)) return entry.field;
  }
  // Fuzzy fallback
  const lower = clean.toLowerCase();
  if (lower.includes('date') || lower.includes('day')) return 'scheduledDate';
  if (lower.includes('title') || lower.includes('topic')) return 'title';
  if (lower.includes('type') || lower.includes('format')) return 'contentFormat';
  if (lower.includes('pillar')) return 'contentPillar';
  if (lower.includes('shot') || lower.includes('visual')) return 'shotList';
  if (lower.includes('screen') || lower.includes('overlay')) return 'onScreenText';
  if (lower.includes('caption') || lower.includes('copy')) return 'caption';
  if (lower.includes('hashtag')) return 'hashtags';
  if (lower.includes('cta') || lower.includes('call to action')) return 'cta';
  if (lower.includes('platform') || lower.includes('channel')) return 'platform';
  if (lower.includes('concept') || lower.includes('desc')) return 'description';
  return null;
};

const findPrecedingWeekHeading = (tableNode) => {
  if (!tableNode || !tableNode.parent) return '';
  const siblings = tableNode.parent.children || [];
  const idx = siblings.indexOf(tableNode);
  for (let i = idx - 1; i >= 0; i--) {
    const sib = siblings[i];
    if (sib.type === 'element' && /^h[1-6]$/.test(sib.tag)) {
      const txt = getNodeText(sib);
      if (/week\s*\d+/i.test(txt)) return txt;
      return '';
    }
  }
  return '';
};

const extractPostsFromTables = (root) => {
  const tables = findAll(root, (n) => n.tag === 'table');
  const posts = [];

  for (const table of tables) {
    const rows = findAll(table, (n) => n.tag === 'tr');
    if (rows.length < 2) continue;

    // Determine header row
    const firstRowCells = findAll(rows[0], (n) => n.tag === 'th' || n.tag === 'td');
    const colMap = firstRowCells.map((cell) => mapHeaderToField(getNodeText(cell)));
    const mappedCount = colMap.filter(Boolean).length;

    // Skip key-value metadata tables (2 columns where first column isn't a post header)
    if (mappedCount < 2) continue;

    const weekHeading = findPrecedingWeekHeading(table);

    for (let r = 1; r < rows.length; r++) {
      const cells = findAll(rows[r], (n) => n.tag === 'td' || n.tag === 'th');
      if (cells.length === 0) continue;

      const rawObj = {};
      cells.forEach((cell, idx) => {
        const field = colMap[idx];
        if (field) {
          rawObj[field] = getNodeText(cell, true);
        }
      });

      // Must have at least a title, caption, or date
      if (!rawObj.title && !rawObj.caption && !rawObj.scheduledDate && !rawObj.description) {
        continue;
      }

      if (!rawObj.weekLabel && weekHeading) {
        rawObj.weekLabel = weekHeading;
      }

      posts.push(rawObj);
    }
  }

  return posts;
};

const LABEL_PATTERNS = [
  { field: 'scheduledDate', re: /^(?:date|scheduled\s*date|publish\s*date|go\s*live|day)\s*[:\-–]\s*(.+)$/i },
  { field: 'title', re: /^(?:title|topic|post\s*title|subject|headline|hook)\s*[:\-–]\s*(.+)$/i },
  { field: 'contentFormat', re: /^(?:type|format|content\s*type|content\s*format|post\s*type)\s*[:\-–]\s*(.+)$/i },
  { field: 'contentPillar', re: /^(?:pillar|content\s*pillar|category)\s*[:\-–]\s*(.+)$/i },
  { field: 'description', re: /^(?:concept|description|brief|summary|visual\s*concept)\s*[:\-–]\s*(.+)$/i },
  { field: 'shotList', re: /^(?:shot\s*list|visual\s*instructions?|scenes?|b-?roll)\s*[:\-–]\s*(.+)$/i },
  { field: 'onScreenText', re: /^(?:on[-\s]*screen\s*text|text\s*overlay|screen\s*text)\s*[:\-–]\s*(.+)$/i },
  { field: 'caption', re: /^(?:caption|copy|post\s*copy)\s*[:\-–]\s*(.+)$/i },
  { field: 'hashtags', re: /^(?:hashtags?|tags?)\s*[:\-–]\s*(.+)$/i },
  { field: 'cta', re: /^(?:cta|call\s*to\s*action)\s*[:\-–]\s*(.+)$/i },
  { field: 'platform', re: /^(?:platform|platforms|channel|channels)\s*[:\-–]\s*(.+)$/i },
  { field: 'priority', re: /^(?:priority|urgency)\s*[:\-–]\s*(.+)$/i },
];

const parseLabeledBlockText = (text = '') => {
  const lines = String(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const rawObj = {};
  let currentField = null;

  for (const line of lines) {
    let matched = false;
    for (const pat of LABEL_PATTERNS) {
      const m = line.match(pat.re);
      if (m) {
        currentField = pat.field;
        rawObj[currentField] = rawObj[currentField]
          ? `${rawObj[currentField]}\n${m[1].trim()}`
          : m[1].trim();
        matched = true;
        break;
      }
    }
    if (!matched && currentField) {
      rawObj[currentField] = `${rawObj[currentField]}\n${line}`;
    }
  }

  return rawObj;
};

const extractPostsFromCards = (root) => {
  const candidates = findAll(root, (n) => {
    if (!['article', 'section', 'div', 'li'].includes(n.tag)) return false;
    // Avoid huge outer wrappers that contain many nested tables/articles
    const nestedPosts = findAll(n, (c) => c !== n && (c.tag === 'article' || Boolean(c.attrs['data-date'])));
    if (nestedPosts.length > 1) return false;

    const text = getNodeText(n, true);
    if (text.length < 25 || text.length > 5000) return false;

    let labelHits = 0;
    if (/(?:caption|copy)\s*:/i.test(text)) labelHits++;
    if (/(?:shot\s*list|visual\s*instructions?)\s*:/i.test(text)) labelHits++;
    if (/(?:cta|call\s*to\s*action)\s*:/i.test(text)) labelHits++;
    if (/(?:hashtags?)\s*:/i.test(text)) labelHits++;
    if (/(?:pillar|format|type|platform)\s*:/i.test(text)) labelHits++;
    if (/(?:date|day)\s*:/i.test(text) || n.attrs['data-date']) labelHits++;

    return labelHits >= 2;
  });

  // Deduplicate nested candidates (keep innermost)
  const innermost = candidates.filter(
    (node) => !candidates.some((other) => other !== node && findFirst(node, (c) => c === other))
  );

  const posts = [];
  for (const node of innermost) {
    const text = getNodeText(node, true);
    const rawObj = parseLabeledBlockText(text);

    if (node.attrs['data-date'] && !rawObj.scheduledDate) {
      rawObj.scheduledDate = node.attrs['data-date'];
    }
    if (!rawObj.title) {
      const heading = findFirst(node, (c) => /^h[2-6]$/.test(c.tag) || c.tag === 'strong');
      if (heading) {
        const hText = getNodeText(heading);
        if (hText && !/:$/.test(hText)) rawObj.title = hText;
      }
    }
    if (rawObj.title || rawObj.caption || rawObj.scheduledDate) {
      posts.push(rawObj);
    }
  }

  return posts;
};

const extractPlanMetadata = (root) => {
  const titleNode = findFirst(root, (n) => n.tag === 'h1') || findFirst(root, (n) => n.tag === 'title');
  const fullText = getNodeText(root, true);
  const lines = fullText.split('\n').map((l) => l.trim()).filter(Boolean);

  const plan = {
    brandName: '',
    campaignName: titleNode ? getNodeText(titleNode) : '',
    dateRange: '',
    strategyGoals: '',
    contentMix: [],
    weeklyThemes: [],
    contentPillars: [],
    keyDates: [],
    postingFrequency: '',
  };

  const metaPatterns = [
    { key: 'brandName', re: /^(?:brand|client|company)(?:\s*name)?\s*[:\-–]\s*(.+)$/i },
    { key: 'campaignName', re: /^(?:campaign|plan|calendar)(?:\s*name|\s*title)?\s*[:\-–]\s*(.+)$/i },
    { key: 'dateRange', re: /^(?:date\s*range|period|timeline|duration|month)\s*[:\-–]\s*(.+)$/i },
    { key: 'strategyGoals', re: /^(?:goals?|objectives?|strategy|content\s*strategy|campaign\s*goal)\s*[:\-–]\s*(.+)$/i },
    { key: 'postingFrequency', re: /^(?:posting\s*frequency|frequency|cadence|schedule)\s*[:\-–]\s*(.+)$/i },
  ];

  for (const line of lines) {
    for (const mp of metaPatterns) {
      const m = line.match(mp.re);
      if (m && !plan[mp.key]) {
        plan[mp.key] = m[1].trim();
      }
    }

    const mixMatch = line.match(/^(?:content\s*mix|format\s*mix)\s*[:\-–]\s*(.+)$/i);
    if (mixMatch && plan.contentMix.length === 0) {
      plan.contentMix = mixMatch[1].split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
    }

    const pillarMatch = line.match(/^(?:content\s*pillars?|pillars?)\s*[:\-–]\s*(.+)$/i);
    if (pillarMatch && plan.contentPillars.length === 0) {
      plan.contentPillars = pillarMatch[1].split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
    }

    const weekMatch = line.match(/^(week\s*\d+)\s*[:\-–]\s*(.+)$/i);
    if (weekMatch) {
      const exists = plan.weeklyThemes.some((w) => w.week.toLowerCase() === weekMatch[1].toLowerCase());
      if (!exists) {
        plan.weeklyThemes.push({ week: weekMatch[1], theme: weekMatch[2].trim(), focus: '' });
      }
    }

    const keyDateMatch = line.match(/^(?:key\s*date|milestone|launch)\s*[:\-–]\s*(.+)$/i);
    if (keyDateMatch) {
      const parsed = parseFlexibleDate(keyDateMatch[1]);
      plan.keyDates.push({ date: parsed || '', label: keyDateMatch[1].trim() });
    }
  }

  // Also check 2-column metadata tables
  const tables = findAll(root, (n) => n.tag === 'table');
  for (const table of tables) {
    const rows = findAll(table, (n) => n.tag === 'tr');
    for (const row of rows) {
      const cells = findAll(row, (n) => n.tag === 'td' || n.tag === 'th');
      if (cells.length === 2) {
        const k = getNodeText(cells[0]);
        const v = getNodeText(cells[1]);
        if (/brand|client|company/i.test(k) && !plan.brandName) plan.brandName = v;
        if (/campaign|plan/i.test(k) && !plan.campaignName) plan.campaignName = v;
        if (/date\s*range|period|timeline/i.test(k) && !plan.dateRange) plan.dateRange = v;
        if (/goal|strategy|objective/i.test(k) && !plan.strategyGoals) plan.strategyGoals = v;
        if (/frequency|cadence/i.test(k) && !plan.postingFrequency) plan.postingFrequency = v;
        if (/pillar/i.test(k) && plan.contentPillars.length === 0) {
          plan.contentPillars = v.split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
        }
        if (/mix/i.test(k) && plan.contentMix.length === 0) {
          plan.contentMix = v.split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
        }
      }
    }
  }

  // Also check overview cards (e.g., <h3>Goal</h3><p>...</p> or <h3>Content Pillars</h3><ul>...</ul>)
  const headingCards = findAll(root, (n) => {
    if (!['div', 'section', 'article'].includes(n.tag)) return false;
    const h = findFirst(n, (c) => c.parent === n && /^h[2-4]$/.test(c.tag));
    return Boolean(h);
  });

  for (const card of headingCards) {
    const hNode = findFirst(card, (c) => c.parent === card && /^h[2-4]$/.test(c.tag));
    if (!hNode) continue;
    const heading = getNodeText(hNode).toLowerCase();
    const listItems = findAll(card, (c) => c.tag === 'li').map((li) => getNodeText(li)).filter(Boolean);
    const pNode = findFirst(card, (c) => c.tag === 'p');
    const pText = pNode ? getNodeText(pNode) : '';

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
  }

  // Derive brandName from "Content Calendar <Brand>" if not explicitly labeled
  if (!plan.brandName && plan.campaignName) {
    const m = plan.campaignName.match(/content\s*calendar\s*(?:for\s+|[-–:]\s*)?(.+)/i);
    if (m && m[1]) {
      plan.brandName = cleanText(m[1]);
    }
  }

  // Extract date range & brandName from header or <title>
  const header = findFirst(root, (n) => n.tag === 'header');
  const titleTag = findFirst(root, (n) => n.tag === 'title');
  const headerText = header ? getNodeText(header) : '';
  const titleTagText = titleTag ? getNodeText(titleTag) : '';

  if (!plan.dateRange) {
    const rangeMatch = headerText.match(/(\d{1,2}\s+[A-Za-z]+\s*[–\-to]+\s*\d{1,2}\s+[A-Za-z]+\s*\d{4})/);
    if (rangeMatch) {
      plan.dateRange = rangeMatch[1];
    } else {
      const monthYearMatch = `${titleTagText} ${headerText}`.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);
      if (monthYearMatch) {
        plan.dateRange = `${monthYearMatch[1]} ${monthYearMatch[2]}`;
      }
    }
  }

  if (!plan.brandName && titleTagText.includes('·')) {
    plan.brandName = cleanText(titleTagText.split('·')[0]);
  }
  if (!plan.brandName && header) {
    const pNode = findFirst(header, (c) => c.tag === 'p');
    const pTxt = pNode ? getNodeText(pNode) : '';
    if (pTxt.includes('·')) {
      plan.brandName = cleanText(pTxt.split('·')[0]);
    }
  }

  if (!plan.strategyGoals) {
    const leadNode = findFirst(root, (n) => n.tag === 'p' && (n.attrs.class || '').includes('lead'));
    if (leadNode) {
      plan.strategyGoals = getNodeText(leadNode);
    }
  }

  return plan;
};

/**
 * Pure static JS literal parser (supports objects, arrays, strings, numbers, booleans, null,
 * and simple identifier lookups in constMap). NEVER executes JavaScript.
 */
const parseStaticJsLiteral = (src, constMap = {}) => {
  let i = 0;
  const len = src.length;

  const skipWs = () => {
    while (i < len) {
      if (/\s/.test(src[i])) {
        i++;
      } else if (src[i] === '/' && src[i + 1] === '/') {
        while (i < len && src[i] !== '\n') i++;
      } else if (src[i] === '/' && src[i + 1] === '*') {
        i += 2;
        while (i < len && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i += 2;
      } else {
        break;
      }
    }
  };

  const parseString = (quote) => {
    i++; // skip opening quote
    let out = '';
    while (i < len && src[i] !== quote) {
      if (src[i] === '\\' && i + 1 < len) {
        const next = src[i + 1];
        if (next === 'n') out += '\n';
        else if (next === 't') out += '\t';
        else if (next === 'r') out += '\r';
        else out += next;
        i += 2;
      } else {
        out += src[i++];
      }
    }
    if (src[i] === quote) i++;
    return decodeEntities(out);
  };

  const parseIdentifier = () => {
    const start = i;
    while (i < len && /[a-zA-Z0-9_$]/.test(src[i])) i++;
    return src.slice(start, i);
  };

  const parseValue = () => {
    skipWs();
    if (i >= len) return undefined;
    const ch = src[i];

    if (ch === '"' || ch === "'" || ch === '`') return parseString(ch);

    if (ch === '[') {
      i++;
      const arr = [];
      while (i < len) {
        skipWs();
        if (src[i] === ']') {
          i++;
          return arr;
        }
        arr.push(parseValue());
        skipWs();
        if (src[i] === ',') i++;
        else if (src[i] !== ']') break;
      }
      if (src[i] === ']') i++;
      return arr;
    }

    if (ch === '{') {
      i++;
      const obj = {};
      while (i < len) {
        skipWs();
        if (src[i] === '}') {
          i++;
          return obj;
        }
        let key;
        if (src[i] === '"' || src[i] === "'") key = parseString(src[i]);
        else key = parseIdentifier();
        skipWs();
        if (src[i] === ':') i++;
        const val = parseValue();
        if (key) obj[key] = val;
        skipWs();
        if (src[i] === ',') i++;
        else if (src[i] !== '}') break;
      }
      if (src[i] === '}') i++;
      return obj;
    }

    if (/[0-9-]/.test(ch)) {
      const start = i;
      if (ch === '-') i++;
      while (i < len && /[0-9.]/.test(src[i])) i++;
      return Number(src.slice(start, i));
    }

    const ident = parseIdentifier();
    if (ident === 'true') return true;
    if (ident === 'false') return false;
    if (ident === 'null' || ident === 'undefined') return null;
    if (Object.prototype.hasOwnProperty.call(constMap, ident)) return constMap[ident];
    return ident;
  };

  return parseValue();
};

const extractBalancedBracket = (str, startIdx) => {
  let depth = 0;
  let inStr = null;
  for (let i = startIdx; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      if (ch === '\\') {
        i++;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
    } else if (ch === '[') {
      depth++;
    } else if (ch === ']') {
      depth--;
      if (depth === 0) return str.slice(startIdx, i + 1);
    }
  }
  return null;
};

const mapScriptPostObject = (p, constMap = {}, weekLabel = '') => {
  const tStr = typeof p.t === 'string' ? cleanText(p.t) : '';
  const nStr = typeof p.n === 'string' ? cleanText(p.n) : '';
  const tLooksLikeFormat = /^(reel|static|carousel|story|video|image|text)$/i.test(tStr);

  const contentFormat = cleanText(
    p.format || p.f || p.type || (tLooksLikeFormat ? tStr : '')
  );
  const title = cleanText(
    p.title || (tLooksLikeFormat && nStr ? nStr : tStr || nStr)
  );
  const rawDate = p.date !== undefined ? p.date : p.d !== undefined ? p.d : p.scheduledDate;
  const scheduledDate = rawDate !== undefined && rawDate !== null ? String(rawDate).trim() : '';

  const descParts = [cleanText(p.concept || p.c || p.g || p.description || '')];
  if (p.nt) descParts.push(`Note: ${cleanText(p.nt)}`);

  const ostVal = p.ost || p.onScreenText || p.h;
  const onScreenText = Array.isArray(ostVal)
    ? ostVal.map((item) => cleanText(item)).filter(Boolean).join(' / ')
    : cleanText(ostVal || '');

  const shotVal = p.shotList || p.shots || p.v;
  const shotList = Array.isArray(shotVal)
    ? shotVal.map((s) => cleanText(s)).filter(Boolean).join('\n')
    : cleanText(shotVal || '');

  const ctaRaw = cleanText(p.cta || p.x || constMap.CTA || '');
  const cta = /^none\.?/i.test(ctaRaw) ? '' : ctaRaw;

  return {
    title,
    scheduledDate,
    contentFormat,
    contentPillar: cleanText(p.pillar || p.pl || p.st || ''),
    description: descParts.filter(Boolean).join('\n\n'),
    shotList,
    onScreenText,
    caption: cleanText(p.cap || p.caption || p.c || ''),
    hashtags: Array.isArray(p.tags) ? p.tags.join(' ') : cleanText(p.tags || p.hashtags || ''),
    cta,
    platform: cleanText(p.platform || p.platforms || ''),
    weekLabel: weekLabel || cleanText(p.week || p.weekLabel || ''),
  };
};

/**
 * Safely extract static post/week data literals embedded inside <script> tags
 * without executing any JavaScript.
 */
const extractPostsFromScriptData = (rawHtml = '') => {
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  const constMap = {};
  const posts = [];
  const weeklyThemes = [];
  let match;

  while ((match = scriptRe.exec(rawHtml)) !== null) {
    const scriptBody = match[1] || '';

    // Collect simple string constants like: const CTA = "...";
    const constStrRe = /(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(["'`])((?:\\.|(?!\2)[\s\S])*)\2/g;
    let cm;
    while ((cm = constStrRe.exec(scriptBody)) !== null) {
      constMap[cm[1]] = decodeEntities(cm[3]);
    }

    // Look for array assignments like: const weeks = [...] or const P = [...]
    const arrAssignRe = /(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*\[/g;
    let am;
    while ((am = arrAssignRe.exec(scriptBody)) !== null) {
      const bracketStart = am.index + am[0].length - 1;
      const literal = extractBalancedBracket(scriptBody, bracketStart);
      if (!literal) continue;

      const parsed = parseStaticJsLiteral(literal, constMap);
      if (!Array.isArray(parsed)) continue;

      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;

        // Case 1: Week group object { h, p, posts: [...] }
        if (Array.isArray(item.posts)) {
          const weekLabel = cleanText(item.h || item.week || '');
          const weekTheme = cleanText((item.p || item.theme || '').replace(/^theme\s*:\s*/i, ''));
          if (weekLabel) {
            weeklyThemes.push({ week: weekLabel, theme: weekTheme, focus: '' });
          }
          for (const p of item.posts) {
            if (!p || typeof p !== 'object') continue;
            posts.push(mapScriptPostObject(p, constMap, weekLabel));
          }
        } else if (
          item.title ||
          item.t ||
          item.n ||
          item.caption ||
          item.cap ||
          item.d !== undefined ||
          item.date
        ) {
          // Case 2: Flat post object (e.g. Hari Vilaas flat or RSB Wellness const P = [...])
          posts.push(mapScriptPostObject(item, constMap, ''));
        }
      }
    }
  }

  return { posts, weeklyThemes };
};

/**
 * Parse an uploaded HTML content calendar into structured plan + post previews.
 * Never executes uploaded HTML JavaScript and never invents missing fields.
 */
const parseHtmlContentCalendar = (htmlBufferOrString, fileName = 'calendar.html') => {
  const rawHtml = Buffer.isBuffer(htmlBufferOrString)
    ? htmlBufferOrString.toString('utf8')
    : String(htmlBufferOrString || '');

  const fileHash = crypto.createHash('sha256').update(rawHtml).digest('hex');
  const root = parseHtmlToTree(rawHtml);

  const plan = extractPlanMetadata(root);
  let rawPosts = extractPostsFromTables(root);
  if (rawPosts.length === 0) {
    rawPosts = extractPostsFromCards(root);
  }
  if (rawPosts.length === 0) {
    const scriptData = extractPostsFromScriptData(rawHtml);
    rawPosts = scriptData.posts;
    if (plan.weeklyThemes.length === 0 && scriptData.weeklyThemes.length > 0) {
      plan.weeklyThemes = scriptData.weeklyThemes;
    }
  }

  const yearMatch = (plan.dateRange || plan.campaignName || '').match(/\b(20\d{2})\b/);
  const defaultYear = yearMatch ? Number(yearMatch[1]) : new Date().getUTCFullYear();
  const monthMatch = (plan.dateRange || plan.campaignName || '').match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/i);
  const defaultMonth = monthMatch ? MONTH_MAP[monthMatch[1].toLowerCase()] : null;

  const warnings = [];
  if (rawPosts.length === 0) {
    warnings.push('No structured posts could be automatically detected in this HTML file. Please review the HTML layout or add posts manually.');
  }

  const posts = rawPosts.map((raw, index) => {
    const parsedDate = parseFlexibleDate(raw.scheduledDate || '', defaultYear, defaultMonth);
    const contentFormat = cleanText(raw.contentFormat || '');
    const postType = normalizePostType(contentFormat);
    const platforms = normalizePlatforms(raw.platform || '');
    const caption = cleanText(raw.caption || '');
    const hashtagsFromField = extractHashtags(raw.hashtags || '');
    const hashtagsFromCaption = extractHashtags(caption);
    const hashtags = Array.from(new Set([...hashtagsFromField, ...hashtagsFromCaption]));
    const priorityRaw = String(raw.priority || '').toLowerCase();
    const priority = ['low', 'medium', 'high', 'urgent'].includes(priorityRaw) ? priorityRaw : 'medium';

    const missingFields = [];
    if (!raw.title) missingFields.push('title');
    if (!parsedDate) missingFields.push('scheduledDate');
    if (!caption) missingFields.push('caption');
    if (platforms.length === 0) missingFields.push('platforms');

    return {
      tempId: `import-${index + 1}`,
      title: cleanText(raw.title || '') || `Imported Post #${index + 1}`,
      scheduledDate: parsedDate,
      rawDate: cleanText(raw.scheduledDate || ''),
      postType,
      contentFormat,
      contentPillar: cleanText(raw.contentPillar || ''),
      description: cleanText(raw.description || ''),
      shotList: cleanText(raw.shotList || ''),
      onScreenText: cleanText(raw.onScreenText || ''),
      caption,
      hashtags,
      cta: cleanText(raw.cta || ''),
      platforms,
      weekLabel: cleanText(raw.weekLabel || ''),
      priority,
      missingFields,
      needsReview: missingFields.length > 0,
    };
  });

  // Compute content type breakdown & derive pillars/dateRange if not explicitly in header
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
    plan.dateRange = validDates.length === 1
      ? validDates[0]
      : `${validDates[0]} to ${validDates[validDates.length - 1]}`;
  }
  if (plan.contentMix.length === 0 && Object.keys(contentTypeBreakdown).length > 0) {
    plan.contentMix = Object.entries(contentTypeBreakdown).map(([k, v]) => `${k} (${v})`);
  }

  const postsNeedingReview = posts.filter((p) => p.needsReview).length;
  if (postsNeedingReview > 0) {
    warnings.push(`${postsNeedingReview} post(s) have missing or uncertain fields (date, platform, title, or caption) and need review.`);
  }
  if (!plan.brandName) {
    warnings.push('Brand/company name was not found in the HTML header. Please select the target client.');
  }

  return {
    fileName,
    fileHash,
    plan,
    totalPosts: posts.length,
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
};
