// Built by build.py. Don't edit: change draw.js or question-parse.ts instead.
function reader() {
  const QUESTION = /^\s*\*\*(.+\?)(?:\*\*\s*(\(pick any\))?|\s*(\(pick any\))\*\*)\s*$/i;
  const CHOICE = /^\s{0,2}\d{1,2}[.)]\s+(.+)$/;
  const MORE = /^\s{2,}(?:[-*]\s+|\d{1,2}[.)]\s+)?(\S.*)$/;
  const HEADING = /^\s*\*\*([^*]+)\*\*\s*$/;
  const plain = (t) => t.replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, "$1").replace(/\*\*|`/g, "").replace(/(^|\s)\*(\S[^*]*)\*(?=\W|$)/g, "$1$2").replace(/\\\$/g, "$").trim();
  function parseAsk(text) {
    const lines = text.replace(/\s+$/, "").split(/\r?\n/);
    let q = -1;
    for (let i = lines.length - 1;i >= 0; i--) {
      const l = lines[i];
      if (QUESTION.test(l)) {
        q = i;
        break;
      }
      if (l.trim() && !CHOICE.test(l) && !HEADING.test(l) && !MORE.test(l))
        return;
    }
    if (q < 0)
      return;
    const m = QUESTION.exec(lines[q]);
    let group = "";
    let bare = false;
    const choices = [];
    for (const l of lines.slice(q + 1)) {
      const c = CHOICE.exec(l);
      const h = HEADING.exec(l);
      if (c) {
        if (choices.length && group.endsWith(":") && /^\s*1[.)]/.test(l))
          return;
        bare = false;
        const recommended = /\(recommended\)/i.test(c[1]);
        const t = plain(c[1].replace(/\s*\(recommended\)/i, ""));
        const cut = t.indexOf(": ", /^[A-Z]: /.test(t) ? 3 : 0);
        choices.push({
          label: cut > 0 ? t.slice(0, cut) : t,
          detail: cut > 0 ? t.slice(cut + 2) : "",
          recommended,
          group
        });
      } else if (h) {
        if (bare)
          return;
        bare = true;
        group = h[1].trim();
      } else if (l.trim()) {
        const last = choices[choices.length - 1];
        if (!last || bare)
          return;
        last.detail = [last.detail, plain(MORE.exec(l)[1])].filter(Boolean).join("; ");
      }
    }
    if (choices.length < 2 || bare)
      return;
    return { before: lines.slice(0, q).join(`
`).trim(), question: plain(m[1]), many: Boolean(m[2] || m[3]), choices };
  }
  function parseTree(lines) {
    const rows = [];
    const up = [];
    const kept = lines.filter((l) => l.trim()).map((l) => l.replace(/\t/g, "  "));
    kept.forEach((l, i) => {
      const indent = /^ */.exec(l)[0].length;
      const gap = /^(.*?\S)(?: {3,}| {2}(?=(?:stay|skip|chang|new|sav|mov|renam|delet|archiv|add|[(\[\u2190])))(\S.*)$/i.exec(l.trim());
      const [name, label] = gap ? [gap[1].replace(/(?<=[^:])\\+$/, ""), gap[2]] : [l.trim().replace(/(?<=[^:])\\+$/, ""), ""];
      while (up.length && up[up.length - 1].indent >= indent)
        up.pop();
      const parent = up[up.length - 1]?.path ?? "";
      const path = /^\d[\d,]* (other|more) /.test(name) ? "" : parent && !/^[A-Za-z]:[\\/]/.test(name) ? `${parent.replace(/\\+$/, "")}\\${name}` : name;
      const next = kept[i + 1];
      const isFolder = Boolean(next && /^ */.exec(next)[0].length > indent) || path !== "" && !/\.(?=\d*[A-Za-z])[A-Za-z0-9]{1,6}$/.test(name);
      rows.push({ depth: up.length, name, label, path, isFolder });
      up.push({ indent, path });
    });
    return rows;
  }
  const STATUS = /^#{2,4}\s+(Needs you|Waiting|In progress|Done):\s+(.+?)\s*$/;
  const MARK = /^(?:[-*]\s+)?\*\*(problem|not done|failed|missing|done|completed|complete|fixed|unverified|not checked|open|left|next|cost|source|now|before|after|example|catch|due)(?: yet)?(?::\*\*|\*\*:)\s+(\S.*)$/i;
  const DOUBT = /^[-*]\s+(\S.*?)\s*\((unverified)\)\.?\s*$/i;
  const PLAIN = /^(cost|source|now|before|after|example|catch|due)$/i;
  const toneOf = (word) => PLAIN.test(word) ? "plain" : /^fixed/i.test(word) ? "good" : /^(unverified|not checked)/i.test(word) ? "check" : "bad";
  const groupOf = (word) => /^(done|completed?)$/i.test(word) ? "done" : /^(open|left)$/i.test(word) ? "open" : /^next$/i.test(word) ? "next" : undefined;
  function gather(parts) {
    const out = [];
    let at = -1;
    const held = { done: [], open: [], next: [] };
    const place = () => {
      if (at < 0)
        return;
      const made = ["done", "open", "next"].filter((g) => held[g].length).map((g) => ({ group: g, items: held[g] }));
      out.splice(at, 0, ...made);
      at = -1;
      held.done = [];
      held.open = [];
      held.next = [];
    };
    for (const p of parts) {
      if ("title" in p)
        place();
      if ("group" in p) {
        if (at < 0)
          at = out.length;
        held[p.group].push(...p.items);
      } else
        out.push(p);
    }
    place();
    return out;
  }
  const TITLE = /^#{1,3}\s+(.+?)\s*#*\s*$/;
  const hasAppLink = (text) => /\]\((?!https?:|file:|mailto:)[^)\s]/.test(text);
  function parseParts(text, isFull = false) {
    const out = [];
    let md = [];
    let fence = "";
    let tree;
    const flush = () => {
      const t = md.join(`
`).replace(/^\s*\n|\s+$/g, "");
      if (t.trim())
        out.push({ md: t });
      md = [];
    };
    for (const l of text.split(/\r?\n/)) {
      if (tree) {
        if (/^\s*`{3,}\s*$/.test(l)) {
          out.push({ tree: parseTree(tree) });
          tree = undefined;
        } else
          tree.push(l);
        continue;
      }
      if (!fence && /^```tree\s*$/.test(l)) {
        flush();
        tree = [];
        continue;
      }
      const f = /^\s*(`{3,}|~{3,})(.*)$/.exec(l);
      if (f && !fence)
        fence = f[1];
      else if (f && f[1].startsWith(fence) && !f[2].trim())
        fence = "";
      const m = fence ? null : STATUS.exec(l);
      const head = isFull && !fence && !m ? TITLE.exec(l) : null;
      if (head) {
        flush();
        out.push({ title: plain(head[1]) });
        continue;
      }
      const last = out[out.length - 1];
      if (isFull && !fence && last && (("tone" in last) || ("group" in last)) && /^ {2,}\S/.test(l) && md.every((x) => !x.trim())) {
        const more = `
`.repeat(md.length + 1) + l.replace(/^ {2,4}/, "");
        if ("tone" in last)
          last.line += more;
        else
          last.items[last.items.length - 1] += more;
        md = [];
        continue;
      }
      const mark = isFull && !fence ? MARK.exec(l) : null;
      const doubt = isFull && !fence && !mark ? DOUBT.exec(l) : null;
      if (mark || doubt) {
        flush();
        const word = mark ? mark[1] : doubt[2];
        const line = (mark ? mark[2] : doubt[1]).replace(/^[a-z](?=[a-z']*[\s,])/, (c) => c.toUpperCase());
        const group = mark ? groupOf(word) : undefined;
        out.push(group ? { group, items: [line.replace(/^[a-z](?=[a-z']*(?:[\s,:]|$))/, (c) => c.toUpperCase())] } : { tone: toneOf(word), word: word[0].toUpperCase() + word.slice(1).toLowerCase(), line });
        continue;
      }
      if (!m) {
        md.push(l);
        continue;
      }
      flush();
      out.push({ status: m[1], title: plain(m[2]) });
    }
    if (tree)
      md.push("```", ...tree, "```");
    flush();
    return gather(out);
  }
  function parsePaths(text) {
    const out = [];
    for (const l of text.split(/\r?\n/)) {
      const m = /^\s*(?:[-*]\s+)?`([A-Za-z]:[\\/][^`]+)`\s*$/.exec(l);
      if (m && !out.includes(m[1]))
        out.push(m[1]);
    }
    return out.slice(0, 6);
  }
  function answerText(ask, picks, note, files) {
    const said = note.trim();
    const picked = ask.choices.filter((_, i) => picks.includes(i));
    const off = ask.choices.filter((_, i) => !picks.includes(i));
    const isSame = (name) => new Set(ask.choices.map(name)).size < ask.choices.length;
    const label = (c) => c.label;
    const inGroup = (c) => c.group ? `${c.group}: ${c.label}` : c.label;
    const whole = (c) => [inGroup(c), c.detail].filter(Boolean).join(": ");
    const full = !isSame(label) ? label : !isSame(inGroup) ? inGroup : whole;
    const parts = [];
    if (ask.many && picked.length) {
      parts.push(`Picked:
${picked.map((c) => `- ${full(c)}`).join(`
`)}`);
      if (off.length)
        parts.push(`Not picked:
${off.map((c) => `- ${full(c)}`).join(`
`)}`);
    } else if (picked.length)
      parts.push(full(picked[0]));
    if (said)
      parts.push(picked.length ? `Comment: ${said}` : said);
    if (files.length)
      parts.push(`Files to open:
${files.map((f) => `- ${f}`).join(`
`)}`);
    parts.push(`Re: ${ask.question}`);
    return parts.join(`

`);
  }
  const SMALL = new Set(["the", "and", "for", "with", "should", "which", "what", "this", "that", "you", "your", "are", "does"]);
  const words = (t) => (t.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !SMALL.has(w)).map((w) => w.replace(/(?<=..)e?s$/, ""));
  function topicOf(before, question) {
    const heads = [];
    let isCode = false;
    for (const l of before.split(/\r?\n/)) {
      if (/^\s*(`{3,}|~{3,})/.test(l))
        isCode = !isCode;
      const m = isCode ? null : /^#{1,4}\s+(?:(?:Needs you|Waiting|In progress|Done):\s+)?(.+?)\s*$/.exec(l);
      if (m)
        heads.push(plain(m[1]));
    }
    if (heads.length < 2)
      return heads[0] ?? "";
    const asked = new Set(words(question));
    const share = (h) => words(h).filter((w) => asked.has(w)).length / (words(h).length || 1);
    const best = heads.reduce((a, h) => share(h) >= share(a) ? h : a);
    return share(best) >= 0.5 ? best : "";
  }
  const MINOR = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "if", "in", "nor", "of", "on", "or", "per", "so", "the", "to", "up", "via", "vs", "yet"]);
  function titleCase(t) {
    const ws = t.split(/(\s+)/);
    const at = ws.map((w, i) => w.trim() ? i : -1).filter((i) => i >= 0);
    return ws.map((w, i) => {
      if (!w.trim() || /.[A-Z0-9]|[\\_@]|\.[a-z]/.test(w))
        return w;
      const core = w.toLowerCase().replace(/^\W+|\W+$/g, "");
      if (MINOR.has(core) && i !== at[0] && i !== at[at.length - 1])
        return w.toLowerCase();
      return w.replace(/(^|-)([^A-Za-z0-9]*)([a-z])/g, (_, a, b, c) => a + b + c.toUpperCase());
    }).join("");
  }
  const askTitle = (t) => titleCase(t.replace(/[\s.:;!?]+$/, "")) + "?";
  const ASKING = new Set(["which", "what", "how", "when", "where", "who", "why"]);
  const HELPER = new Set([
    "should",
    "do",
    "does",
    "did",
    "is",
    "are",
    "was",
    "were",
    "can",
    "could",
    "would",
    "will",
    "shall",
    "may",
    "might",
    "must",
    "isn't",
    "aren't",
    "doesn't",
    "don't",
    "won't",
    "can't",
    "shouldn't"
  ]);
  const FILLER = new Set([
    "the",
    "a",
    "an",
    "i",
    "we",
    "you",
    "it",
    "me",
    "my",
    "your",
    "our",
    "us",
    "to",
    "of",
    "for",
    "in",
    "on",
    "at",
    "by",
    "and",
    "or",
    "as",
    "about",
    "ok",
    "okay",
    "ready",
    "kind",
    "that",
    "this",
    "these",
    "those",
    "them",
    "there",
    "here",
    "be",
    "its",
    "with",
    "from",
    "now",
    "first",
    "else",
    "anyone",
    "someone",
    "something",
    "anything",
    "shown",
    "all",
    "any",
    "some",
    "each",
    "every",
    "both",
    "much",
    "many",
    "more",
    "most",
    "often",
    "usually",
    "still",
    "always",
    "also",
    "just"
  ]);
  const DOING = new Set([
    "use",
    "get",
    "have",
    "make",
    "go",
    "happen",
    "treat",
    "put",
    "pick",
    "choose",
    "want",
    "like",
    "keep",
    "ask",
    "send",
    "draft",
    "add",
    "run",
    "start",
    "look",
    "show",
    "give",
    "take",
    "handle",
    "see",
    "try",
    "let",
    "apply",
    "download",
    "save",
    "remove",
    "switch",
    "stay",
    "finish",
    "tick",
    "install",
    "upload",
    "build",
    "publish",
    "change",
    "move",
    "delete",
    "create",
    "turn",
    "protect",
    "split",
    "retire",
    "commit",
    "write",
    "talk",
    "approve",
    "mean",
    "meant",
    "need"
  ]);
  function labelOf(question) {
    const said = plain(question).replace(/\?\s*$/, "");
    const split = (t) => (t.match(/[A-Za-z0-9][A-Za-z0-9'’/.&-]*/g) ?? []).map((w) => w.replace(/\.+$/, ""));
    const ws = split(said);
    const key = (list, from = 0) => list.filter((w, i) => i + from > 0 && /^[A-Z]/.test(w) && !/^(I|OK|Ok)$/.test(w) && ![ASKING, HELPER].some((s) => s.has(w.toLowerCase())) || ![ASKING, HELPER, FILLER, DOING].some((s) => s.has(w.toLowerCase())));
    const at = /^(which|what)$/i.test(ws[0] ?? "") ? ws.findIndex((w, k) => k > 0 && HELPER.has(w.toLowerCase())) : -1;
    const named = at > 1 ? key(ws.slice(1, at), 1) : [];
    const lead = key(split(said.split(/[:;,(]|\s[-–—]\s/)[0]));
    const words = named.length ? named : lead.length > 1 ? lead : key(ws).length ? key(ws) : at > 0 ? ws.slice(0, at) : ws;
    return askTitle(words.slice(0, 4).join(" ") || "Your Answer");
  }
  const tidy = (t) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, "");
  return { parseAsk, parseTree, hasAppLink, parseParts, parsePaths, answerText, topicOf, titleCase, askTitle, labelOf, plain, tidy };
}
// A question card for claude.ai chats. It draws the text in <pre id="q"> as the card his Claude Code chats use, and sends
// his answer. Drawing code only: every word on a card comes from the chat that shows it.
// Master: public-card/draw.js. build.py adds `reader` (from the Claude Code card's question-parse.ts) and writes card.js.
;(function () {
  const src = document.getElementById('q')
  if (!src || src.dataset.done) return
  const { parseAsk, parseParts, answerText, topicOf, titleCase, askTitle, labelOf, tidy } = reader()
  const reply = tidy(src.textContent).trim()
  const ask = parseAsk(reply)
  // No question in it: the text stays as it is.
  if (!ask) return
  src.dataset.done = '1'
  src.hidden = true
  src.style.display = 'none'

  const css = document.createElement('style')
  css.textContent = `
#card{border:1px solid #8c8a8466;border-radius:12px;overflow:hidden;margin:4px 0;color:var(--text-primary);font-size:15px;font-weight:360;line-height:1.5}
#card .band{background:#8c8a841a;font-size:17px;font-weight:600;display:flex;align-items:center}
#card .top{padding:11px 20px}
#card .sub{padding:5px 20px;border-radius:8px;margin-top:8px}
#card .in,#card .form{display:flex;flex-direction:column;gap:10px}
#card .in{padding:16px 20px}
#card p,#card ul,#card ol,#card table,#card pre{margin:0;font-size:15px}
#card p+p,#card p+ul,#card p+ol,#card ul+p,#card ol+p,#card table+p,#card p+table{margin-top:8px}
#card strong{font-weight:600}
#card ul,#card ol{padding-left:22px}
#card li{margin:3px 0}
#card code{font-family:var(--font-mono);font-size:13px;background:#8c8a842e;border-radius:4px;padding:1px 4px}
#card pre.code{font-family:var(--font-mono);font-size:13px;background:#8c8a841a;border-radius:8px;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere}
#card table{border-collapse:collapse;width:100%}
#card th,#card td{border:1px solid #8c8a8440;padding:5px 9px;text-align:left;vertical-align:top}
#card th{background:#8c8a841a;font-weight:600}
#card .mark{display:flex;align-items:flex-start}
#card .mark>div{flex:1;min-width:0}
#card .word{flex:0 0 96px;font-weight:600}
#card .tag{display:inline-block;font-size:12px;font-weight:500;line-height:18px;padding:0 7px;border-radius:6px}
#card .bad{color:var(--text-danger);background:#e5484d33}
#card .good{color:var(--text-success);background:#3fa55b33}
#card .check{color:var(--text-warning);background:#d9a02033}
#card .ours{color:var(--text-accent);background:#3b82f633}
#card .grey{color:var(--text-secondary);background:#88888833}
#card .tree>div{display:flex;gap:8px;padding:3px 10px;font-size:14px}
#card .tree .gone{background:#e5484d2e;color:var(--text-danger)}
#card .tree span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
#card .tree span+span{font-size:12px}
#card .ask{font-weight:600;margin-top:4px}
#card .sec{border-top:1px solid #8c8a8440;padding-top:12px;margin-top:4px;display:flex;flex-direction:column;gap:6px}
#card .sec>.name{font-size:13px;font-weight:600}
#card .sec.done>.name,#card .sec.done li{color:var(--text-success)}
#card .sec.open>.name,#card .sec.open li{color:var(--text-secondary)}
#card .sec.next>.name{color:var(--text-accent)}
#card .sec .ask{margin-top:0}
#card .group,#card .label{font-size:13px;font-weight:600;margin-top:4px}
#card .label{font-size:12px;color:var(--text-secondary)}
#card#card .pick{display:block;width:100%;height:auto;text-align:left;font:inherit;color:inherit;background:none;border:1px solid #8c8a8466;border-radius:8px;box-shadow:none;padding:8px 13px;margin:0;cursor:pointer;white-space:normal}
#card#card .pick:hover{border-color:#8c8a84}
#card#card .pick[aria-checked=true]{background:#3fa55b2e;border-color:#3fa55b99}
#card .pick b{display:block;font-weight:600}
#card .pick[aria-checked=true] b{color:var(--text-success)}
#card .pick span{display:block;font-size:13px;color:var(--text-secondary)}
#card textarea{display:block;width:100%;box-sizing:border-box;min-height:56px;font:inherit;resize:vertical}
#card .foot{display:flex;flex-wrap:wrap;gap:16px;align-items:center}
#card#card .send{background:#1d4ed8;color:#fff;border:1px solid #3b6fe8;border-radius:8px;padding:4px 22px;height:auto;font:inherit;font-weight:600;cursor:pointer}
#card#card .send:hover{background:#3b6fe8}
#card#card .more{background:none;border:0;box-shadow:none;height:auto;padding:4px 0;font:inherit;font-size:13px;color:var(--text-secondary);cursor:pointer}
#card .say{font-size:13px}
#card .sent{color:var(--text-success)}
#card .other{color:var(--text-secondary)}`
  document.head.appendChild(css)

  const el = (tag, cls, text) => {
    const x = document.createElement(tag)
    if (cls) x.className = cls
    if (text) x.textContent = text
    if (tag === 'button') x.type = 'button'
    return x
  }

  // Bold, italics, code and links inside a line. Built as elements, so nothing in a reply can run as code.
  const line = (to, t) => {
    const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w*])\*(\S(?:[^*]*\S)?)\*(?![\w*])/g
    let at = 0
    for (const m of t.matchAll(re)) {
      to.append(t.slice(at, m.index).replace(/\\([$*_`])/g, '$1'))
      if (m[1]) line(to.appendChild(el('strong')), m[1])
      else if (m[2]) to.append(el('code', '', m[2]))
      else if (m[3] && /^https?:/.test(m[4])) to.appendChild(el('a', '', m[3])).href = m[4]
      else if (m[3]) to.append(m[3])
      else line(to.appendChild(el('em')), m[5])
      at = m.index + m[0].length
    }
    to.append(t.slice(at).replace(/\\([$*_`])/g, '$1'))
    return to
  }

  const ITEM = /^(\s*)(?:[-*]|(\d+)[.)])\s+(.*)$/
  const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))
  const draw = (to, md) => {
    const rows = md.split('\n')
    for (let i = 0; i < rows.length; i++) {
      const l = rows[i]
      const fence = /^\s*(`{3,}|~{3,})/.exec(l)
      const item = ITEM.exec(l)
      if (!l.trim()) continue
      if (fence) {
        const code = []
        while (++i < rows.length && !rows[i].trim().startsWith(fence[1])) code.push(rows[i])
        to.append(el('pre', 'code', code.join('\n')))
      } else if (l.includes('|') && /^\s*\|?\s*:?-{2,}.*$/.test(rows[i + 1] || '') && rows[i + 1].includes('|')) {
        const table = to.appendChild(el('table'))
        const add = (r, tag) => {
          const tr = table.appendChild(el('tr'))
          for (const c of cells(r)) line(tr.appendChild(el(tag)), c)
        }
        add(l, 'th')
        for (i += 2; i < rows.length && rows[i].includes('|'); i++) add(rows[i], 'td')
        i--
      } else if (item) {
        // Items indented under another one go inside it.
        const up = [{ in: -1, list: to }]
        for (; i < rows.length; i++) {
          const m = ITEM.exec(rows[i])
          const last = up[up.length - 1]
          if (!m) {
            if (rows[i].trim() && /^\s{2,}/.test(rows[i])) {
              last.list.lastChild.append(' ')
              line(last.list.lastChild, rows[i].trim())
              continue
            }
            if (!rows[i].trim() && ITEM.test(rows[i + 1] || '')) continue
            break
          }
          const depth = m[1].length
          while (up.length > 1 && up[up.length - 1].in > depth) up.pop()
          if (up[up.length - 1].in < depth) {
            const list = el(m[2] ? 'ol' : 'ul')
            if (m[2]) list.start = Number(m[2])
            const over = up[up.length - 1].list
            ;(up.length > 1 ? over.lastChild : over).append(list)
            up.push({ in: depth, list })
          }
          line(up[up.length - 1].list.appendChild(el('li')), m[3])
        }
        i--
      } else if (/^#{1,6}\s/.test(l)) line(to.appendChild(el('p')).appendChild(el('strong')), l.replace(/^#+\s+/, ''))
      else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) to.append(el('hr'))
      else {
        const p = line(to.appendChild(el('p')), l.trim())
        while (rows[i + 1] && rows[i + 1].trim() && !ITEM.test(rows[i + 1]) && !/^(#{1,6}\s|\s*(```|~~~)|.*\|.*\|)/.test(rows[i + 1])) {
          p.append(el('br'))
          line(p, rows[++i].trim())
        }
      }
    }
    return to
  }

  const STATUS = { 'Needs you': 'ours', Waiting: 'check', 'In progress': 'grey', Done: 'good' }
  const tag = (word, cls) => {
    const w = el('span', 'word')
    w.append(el('span', 'tag ' + cls, word))
    return w
  }
  const title = (cls, p) => {
    const b = el('div', 'band ' + cls)
    if (p.status) b.append(tag(p.status, STATUS[p.status]))
    b.append(el('span', '', titleCase(p.title)))
    return b
  }
  const part = p => {
    if ('title' in p) return title('sub', p)
    if ('md' in p) return draw(el('div'), p.md)
    if ('tree' in p) {
      const t = el('div', 'tree')
      for (const r of p.tree) {
        const row = t.appendChild(el('div', /^(delet|archiv)/i.test(r.label) ? 'gone' : ''))
        row.style.marginLeft = r.depth * 18 + 'px'
        row.append(el('span', '', r.name), el('span', '', r.label))
      }
      return t
    }
    if ('group' in p) return section(p.group, p.items)
    const m = el('div', 'mark')
    m.append(p.tone === 'plain' ? el('span', 'word', p.word) : tag(p.word, p.tone), draw(el('div'), p.line))
    return m
  }
  // A report of work: a line above each section, its name with a count, then its items (2026.12.07).
  const section = (group, items) => {
    const s = el('div', 'sec ' + group)
    const name = { done: 'Completed', open: 'Open', next: 'Next' }[group]
    const n = items.length
    s.append(el('div', 'name', group === 'next' ? name : `${name} (${n} ${n === 1 ? 'item' : 'items'})`))
    if (n) {
      const list = s.appendChild(el('ul'))
      for (const t of items) draw(list.appendChild(el('li')), t)
    }
    return s
  }

  // The topic the question is about names the card. Whatever else is in the text stays above it, inside the card.
  const parts = parseParts(ask.before, true)
  const topic = topicOf(ask.before, ask.question)
  const at = parts.findLastIndex(p => 'title' in p && p.title === topic)
  const card = el('div')
  card.id = 'card'
  // Always a title, never the question itself: its heading with "?", or one made from the question's key words (2026.12.07).
  card.append(title('top', at >= 0 ? { ...parts[at], title: askTitle(parts[at].title) } : { title: labelOf(ask.question) }))
  const body = card.appendChild(el('div', 'in'))
  // With one topic its heading is already in the header. With several, each keeps its own.
  const isOne = parts.filter(p => 'title' in p).length < 2
  parts.forEach((p, i) => (isOne && i === at) || body.append(part(p)))
  // After a report of work, the question is what's next.
  const groups = parts.flatMap(p => ('group' in p ? [p.group] : []))
  const isNext = groups.some(g => g !== 'next') && !groups.includes('next')
  ;(isNext ? body.appendChild(section('next', [])) : body).append(el('div', 'ask', ask.question))

  let picks = []
  const form = body.appendChild(el('div', 'form'))
  const list = form.appendChild(el('div', 'form'))
  list.style.gap = '8px'
  list.setAttribute('role', ask.many ? 'group' : 'radiogroup')
  list.setAttribute('aria-label', ask.question)
  const rows = ask.choices.map((c, i) => {
    if (c.group && c.group !== (ask.choices[i - 1] || {}).group) list.append(el('div', 'group', c.group))
    const b = list.appendChild(el('button', 'pick'))
    b.setAttribute('role', ask.many ? 'checkbox' : 'radio')
    b.append(el('b'))
    if (c.detail) b.append(el('span', '', c.detail.replace(/^[a-z](?=[a-z]*[\s,])/, m => m.toUpperCase())))
    b.onclick = () => {
      const isOn = picks.includes(i)
      picks = ask.many ? (isOn ? picks.filter(x => x !== i) : [...picks, i]) : isOn ? [] : [i]
      mark()
    }
    return b
  })
  const note = el('textarea')
  note.placeholder = 'Your own answer, or a comment'
  note.setAttribute('aria-label', note.placeholder)
  form.append(el('div', 'label', 'Comment'), note)
  const say = el('span', 'say')
  const tell = (t, color) => {
    say.textContent = t
    say.style.color = `var(--text-${color || 'danger'})`
  }
  const mark = () => {
    rows.forEach((b, i) => {
      const isOn = picks.includes(i)
      const c = ask.choices[i]
      b.setAttribute('aria-checked', String(isOn))
      b.firstChild.textContent = (ask.many ? (isOn ? '☑ ' : '☐ ') : '') + (c.recommended ? '★ ' : '') + c.label
    })
    tell('')
  }
  note.oninput = () => tell('')

  // claude.ai sends only on a real click or key press. Anything else leaves the answer in the message box.
  const give = async (text, short) => {
    try {
      await window.sendPrompt(text)
    } catch {
      return tell("That didn't send. Type your answer in the message box.")
    }
    const off = ask.choices.filter((_, i) => !picks.includes(i)).map(c => c.label).join(', ')
    const done = el('div')
    const again = el('button', 'more', 'Not sent? Press Enter. Click here to answer again.')
    again.onclick = () => done.replaceWith(form)
    done.append(el('div', 'say sent', '✓ Sent: ' + short), el('div', 'say other', off ? 'Other choices: ' + off : ''), again)
    form.replaceWith(done)
  }
  const send = el('button', 'send', 'Send')
  send.onclick = () => {
    const said = note.value.trim()
    if (!picks.length && !said) return tell('Select a choice or type an answer first.')
    void give(answerText(ask, picks, said, []), ask.choices.filter((_, i) => picks.includes(i)).map(c => c.label).join(', ') || said)
  }
  note.onkeydown = e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
    e.preventDefault()
    // Enter in an empty box would send the choice he picked, maybe by accident. Send does that.
    if (note.value.trim()) send.click()
  }
  const more = el('button', 'more', 'Explain this more')
  more.onclick = () => void give(['Explain this more simply, then ask me again.', note.value.trim(), 'Re: ' + ask.question].filter(Boolean).join('\n\n'), 'Explain this more')
  const foot = form.appendChild(el('div', 'foot'))
  foot.append(send, more, say)
  mark()
  src.after(card)
})()
