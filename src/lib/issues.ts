// Past issues of In the Loop. Each issue is a text file in data/issues, named by date, like 2026-11-08.txt.
// Optional first lines: "Title:" and "Preview:", then a blank line. Everything after that is the issue.
import fs from 'node:fs';

export type Issue = { slug: string; title: string; preview: string; body: string; date: string; ts: number };

const long = (y: number, m: number, d: number) => new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

function load(): Issue[] {
  let names: string[] = [];
  try { names = fs.readdirSync('data/issues').filter((n) => /^\d{4}-\d{2}-\d{2}.*\.txt$/.test(n)); } catch { return []; }
  return names.map((n) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(n) as RegExpExecArray;
    const lines = fs.readFileSync('data/issues/' + n, 'utf8').replace(/\r/g, '').split('\n');
    const head: Record<string, string> = {};
    let i = 0;
    while (i < lines.length && /^(title|preview|subject):/i.test(lines[i])) {
      const k = lines[i].split(':')[0].toLowerCase();
      head[k === 'subject' ? 'title' : k] = lines[i].slice(lines[i].indexOf(':') + 1).trim();
      i++;
    }
    const date = long(+m[1], +m[2], +m[3]);
    return { slug: n.replace(/\.txt$/, ''), title: head.title || 'In the Loop for ' + date, preview: head.preview || '', body: lines.slice(i).join('\n').trim(), date, ts: +new Date(+m[1], +m[2] - 1, +m[3]) };
  }).sort((a, b) => b.ts - a.ts);
}

export const issues: Issue[] = load();

// Blank lines split the issue. A short line with no ending punctuation is a heading.
export const blocks = (body: string) => body.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).map((t) => {
  const heading = t.length <= 48 && !/[.,:;?!]$/.test(t) && !/^\d/.test(t);
  return { kind: heading ? (t === t.toUpperCase() ? 'h2' : 'h3') : 'p', text: heading && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t };
});

// ---- Page layout. Turns the plain text blocks into the cards, items, picks, stat and sidebar used on the issue page.
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Escapes the text and turns traditionlocal.com addresses into links.
export const linkify = (s: string) => esc(s).replace(/\b(?:https?:\/\/)?(?:www\.)?traditionlocal\.com(\/[\w\-\/]*[\w\/])?/gi, (m, p) => `<a href="https://traditionlocal.com${p || ''}">${m.replace(/^https?:\/\//, '')}</a>`);

export type Node =
  | { t: 'card'; title: string; paras: string[] }
  | { t: 'item'; title: string; paras: string[] }
  | { t: 'picks'; picks: { label: string; title: string; text: string }[] }
  | { t: 'stat'; label: string; value: string; text: string }
  | { t: 'p'; text: string };
export type Section = { title: string; sub: string; nodes: Node[] };
export type Layout = { sections: Section[]; event: { title: string; when: string; text: string; rsvp: string } | null; ask: string };

const firstClause = (t: string) => { const m = /^(.{8,90}?)(?:\. |, )/.exec(t); return m ? m[1] : t; };

export function layout(body: string): Layout {
  const bl = blocks(body);
  let ask = '';
  const sections: Section[] = [];
  let event: Layout['event'] = null;
  let cur: Section = { title: '', sub: '', nodes: [] };
  let inEvent = false, evBlocks: string[] = [];
  let curCard: Extract<Node, { t: 'card' | 'item' }> | null = null;
  let leadDone = false;
  let picks: Extract<Node, { t: 'picks' }> | null = null;
  let pendingStat: string | null = null;
  const flush = () => { if (cur.title || cur.nodes.length) sections.push(cur); };
  for (const b of bl) {
    if (/^Want to know what/i.test(b.text)) { ask = b.text; continue; }
    if (b.kind === 'h2') {
      flush(); cur = { title: b.text, sub: '', nodes: [] }; curCard = null; picks = null; pendingStat = null; leadDone = false;
      inEvent = /next event/i.test(b.text); if (inEvent) { evBlocks = []; cur = { title: '', sub: '', nodes: [] }; }
      continue;
    }
    if (inEvent) { evBlocks.push(b.text); continue; }
    if (b.kind === 'h3') {
      picks = null; pendingStat = null;
      if (/^also this week$/i.test(b.text)) { curCard = null; continue; }
      if (/^mortgage rate$/i.test(b.text)) { pendingStat = b.text; curCard = null; continue; }
      const lead = !leadDone;
      leadDone = true;
      const n: Node = { t: lead ? 'card' : 'item', title: b.text, paras: [] };
      cur.nodes.push(n); curCard = n; continue;
    }
    // paragraph
    let t = b.text;
    const sub = /^(Where we would go first|What we would do first):\s*/i.exec(t);
    if (sub) { cur.sub = sub[1].charAt(0).toUpperCase() + sub[1].slice(1).toLowerCase(); t = t.slice(sub[0].length); t = t.charAt(0).toUpperCase() + t.slice(1); }
    if (pendingStat) {
      const v = /(\d+\.\d+)\s*(?:percent|%)/.exec(t);
      cur.nodes.push(v ? { t: 'stat', label: 'Mortgage rate', value: v[1] + '%', text: t.replace(/^Freddie Mac:\s*/, 'Freddie Mac ') } : { t: 'p', text: t });
      pendingStat = null; continue;
    }
    const pk = /^(Family|Pet)(?: Pick)?:\s*(.+)$/.exec(t);
    if (pk) {
      if (!picks) { picks = { t: 'picks', picks: [] }; cur.nodes.push(picks); }
      const rest = pk[2];
      const title = firstClause(rest);
      picks.picks.push({ label: pk[1] + ' pick', title, text: rest.slice(title.length).replace(/^[.,]\s*/, '') });
      curCard = null; continue;
    }
    picks = null;
    const num = /^(\d)\.\s+(.+)$/.exec(t);
    if (num) {
      const m = /^(.{6,80}?)\.\s+(.*)$/.exec(num[2]); const title = m ? m[1] : firstClause(num[2]);
      cur.nodes.push({ t: 'item', title, paras: [num[2].slice(title.length).replace(/^[.,]\s*/, '')].filter(Boolean) }); curCard = null; continue;
    }
    if (curCard) curCard.paras.push(t);
    else cur.nodes.push({ t: 'p', text: t });
  }
  flush();
  if (evBlocks.length) {
    const [title, ...rest] = evBlocks;
    const para = rest.join(' ');
    const dot = para.indexOf('. ');
    const when = dot > 0 ? para.slice(0, dot) : '';
    const text = (dot > 0 ? para.slice(dot + 2) : para).replace(/\s*RSVP[^.]*? at [^\s]+?\.?$/i, '').trim();
    const rv = /RSVP[^.]*? at ((?:https?:\/\/)?(?:www\.)?traditionlocal\.com[^\s]*?)\.?\s*$/i.exec(para);
    event = { title, when, text, rsvp: rv ? 'https://' + rv[1].replace(/^https?:\/\//, '').replace(/^www\./, '') : '' };
  }
  return { sections: sections.filter((s) => s.nodes.length || s.title), event, ask };
}

const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'vs', 'with', 'from', 'is']);
/** Title case: capitalize the first letter of each word, keeping small words lowercase unless first, last or after a colon. */
export function titleCase(s: string): string {
  const w = s.split(' ');
  return w.map((x, i) => {
    const lower = x.toLowerCase();
    const first = i === 0 || /:$/.test(w[i - 1] || '');
    if (!first && i !== w.length - 1 && SMALL.has(lower)) return x;
    return x.charAt(0).toUpperCase() + x.slice(1);
  }).join(' ');
}
