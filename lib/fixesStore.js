import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const LOCAL_FIXES_FILE = path.join(process.cwd(), 'building_fixes.json');
const LOCAL_SHOTS_DIR = path.join(process.cwd(), 'building_fixes_shots');
const ISSUE_LABEL = 'building-fix';
const META_MARKER_START = '<!-- HUSAVIK_FIX_META:';
const META_MARKER_END = ':END_META -->';

export function isGitHubConfigured() {
  return Boolean((process.env.GITHUB_TOKEN || '').trim() && (process.env.GITHUB_REPO || '').trim());
}

export function getStoreDebugInfo() {
  const { repo, branch } = ghConfig();
  return {
    onVercel: process.env.VERCEL === '1',
    configured: isGitHubConfigured(),
    hasToken: Boolean((process.env.GITHUB_TOKEN || '').trim()),
    repo: repo || null,
    branch,
  };
}

function ghConfig() {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const rawRepo = (process.env.GITHUB_REPO || '').trim();
  const repo = rawRepo
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const branch = (process.env.GITHUB_BRANCH || 'main').trim() || 'main';
  return { token, repo, branch };
}

async function ghFetch(apiPath, options = {}) {
  const { token, repo } = ghConfig();
  const url = `https://api.github.com/repos/${repo}${apiPath}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'husavik-skate-3d',
      ...(options.headers || {}),
    },
    cache: 'no-store',
  });
  return res;
}

function parseIssueToFix(issue) {
  const body = issue.body || '';
  const start = body.indexOf(META_MARKER_START);
  const end = body.indexOf(META_MARKER_END);
  let meta = {};
  if (start !== -1 && end !== -1 && end > start) {
    try {
      meta = JSON.parse(body.slice(start + META_MARKER_START.length, end));
    } catch {
      meta = {};
    }
  }
  return {
    id: String(issue.number),
    issueNumber: issue.number,
    issueUrl: issue.html_url,
    building: meta.building || issue.title,
    address: meta.address || issue.title,
    tags: Array.isArray(meta.tags) ? meta.tags : [],
    note: meta.note || '',
    pos: meta.pos || null,
    screenshot: meta.screenshot || null,
    screenshotUrl: meta.screenshotUrl || null,
    status: issue.state || 'open',
    timestamp: issue.created_at,
  };
}

export async function listFixes() {
  if (isGitHubConfigured()) {
    const res = await ghFetch(`/issues?state=open&labels=${encodeURIComponent(ISSUE_LABEL)}&per_page=100`);
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`GitHub list error (${res.status}): ${txt.slice(0, 200)}`);
    }
    const issues = await res.json();
    // Filter out PRs just in case, oldest first to match UI reverse()
    return issues
      .filter((it) => !it.pull_request)
      .reverse()
      .map(parseIssueToFix);
  }

  try {
    const raw = await fs.readFile(LOCAL_FIXES_FILE, 'utf-8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function createFix(payload) {
  const building = String(payload.building || '').trim();
  if (!building) {
    throw new Error('Vantar heiti byggingar');
  }
  const address = String(payload.address || building).trim();
  const tags = Array.isArray(payload.tags) ? payload.tags.map(String).filter(Boolean) : [];
  const note = String(payload.note || '').trim();
  const pos = payload.pos || null;
  const shotData = typeof payload.screenshotDataUrl === 'string' ? payload.screenshotDataUrl : null;

  const shortId = crypto.randomBytes(4).toString('hex');
  const safeBldg = building.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);

  if (isGitHubConfigured()) {
    const { repo, branch } = ghConfig();
    let screenshotRel = null;
    let screenshotUrl = null;
    let rawImageUrl = null;

    // 1. Upload screenshot to fixes/shots/ in the GitHub repo (if present)
    if (shotData && shotData.startsWith('data:image/')) {
      const [header, b64] = shotData.split(',', 2);
      const ext = header.includes('image/png') ? 'png' : 'jpg';
      const fname = `${shortId}_${safeBldg}.${ext}`;
      const repoPath = `fixes/shots/${fname}`;

      const putRes = await ghFetch(`/contents/${repoPath}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Add screenshot for ${address} (${building})`,
          content: b64,
          branch,
        }),
      });
      if (putRes.ok) {
        screenshotRel = repoPath;
        screenshotUrl = `/api/fixes/shots/${fname}`;
        rawImageUrl = `https://raw.githubusercontent.com/${repo}/${branch}/${repoPath}`;
      }
    }

    // 2. Create GitHub Issue with structured metadata + readable markdown
    const meta = {
      building,
      address,
      tags,
      note,
      pos,
      screenshot: screenshotRel,
      screenshotUrl,
    };

    const titleTags = tags.length > 0 ? ` — ${tags.join(', ')}` : '';
    const title = `[Húsavík] ${address}${titleTags}`;
    const bodyLines = [
      `### ${address}`,
      `- **Blender ID:** \`${building}\``,
      tags.length > 0 ? `- **Flokkar:** ${tags.join(', ')}` : null,
      pos ? `- **Staðsetning:** \`x=${pos.x}, y=${pos.y}, z=${pos.z}\`` : null,
      '',
      note ? `**Athugasemd:**\n${note}` : '_Engin textalýsing._',
      rawImageUrl ? `\n![${address}](${rawImageUrl})` : null,
      '',
      `${META_MARKER_START}${JSON.stringify(meta)}${META_MARKER_END}`,
    ].filter((l) => l !== null);

    const issueRes = await ghFetch('/issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        body: bodyLines.join('\n'),
        labels: [ISSUE_LABEL],
      }),
    });
    if (!issueRes.ok) {
      const txt = await issueRes.text();
      throw new Error(`GitHub issue error (${issueRes.status}): ${txt.slice(0, 200)}`);
    }
    const issue = await issueRes.json();
    return parseIssueToFix(issue);
  }

  if (!isGitHubConfigured() && process.env.VERCEL === '1') {
    throw new Error('Vantar GITHUB_TOKEN eða GITHUB_REPO í Vercel Environment Variables (mundu að Redeploya eftir breytingu)');
  }

  // Local disk fallback when GITHUB_TOKEN is not configured
  let screenshotRel = null;
  let screenshotUrl = null;
  if (shotData && shotData.startsWith('data:image/')) {
    const [header, b64] = shotData.split(',', 2);
    const ext = header.includes('image/png') ? 'png' : 'jpg';
    const fname = `${shortId}_${safeBldg}.${ext}`;
    await fs.mkdir(LOCAL_SHOTS_DIR, { recursive: true });
    await fs.writeFile(path.join(LOCAL_SHOTS_DIR, fname), Buffer.from(b64, 'base64'));
    screenshotRel = `building_fixes_shots/${fname}`;
    screenshotUrl = `/api/fixes/shots/${fname}`;
  }

  const entry = {
    id: shortId,
    building,
    address,
    tags,
    note,
    pos,
    screenshot: screenshotRel,
    screenshotUrl,
    status: 'open',
    timestamp: new Date().toISOString(),
  };
  const items = await listFixes();
  items.push(entry);
  await fs.writeFile(LOCAL_FIXES_FILE, JSON.stringify(items, null, 2), 'utf-8');
  return entry;
}

export async function removeFix(id) {
  if (isGitHubConfigured()) {
    const issueNum = Number(id);
    if (!Number.isFinite(issueNum)) {
      throw new Error('Ógilt númer tillögu');
    }
    const res = await ghFetch(`/issues/${issueNum}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'closed' }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`GitHub close error (${res.status}): ${txt.slice(0, 200)}`);
    }
    return { deleted: String(id) };
  }

  const items = await listFixes();
  const removed = items.filter((it) => String(it.id) === String(id));
  if (removed.length === 0) return null;
  const remaining = items.filter((it) => String(it.id) !== String(id));
  for (const it of removed) {
    if (it.screenshot) {
      try {
        await fs.unlink(path.join(process.cwd(), it.screenshot));
      } catch {
        // ignore missing file
      }
    }
  }
  await fs.writeFile(LOCAL_FIXES_FILE, JSON.stringify(remaining, null, 2), 'utf-8');
  return { deleted: String(id) };
}

export async function readScreenshot(filename) {
  const safeName = path.basename(filename);
  const contentType = safeName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

  if (isGitHubConfigured()) {
    const { branch } = ghConfig();
    const res = await ghFetch(`/contents/fixes/shots/${encodeURIComponent(safeName)}?ref=${encodeURIComponent(branch)}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.content) return null;
    const buf = Buffer.from(data.content.replace(/\n/g, ''), 'base64');
    return { buffer: buf, contentType };
  }

  try {
    const buf = await fs.readFile(path.join(LOCAL_SHOTS_DIR, safeName));
    return { buffer: buf, contentType };
  } catch {
    return null;
  }
}
