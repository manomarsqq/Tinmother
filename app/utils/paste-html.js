// Turns the rich text a word processor puts on the clipboard (Google Docs,
// Word, LibreOffice, a web page) into the BBCode the post editor uses.
//
// Why: the post editor is a plain text box, so a normal paste only gets the
// clipboard's plain text. Google Docs and Word mark paragraphs with spacing
// rather than blank lines, so in plain text the paragraphs run together on the
// forum and in the AO3 output (which starts a paragraph at a blank line), and
// bold, italics and links are lost.
//
// The rules:
// - Every paragraph (<p>, heading, quote) is followed by a blank line. Empty
//   paragraphs between them (pressing Enter twice) count once, so a doc with
//   blank lines and one without come out the same; a bigger gap stays bigger.
// - A line break inside a paragraph (Shift+Enter) stays a single line break.
// - <div> lines (code editors, some web pages) are single lines.
// - Bold, italic, underline, strikethrough, links, lists, headings, centred
//   and right-aligned paragraphs become BBCode. Colours, fonts and sizes are
//   left out: Google Docs sets black Arial 11pt on every word, which would
//   look wrong in dark mode and on the forums.
//
// It parses the HTML itself (no DOM needed), so it also runs under node --test.

var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1 };
var SKIP = { head: 1, style: 1, script: 1, title: 1, template: 1, xml: 1, noscript: 1, svg: 1, object: 1 };
var PARAGRAPHS = { p: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, blockquote: 1, pre: 1, section: 1, article: 1, header: 1, footer: 1, aside: 1, figure: 1, figcaption: 1, dd: 1, dt: 1, address: 1 };
var LINES = { div: 1, tr: 1, center: 1, main: 1, nav: 1, form: 1, fieldset: 1, dl: 1, table: 1, tbody: 1, thead: 1, tfoot: 1 };
var NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', sbquo: '‚', bdquo: '„',
  hellip: '…', mdash: '—', ndash: '–', minus: '−', middot: '·', bull: '•',
  copy: '©', reg: '®', trade: '™', deg: '°', times: '×', divide: '÷',
  laquo: '«', raquo: '»', lsaquo: '‹', rsaquo: '›', iexcl: '¡', iquest: '¿',
  shy: '­', zwj: '‍', zwnj: '‌', eacute: 'é', egrave: 'è', aacute: 'á',
  agrave: 'à', oacute: 'ó', uacute: 'ú', iacute: 'í', ntilde: 'ñ', ccedil: 'ç',
  uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', euro: '€', pound: '£', yen: '¥',
  cent: '¢', sect: '§', para: '¶', dagger: '†', Dagger: '‡', prime: '′', Prime: '″'
};

function extend(base, extra) {
  var out = {};
  var key;
  for (key in base) { if (base.hasOwnProperty(key)) { out[key] = base[key]; } }
  for (key in extra) { if (extra.hasOwnProperty(key)) { out[key] = extra[key]; } }
  return out;
}

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, function (whole, code) {
    if (code.charAt(0) === '#') {
      var n = code.charAt(1).toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      if (!n || n > 0x10ffff) { return whole; }
      if (n < 0x10000) { return String.fromCharCode(n); }
      n -= 0x10000;
      return String.fromCharCode(0xd800 + (n >> 10), 0xdc00 + (n & 0x3ff));
    }
    return Object.prototype.hasOwnProperty.call(NAMED, code) ? NAMED[code] : whole;
  });
}

function parseAttrs(source) {
  var attrs = {};
  var re = /([^\s=\/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  var m;
  while ((m = re.exec(source))) {
    var value = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
    attrs[m[1].toLowerCase()] = decodeEntities(value);
  }
  return attrs;
}

// A small forgiving HTML parser: returns a tree of
// { tag, attrs, children } and { text } nodes.
export function parseHtml(html) {
  var root = { tag: '#root', attrs: {}, children: [] };
  var stack = [root];
  var re = /<!--[\s\S]*?-->|<!\[[\s\S]*?\]>|<![^>]*>|<\?[^>]*>|<\/([a-z][\w:-]*)\s*>|<([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  var last = 0;
  var m;
  function top() { return stack[stack.length - 1]; }
  function addText(text) {
    if (text) { top().children.push({ text: decodeEntities(text) }); }
  }
  while ((m = re.exec(html))) {
    addText(html.slice(last, m.index));
    last = re.lastIndex;
    if (m[1]) {
      var closing = m[1].toLowerCase();
      for (var i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === closing) {
          stack.length = i;
          break;
        }
      }
    } else if (m[2]) {
      var tag = m[2].toLowerCase();
      var node = { tag: tag, attrs: parseAttrs(m[3] || ''), children: [] };
      // A new paragraph or list item ends an open one, as browsers do.
      if ((tag === 'p' || PARAGRAPHS[tag]) && top().tag === 'p') { stack.pop(); }
      if (tag === 'li') {
        for (var j = stack.length - 1; j > 0; j--) {
          if (stack[j].tag === 'ul' || stack[j].tag === 'ol') { break; }
          if (stack[j].tag === 'li') { stack.length = j; break; }
        }
      }
      top().children.push(node);
      if (SKIP[tag]) {
        // Skip the contents of <style>, <script> and the like.
        var end = html.toLowerCase().indexOf('</' + tag, re.lastIndex);
        re.lastIndex = last = end < 0 ? html.length : end;
        continue;
      }
      if (!VOID[tag] && !/\/\s*$/.test(m[3] || '')) { stack.push(node); }
    }
  }
  addText(html.slice(last));
  return root;
}

function styleOf(node) {
  var out = {};
  String(node.attrs.style || '').split(';').forEach(function (rule) {
    var at = rule.indexOf(':');
    if (at > 0) {
      out[rule.slice(0, at).trim().toLowerCase()] = rule.slice(at + 1).trim().toLowerCase();
    }
  });
  return out;
}

function isBoldWeight(weight) {
  if (weight === 'bold' || weight === 'bolder') { return true; }
  if (weight === 'normal' || weight === 'lighter') { return false; }
  var n = parseInt(weight, 10);
  return isNaN(n) ? null : n >= 600;
}

// The inline formatting a node gives its text, from its parent's.
function inlineFormat(node, parent) {
  var tag = node.tag;
  var style = styleOf(node);
  var fmt = { b: parent.b, i: parent.i, u: parent.u, s: parent.s, href: parent.href, pre: parent.pre, sub: parent.sub, sup: parent.sup };
  if (tag === 'b' || tag === 'strong' || /^h[1-6]$/.test(tag) || tag === 'th') { fmt.b = true; }
  if (tag === 'i' || tag === 'em' || tag === 'cite' || tag === 'dfn' || tag === 'var') { fmt.i = true; }
  if (tag === 'u' || tag === 'ins') { fmt.u = true; }
  if (tag === 's' || tag === 'strike' || tag === 'del') { fmt.s = true; }
  if (tag === 'sub') { fmt.sub = true; }
  if (tag === 'sup') { fmt.sup = true; }
  if (style['font-weight'] !== undefined) {
    var bold = isBoldWeight(style['font-weight']);
    if (bold !== null) { fmt.b = bold; }
  }
  if (style['font-style'] !== undefined) { fmt.i = /italic|oblique/.test(style['font-style']); }
  var deco = style['text-decoration-line'] !== undefined ? style['text-decoration-line'] : style['text-decoration'];
  if (deco !== undefined) {
    fmt.u = /underline/.test(deco);
    fmt.s = /line-through/.test(deco);
  }
  if (style['vertical-align'] === 'super') { fmt.sup = true; }
  if (style['vertical-align'] === 'sub') { fmt.sub = true; }
  if (style['white-space'] !== undefined) { fmt.pre = /pre/.test(style['white-space']); }
  if (tag === 'pre' || tag === 'textarea') { fmt.pre = true; }
  if (tag === 'a' && node.attrs.href) {
    var href = node.attrs.href.trim();
    // Google Docs from a shared link wraps links in its own redirect.
    var redirect = /^https?:\/\/www\.google\.com\/url\?(?:[^#]*&)?q=([^&#]+)/.exec(href);
    if (redirect) {
      try { href = decodeURIComponent(redirect[1]); } catch (e) { /* keep it */ }
    }
    if (/^(https?:|mailto:)/i.test(href)) { fmt.href = href; }
  }
  return fmt;
}

var ORDER = ['href', 'b', 'i', 'u', 's', 'sub', 'sup'];

function openTag(key, run) {
  if (key === 'href') { return '[URL=' + run.href.replace(/]/g, '%5D') + ']'; }
  return '[' + key.toUpperCase() + ']';
}

function closeTag(key) {
  return key === 'href' ? '[/URL]' : '[/' + key.toUpperCase() + ']';
}

// Writes a paragraph's runs of text as BBCode, opening and closing tags only
// where the formatting changes.
function runsToBBCode(runs) {
  var out = '';
  var open = [];
  runs.forEach(function (run) {
    if (run.text === '\n') {
      // Close before a line break and reopen after: tidier, and a forum
      // never sees a tag that spans lines.
      for (var c = open.length - 1; c >= 0; c--) { out += closeTag(open[c].key); }
      open = [];
      out += '\n';
      return;
    }
    // Spaces at the edges of a run go outside its tags.
    var want = ORDER.filter(function (key) { return run[key] && (key !== 'u' || !run.href); });
    var keep = 0;
    while (keep < open.length && keep < want.length && open[keep].key === want[keep] &&
      (want[keep] !== 'href' || open[keep].href === run.href)) {
      keep++;
    }
    var text = run.text;
    if (keep < open.length || keep < want.length) {
      var lead = /^\s*/.exec(text)[0];
      if (lead.length < text.length) {
        out += lead;
        text = text.slice(lead.length);
      }
    }
    for (var i = open.length - 1; i >= keep; i--) { out += closeTag(open[i].key); }
    open.length = keep;
    for (var j = keep; j < want.length; j++) {
      out += openTag(want[j], run);
      open.push({ key: want[j], href: run.href });
    }
    out += text;
  });
  for (var k = open.length - 1; k >= 0; k--) { out += closeTag(open[k].key); }
  // A tag that only holds spaces is noise; trailing spaces go outside tags.
  var previous;
  do {
    previous = out;
    out = out.replace(/\[(B|I|U|S|SUB|SUP)\](\s*)\[\/\1\]/g, '$2')
      .replace(/(\s+)((?:\[\/(?:B|I|U|S|SUB|SUP|URL)\])+)/g, '$2$1');
  } while (out !== previous);
  return out;
}

function isLink(run, text) {
  return run.href && run.href.replace(/^mailto:/i, '') === text.trim();
}

export function htmlToBBCode(html) {
  var root = parseHtml(String(html || ''));
  var blocks = [];   // { text, sep: 'para' | 'line', gap }
  var runs = [];
  var gap = 0;
  var pendingSep = 'para';
  var listDepth = 0;

  function hasText() {
    return runs.some(function (run) { return /[^\s ]/.test(run.text); });
  }

  // Ends the current paragraph. `sep` is how it's set off from the one before.
  function flush(wrapper) {
    if (hasText()) {
      while (runs.length && runs[runs.length - 1].text === '\n') { runs.pop(); }
      // Plain [URL] when the text is the address itself.
      var text = runsToBBCode(runs.map(function (run) {
        return isLink(run, run.text) ?
          extend(run, { href: null, u: false, text: '[URL]' + run.text.trim() + '[/URL]' }) : run;
      }));
      text = text.replace(/^[ \t ]+|[ \t ]+$/g, '').replace(/[ \t]+\n|\n[ \t]+/g, '\n');
      if (wrapper) { text = wrapper[0] + text + wrapper[1]; }
      blocks.push({ text: text, sep: pendingSep, gap: gap });
      gap = 0;
    } else if (runs.length && pendingSep === 'para' && !listDepth) {
      gap++;
    }
    runs = [];
  }

  function pushRaw(text, sep) {
    blocks.push({ text: text, sep: sep, gap: gap });
    gap = 0;
  }

  function addText(text, fmt) {
    if (!fmt.pre) {
      text = text.replace(/[ \t\r\n\f]+/g, ' ');
      // Collapse a space at the start of a paragraph or after another space.
      var before = runs.length ? runs[runs.length - 1].text : '\n';
      if (/[ \n]$/.test(before)) { text = text.replace(/^ /, ''); }
    } else {
      text = text.replace(/\r\n?/g, '\n').replace(/\u000b/g, '\n');
    }
    if (!text) { return; }
    var parts = text.split('\n');
    parts.forEach(function (part, n) {
      if (n > 0) { runs.push({ text: '\n' }); }
      if (part) {
        runs.push({ text: part, b: fmt.b, i: fmt.i, u: fmt.u, s: fmt.s, href: fmt.href, sub: fmt.sub, sup: fmt.sup });
      }
    });
  }

  function alignment(node) {
    var align = (styleOf(node)['text-align'] || node.attrs.align || '').toLowerCase();
    if (node.tag === 'center' || align === 'center') { return ['[CENTER]', '[/CENTER]']; }
    if (align === 'right' || align === 'end') { return ['[RIGHT]', '[/RIGHT]']; }
    return null;
  }

  function walk(node, fmt) {
    node.children.forEach(function (child) {
      if (child.text !== undefined) {
        addText(child.text, fmt);
        return;
      }
      var tag = child.tag;
      if (SKIP[tag] || tag === 'img' || tag === 'input' || tag === 'button' || tag === 'select') { return; }
      if (styleOf(child).display === 'none') { return; }
      var inner = inlineFormat(child, fmt);
      if (tag === 'br') {
        if (/Apple-interchange-newline/.test(child.attrs['class'] || '')) { return; }
        if (hasText()) {
          runs.push({ text: '\n' });
        } else if (!listDepth) {
          // A <br> between paragraphs is an empty line (Google Docs).
          runs = [];
          gap++;
        }
        return;
      }
      if (tag === 'hr') {
        flush();
        pushRaw('[HR][/HR]', 'para');
        pendingSep = 'para';
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        flush();
        var ordered = tag === 'ol' || /decimal|alpha|roman/.test(styleOf(child)['list-style-type'] || '');
        pushRaw(ordered ? '[LIST=1]' : '[LIST]', listDepth ? 'line' : 'para');
        listDepth++;
        walk(child, inner);
        flush();
        listDepth--;
        pushRaw('[/LIST]', 'line');
        pendingSep = 'para';
        return;
      }
      if (tag === 'li') {
        flush();
        pendingSep = 'line';
        runs.push({ text: '[*]' });
        walk(child, inner);
        if (runs.length === 1 && runs[0].text === '[*]') { runs = []; }
        flush();
        pendingSep = 'line';
        return;
      }
      if (/^h[1-6]$/.test(tag) && !listDepth) {
        flush();
        pendingSep = 'para';
        var level = Math.min(3, Math.max(1, parseInt(tag.charAt(1), 10) - (tag === 'h1' ? 0 : 1)));
        // Headings are bold already; [HEADING] does that itself.
        var plain = extend(inner, { b: false });
        walk(child, plain);
        flush(['[HEADING=' + level + ']', '[/HEADING]']);
        pendingSep = 'para';
        return;
      }
      if (PARAGRAPHS[tag] || (LINES[tag] && !listDepth)) {
        var isPara = !!PARAGRAPHS[tag];
        if (listDepth) {
          // A <p> inside a list item (Google Docs) is just the item's text.
          walk(child, inner);
          return;
        }
        flush();
        if (isPara) { pendingSep = 'para'; }
        var hasBlocks = child.children.some(function (c) { return c.tag && (PARAGRAPHS[c.tag] || LINES[c.tag] || c.tag === 'ul' || c.tag === 'ol' || /^h[1-6]$/.test(c.tag)); });
        var wrap = hasBlocks ? null : alignment(child);
        walk(child, inner);
        flush(wrap);
        // After a paragraph comes a blank line; after a <div> line, a newline.
        pendingSep = isPara ? 'para' : 'line';
        return;
      }
      if (tag === 'td' || tag === 'th') {
        walk(child, inner);
        addText(' ', inner);
        return;
      }
      walk(child, inner);
    });
  }

  walk(root, { b: false, i: false, u: false, s: false, href: null, pre: false, sub: false, sup: false });
  flush();

  var out = '';
  blocks.forEach(function (block, n) {
    if (n > 0) {
      out += block.sep === 'para' ? '\n\n' : '\n';
      if (block.gap > 1 || (block.sep === 'line' && block.gap > 0)) {
        out += new Array(block.gap + (block.sep === 'para' ? 0 : 1)).join('\n');
      }
    }
    out += block.text;
  });
  return out;
}

// Whether a paste is worth converting: true when the clipboard's HTML says
// more than its plain text does (paragraphs, bold, links...).
export function pasteText(html, plain) {
  if (!html || !/<[a-z]/i.test(html)) { return null; }
  var converted;
  try {
    converted = htmlToBBCode(html);
  } catch (e) {
    return null;
  }
  if (!converted.replace(/\s/g, '')) { return null; }
  var normalise = function (text) { return String(text || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').trim(); };
  return normalise(converted) === normalise(plain) ? null : converted;
}
