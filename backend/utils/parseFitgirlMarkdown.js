const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SKIP_HEADERS = new Set([
  'FitGirl Repacks',
  'Upcoming Repacks',
  'Support the Cause',
  'My RSS Feed',
  'Subscribe to my releases via Email',
  'Monthly Archives',
  'Press Play for my OST',
  'Updates Digest for June 5, 2026',
  'Search',
  'Primary Menu  Skip to content',
  'Uncategorized',
]);

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function gameIdFromTitle(title) {
  const hash = crypto.createHash('md5').update(title).digest('hex').slice(0, 8);
  return `fg-${slugify(title).slice(0, 40) || hash}-${hash}`;
}

function cleanTitle(raw) {
  return raw
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^⇢\s*/, '')
    .replace(/\\\[HV\\\]/g, '[HV]')
    .replace(/\s*–\s*Delayed.*$/i, '')
    .replace(/\s*-\s*Delayed.*$/i, '')
    .trim();
}

function isValidGameTitle(title) {
  if (!title || title.length < 2 || title.length > 200) return false;
  if (SKIP_HEADERS.has(title)) return false;
  if (/^(Posts navigation|Most Popular|Top \d+|Game Updates|DO NOT ASK|Search for)/i.test(title)) return false;
  if (/^https?:\/\//i.test(title)) return false;
  if (/^Filehoster:|^Discussion and|^Primary Menu/i.test(title)) return false;
  if (/^\d+$/.test(title)) return false;
  if (/^(Popular Repacks|All My Repacks|Updates List|FAQ|Donate|Contacts|Repacks Troubleshooting)/i.test(title)) return false;
  if (/^(Action|Adventure|RPG|Strategy|Indie|Shooter)$/i.test(title)) return false;
  return true;
}

function parseFitgirlMarkdown(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  const titles = new Set();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('⇢ ')) {
      const title = cleanTitle(trimmed.slice(2));
      if (isValidGameTitle(title)) titles.add(title);
      continue;
    }

    if (trimmed.startsWith('# ') && !trimmed.startsWith('### ')) {
      const title = cleanTitle(trimmed.slice(2));
      if (isValidGameTitle(title) && !title.includes('Digest for')) {
        titles.add(title);
      }
      continue;
    }

    if (
      trimmed &&
      !trimmed.startsWith('#') &&
      !trimmed.startsWith('|') &&
      !trimmed.startsWith('*') &&
      !trimmed.startsWith('-') &&
      !trimmed.startsWith('⇢') &&
      !trimmed.includes('http') &&
      !trimmed.startsWith('Source URL')
    ) {
      if (isValidGameTitle(trimmed) && /[a-zA-Z]/.test(trimmed)) {
        titles.add(cleanTitle(trimmed));
      }
    }
  }

  return Array.from(titles).map((title) => ({
    title,
    gameId: gameIdFromTitle(title),
    platform: 'games',
    source: 'fitgirl',
    store: 'fitgirl',
  }));
}

function defaultMarkdownPath() {
  const candidates = [
    path.join(__dirname, '../data/fitgirl-repacks.md'),
    path.join(__dirname, '../../uploads/fitgirl-repacks.site-0.md'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

module.exports = { parseFitgirlMarkdown, gameIdFromTitle, defaultMarkdownPath, cleanTitle };
