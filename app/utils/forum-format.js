// Generates forum-style interlude output from a plain snapshot of a document.
// No Ember dependency, so it can be tested directly with Node.
//
// Snapshot shape:
// {
//   title, forumName, postsPerPage,
//   perspective: user|null,
//   threads: [{ name, location, startPage, endPage, isPrivate, op: post, replies: [post] }]
// }
// A thread with isPrivate set is a private message conversation: name is its
// subject, op is the first message, and location and pages are ignored.
// user = { id, name, tags: [{ id, name }] }
// post = { user: user|null, date: 'Jan 1, 2011', content: 'raw BBCode' }

export var DEFAULT_FORUM_NAME = 'Parahumans Online';

// ---------------------------------------------------------------------------
// Colours and fonts. XenForo's editor (SpaceBattles, Sufficient Velocity,
// Questionable Questing) offers this palette and writes [COLOR=rgb(r, g, b)].
export var EDITOR_COLORS = [
  [97, 189, 109], [26, 188, 156], [84, 172, 210], [44, 130, 201], [147, 101, 184], [71, 85, 119], [204, 204, 204],
  [65, 168, 95], [0, 168, 133], [61, 142, 185], [41, 105, 176], [85, 57, 130], [40, 50, 78], [0, 0, 0],
  [247, 218, 100], [251, 160, 38], [235, 107, 86], [226, 80, 65], [163, 143, 132], [239, 239, 239], [255, 255, 255],
  [250, 197, 28], [243, 121, 52], [209, 72, 65], [184, 49, 47], [124, 112, 107], [209, 213, 216]
];

// The fonts XenForo's editor offers, with fallbacks.
export var EDITOR_FONTS = [
  { name: 'Arial', stack: 'Arial, Helvetica, sans-serif' },
  { name: 'Book Antiqua', stack: '"Book Antiqua", Palatino, serif' },
  { name: 'Courier New', stack: '"Courier New", Courier, monospace' },
  { name: 'Georgia', stack: 'Georgia, serif' },
  { name: 'Tahoma', stack: 'Tahoma, Geneva, sans-serif' },
  { name: 'Times New Roman', stack: '"Times New Roman", Times, serif' },
  { name: 'Trebuchet MS', stack: '"Trebuchet MS", Helvetica, sans-serif' },
  { name: 'Verdana', stack: 'Verdana, Geneva, sans-serif' }
];

var NAMED_COLORS = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
  yellow: [255, 255, 0], orange: [255, 165, 0], purple: [128, 0, 128], pink: [255, 192, 203], brown: [165, 42, 42],
  gray: [128, 128, 128], grey: [128, 128, 128], silver: [192, 192, 192], maroon: [128, 0, 0], navy: [0, 0, 128],
  teal: [0, 128, 128], olive: [128, 128, 0], lime: [0, 255, 0], aqua: [0, 255, 255], cyan: [0, 255, 255],
  fuchsia: [255, 0, 255], magenta: [255, 0, 255], gold: [255, 215, 0], indigo: [75, 0, 130], violet: [238, 130, 238],
  crimson: [220, 20, 60], darkred: [139, 0, 0], darkblue: [0, 0, 139], darkgreen: [0, 100, 0], orangered: [255, 69, 0],
  skyblue: [135, 206, 235], lightblue: [173, 216, 230], lightgreen: [144, 238, 144], darkorange: [255, 140, 0],
  turquoise: [64, 224, 208], salmon: [250, 128, 114], tomato: [255, 99, 71], coral: [255, 127, 80],
  khaki: [240, 230, 140], beige: [245, 245, 220], tan: [210, 180, 140], lavender: [230, 230, 250],
  darkgray: [169, 169, 169], darkgrey: [169, 169, 169], lightgray: [211, 211, 211], lightgrey: [211, 211, 211]
};

function hex2(n) { return (n < 16 ? '0' : '') + n.toString(16); }
function toHex(rgb) { return '#' + hex2(rgb[0]) + hex2(rgb[1]) + hex2(rgb[2]); }

// [r, g, b] for a colour XenForo accepts, or null.
export function parseColor(color) {
  color = String(color || '').trim().replace(/^["']|["']$/g, '').toLowerCase();
  var m;
  if ((m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(color))) {
    return [parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16), parseInt(m[3] + m[3], 16)];
  }
  if ((m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(color))) {
    return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  }
  if ((m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(color))) {
    return [m[1], m[2], m[3]].map(function (v) { return Math.min(255, parseInt(v, 10)); });
  }
  return NAMED_COLORS[color] ? NAMED_COLORS[color].slice() : null;
}

// AO3 drops inline styles, so on AO3 a colour is a work skin class. The skin
// has one per XenForo palette colour plus a 6×6×6 grid; any other colour gets
// the nearest of those.
export var AO3_PALETTE = (function () {
  var seen = {};
  var out = [];
  var add = function (rgb) {
    var h = toHex(rgb);
    if (!seen[h]) { seen[h] = true; out.push(h); }
  };
  var levels = [0, 51, 102, 153, 204, 255];
  EDITOR_COLORS.forEach(add);
  levels.forEach(function (r) { levels.forEach(function (g) { levels.forEach(function (b) { add([r, g, b]); }); }); });
  return out;
})();

export function ao3ColorClass(color) {
  var rgb = parseColor(color);
  if (!rgb) { return null; }
  var best = null;
  var bestDistance = Infinity;
  AO3_PALETTE.forEach(function (h) {
    var c = parseColor(h);
    var d = 2 * Math.pow(c[0] - rgb[0], 2) + 4 * Math.pow(c[1] - rgb[1], 2) + 3 * Math.pow(c[2] - rgb[2], 2);
    if (d < bestDistance) { bestDistance = d; best = h; }
  });
  return 'fm-c-' + best.slice(1);
}

export function fontSlug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// A work skin class for one of the editor's fonts, or null.
export function ao3FontClass(font) {
  var slug = fontSlug(String(font || '').trim().replace(/^["']|["']$/g, ''));
  return EDITOR_FONTS.some(function (f) { return fontSlug(f.name) === slug; }) ? 'fm-font-' + slug : null;
}

export var PLACEHOLDER_USER = 'Placeholder_User';

// Colors chosen to stay readable on both dark and light XenForo styles.
export var BB_PALETTE = ['#e0533d', '#e68a1e', '#c9a227', '#4caf50', '#1fa59a',
  '#3a8fd6', '#7a6ff0', '#c55bd1', '#e04f8b', '#8d9aa6'];
var BB_MUTED = '#8c8c8c';

// One entry per theme. The AO3 work skin and the in-app forum preview are both
// generated from these, so a new theme only needs adding here.
export var THEMES = {
  midnight: {
    name: 'Midnight',
    label: 'Midnight (dark navy)',
    page: '#161b22', block: '#1d232c', user: '#20272f', header: '#10151c', headerText: '#e8edf3',
    border: '#2f3946', text: '#d6dbe1', muted: '#8a95a3', accent: '#6aa6e8', accentText: '#0d1117',
    notice: '#1f2a38', quote: '#232b36', tab: '#1b2532'
  },
  graphite: {
    name: 'Graphite',
    label: 'Graphite (dark grey)',
    page: '#1b1b1b', block: '#242424', user: '#2a2a2a', header: '#141414', headerText: '#f0f0f0',
    border: '#3a3a3a', text: '#dddddd', muted: '#929292', accent: '#e0a040', accentText: '#1b1b1b',
    notice: '#2d2a24', quote: '#2c2c2c', tab: '#222222'
  },
  blackgreen: {
    name: 'Blackened Green',
    label: 'Blackened Green (near-black with green)',
    page: '#0c110d', block: '#131a15', user: '#172019', header: '#070b08', headerText: '#e2f2e6',
    border: '#233229', text: '#d4e4d8', muted: '#7e9484', accent: '#4cc76f', accentText: '#07110a',
    notice: '#15241a', quote: '#18231b', tab: '#0f1711'
  },
  ocean: {
    name: 'Ocean',
    label: 'Ocean (dark teal)',
    page: '#0f1a1c', block: '#142225', user: '#182a2d', header: '#0a1214', headerText: '#e0f2f3',
    border: '#24393d', text: '#d3e6e8', muted: '#7f9a9e', accent: '#2ec4c4', accentText: '#071213',
    notice: '#15292c', quote: '#182c2f', tab: '#0f1d20'
  },
  violet: {
    name: 'Violet',
    label: 'Violet (dark purple)',
    page: '#17141f', block: '#1e1a29', user: '#231e30', header: '#100d17', headerText: '#ece6f7',
    border: '#342c47', text: '#dcd5ea', muted: '#958ba8', accent: '#a37cf0', accentText: '#120e1a',
    notice: '#241d36', quote: '#251f33', tab: '#1a1524'
  },
  crimson: {
    name: 'Crimson',
    label: 'Crimson (dark red)',
    page: '#1a1214', block: '#221719', user: '#281b1e', header: '#120c0d', headerText: '#f3e4e6',
    border: '#3b2629', text: '#e6d6d8', muted: '#a08a8e', accent: '#e0485a', accentText: '#ffffff',
    notice: '#2c1a1d', quote: '#2a1c1f', tab: '#1c1214'
  },
  ember: {
    name: 'Ember',
    label: 'Ember (dark warm)',
    page: '#1c1814', block: '#25201b', user: '#2a241e', header: '#14110e', headerText: '#f1e7da',
    border: '#3d342b', text: '#e3dace', muted: '#9c8f80', accent: '#de8a3a', accentText: '#1c1814',
    notice: '#30271e', quote: '#2d2620', tab: '#211c17'
  },
  daylight: {
    name: 'Daylight',
    label: 'Daylight (light blue)',
    page: '#f3f5f8', block: '#ffffff', user: '#f5f8fc', header: '#185886', headerText: '#ffffff',
    border: '#d8dee8', text: '#141414', muted: '#7d8693', accent: '#2577b1', accentText: '#ffffff',
    notice: '#eef4fa', quote: '#f5f7fa', tab: '#2d6a96'
  }
};

export var DEFAULT_THEME = 'midnight';

// ---------------------------------------------------------------------------
// Helpers

export function hashString(str) {
  var h = 0;
  str = String(str || '');
  for (var i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function escapeHtml(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function numToWord(num) {
  num = parseInt(num, 10);
  var a = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var b = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  if (isNaN(num) || num < 1 || num > 99) { return String(num); }
  var word = num < 20 ? a[num] : b[Math.floor(num / 10)] + (num % 10 ? '-' + a[num % 10] : '');
  return word.charAt(0).toUpperCase() + word.substring(1);
}

function userName(user) {
  return user && user.name ? user.name : PLACEHOLDER_USER;
}

function sameUser(a, b) {
  if (!a || !b) { return false; }
  if (a.id !== undefined && b.id !== undefined) { return a.id === b.id; }
  return a.name === b.name;
}

function initial(name) {
  var match = /[A-Za-z0-9]/.exec(name || '');
  return match ? match[0].toUpperCase() : '?';
}

export function avatarIndex(name) {
  return hashString(name) % BB_PALETTE.length;
}

// Some PHO tags deserve a special banner color, like XenForo staff banners.
export function bannerKind(tagName) {
  var name = String(tagName || '');
  if (/banned/i.test(name)) { return 'banned'; }
  if (/moderator|admin/i.test(name)) { return 'mod'; }
  if (/verified/i.test(name)) { return 'verified'; }
  return null;
}

function bannerColor(tagName) {
  var kind = bannerKind(tagName);
  if (kind === 'banned') { return '#8a8a8a'; }
  if (kind === 'mod') { return '#d64545'; }
  if (kind === 'verified') { return '#3a8fd6'; }
  return BB_PALETTE[hashString(tagName) % BB_PALETTE.length];
}

// Everyone in a private conversation, in the order they first wrote, then
// the inbox owner if they haven't written yet.
export function pmParticipants(thread, perspective) {
  var people = [];
  var add = function (user) {
    if (!user) { return; }
    for (var i = 0; i < people.length; i++) {
      if (sameUser(people[i], user)) { return; }
    }
    people.push(user);
  };
  add(thread.op && thread.op.user);
  (thread.replies || []).forEach(function (post) { add(post.user); });
  add(perspective);
  return people;
}

// "from Bagrat", or "to Bagrat, Weld" when the inbox owner started it.
export function pmHeadline(thread, perspective) {
  var opener = thread.op && thread.op.user;
  if (opener && sameUser(opener, perspective)) {
    var others = pmParticipants(thread, null).filter(function (user) {
      return !sameUser(user, perspective);
    });
    if (others.length) {
      return 'to ' + others.map(userName).join(', ');
    }
  }
  return 'from ' + userName(opener);
}

function locationParts(location) {
  return String(location || '').split('►').map(function (s) { return s.trim(); }).filter(function (s) { return s; });
}

// ---------------------------------------------------------------------------
// Paging. Mirrors the rules in the thread-page-header/footer components: when
// the thread starts on page 1 the OP takes the first slot of that page.

export function threadLayout(thread, postsPerPage) {
  var ppp = Math.max(1, parseInt(postsPerPage, 10) || 10);
  var startPage = Math.max(1, parseInt(thread.startPage, 10) || 1);
  var offset = startPage === 1 ? 1 : 0;
  var replies = thread.replies || [];

  var lastPage = replies.length ?
    Math.floor((replies.length - 1 + offset) / ppp + startPage) : startPage;
  var endPage = Math.max(parseInt(thread.endPage, 10) || 1, lastPage, startPage);

  var pages = [];
  var current = null;
  replies.forEach(function (post, index) {
    var page = Math.floor((index + offset) / ppp + startPage);
    if (!current || current.page !== page) {
      current = { page: page, posts: [] };
      pages.push(current);
    }
    current.posts.push({ post: post, number: (startPage - 1) * ppp + index + 1 + offset });
  });

  return { startPage: startPage, endPage: endPage, pages: pages, opOnFirstPage: startPage === 1 };
}

// XenForo-style page list: 1 … 4 5 [6] 7 8 … 20
export function pageList(current, total) {
  var pages = [];
  var addRange = function (from, to) {
    for (var i = from; i <= to; i++) { pages.push(i); }
  };
  if (total <= 9) {
    addRange(1, total);
    return pages;
  }
  var from = Math.max(2, current - 2);
  var to = Math.min(total - 1, current + 2);
  pages.push(1);
  if (from > 2) { pages.push('…'); }
  addRange(from, to);
  if (to < total - 1) { pages.push('…'); }
  pages.push(total);
  return pages;
}

var VIEWING_LINES = [
  'Threads you have replied to',
  'AND Threads that have new replies',
  'OR private message conversations with new replies',
  'Thread OP is displayed.',
  null, // posts per page, filled in
  'Last ten messages in private message history.',
  'Threads and private messages are ordered chronologically.'
];

function viewingLines(snapshot) {
  return VIEWING_LINES.map(function (line) {
    return line === null ? numToWord(snapshot.postsPerPage) + ' posts per page' : line;
  });
}

// ---------------------------------------------------------------------------
// Avatars. "initials" matches XenForo's default letter avatars; on the forum
// it's a DiceBear image, on AO3 the work skin draws the same block in CSS.

export var AVATAR_STYLES = [
  { key: 'initials', name: 'Initials', label: 'A coloured square with the first letter, like XenForo\'s default avatars.' },
  { key: 'identicon', name: 'Identicon', label: 'A generated geometric pattern, different for every username.' },
  { key: 'thumbs', name: 'Cartoon', label: 'A generated cartoon face, different for every username.' },
  { key: 'letter', name: 'Text', label: 'A big coloured letter. No images, nothing loaded from other sites.' }
];
export var DEFAULT_AVATAR_STYLE = 'initials';

function avatarStyle(style) {
  for (var i = 0; i < AVATAR_STYLES.length; i++) {
    if (AVATAR_STYLES[i].key === style) { return style; }
  }
  return DEFAULT_AVATAR_STYLE;
}

// A stable avatar image URL for a username, or null for the text style.
export function avatarUrl(name, style) {
  style = avatarStyle(style);
  if (style === 'letter') { return null; }
  var url = 'https://api.dicebear.com/9.x/' + style + '/png?seed=' + encodeURIComponent(name) + '&size=128';
  if (style === 'initials') {
    url += '&chars=1&textColor=ffffff&backgroundColor=' + BB_PALETTE[avatarIndex(name)].substring(1);
  }
  return url;
}

// A member's own profile picture, from the editor. Any web address works for
// the forum; AO3 is stricter (see ao3ImageUrl).
export function customAvatarUrl(user) {
  var url = String((user && user.avatarUrl) || '').trim();
  return /^https?:\/\/[^\s\[\]"]+$/i.test(url) ? url : null;
}

// AO3 only lets a work skin load an image from a plain address on a domain it
// knows, ending in .jpg, .jpeg, .png or .gif, with no query string
// (URL_FUNCTION_REGEX in otwarchive's lib/css_cleaner.rb).
var AO3_TLDS = ('ac ad ae aero af ag ai al am an ao aq ar arpa as asia at au aw ax az ba bb bd be bf bg bh bi biz bj bm bn ' +
  'bo br bs bt bv bw by bz ca cat cc cd cf cg ch ci ck cl cm cn co com coop cr cu cv cx cy cz de dj dk dm do dz ec edu ee ' +
  'eg er es et eu fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gov gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il ' +
  'im in info int io iq ir is it je jm jo jobs jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc ' +
  'md me mg mh mil mk ml mm mn mo mobi mp mq mr ms mt mu museum mv mw mx my mz na name nc ne net nf ng ni nl no np nr nu nz ' +
  'om org pa pe pf pg ph pk pl pm pn pr pro ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr st ' +
  'su sv sy sz tc td tel tf tg th tj tk tl tm tn to tp tr travel tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn vu wf ws ' +
  'xn xxx ye yt za zm zw').split(' ');
var AO3_IMAGE_URL = new RegExp('^https?://\\w[\\w\\-.]+\\.(' + AO3_TLDS.join('|') + ')/[\\w\\-./]*[\\w\\-]\\.(jpg|jpeg|png|gif)$');

export function ao3ImageUrl(url) {
  url = String(url || '').trim();
  return AO3_IMAGE_URL.test(url) ? url : null;
}

// The work skin class that draws a member's picture over their letter avatar.
export function ao3AvatarClass(user) {
  var url = ao3ImageUrl(user && user.avatarUrl);
  return url ? 'fm-avi-' + hashString(url).toString(36) : null;
}

// Staff and banned users get their names coloured, like forum user groups.
function userKind(user) {
  var kind = null;
  ((user && user.tags) || []).forEach(function (tag) {
    var k = bannerKind(tag.name);
    if (k === 'banned' || (k === 'mod' && kind !== 'banned')) { kind = k; }
  });
  return kind;
}

// ---------------------------------------------------------------------------
// Forum BBCode (SpaceBattles / Sufficient Velocity / Questionable Questing).
// Uses BBCode that ships with XenForo 2.2+: TABLE, HEADING, HR, IMG width,
// SIZE, COLOR, ICODE, SPOILER, CENTER, LEFT, RIGHT. Things learned from a test
// post on a real XenForo forum:
//   - tables are full width, and short tables split their columns evenly, so
//     each page's posts share one table to keep the user column narrow
//   - [TH] cells are shaded and centred, which makes a good per-post header bar
//   - table cells are vertically centred, and BBCode can't change that
//   - [BGCOLOR] doesn't exist, so coloured avatars have to be images

var NBSP = '\u00a0';

function bbMuted(text, size) {
  return '[SIZE=' + (size || 2) + '][COLOR=' + BB_MUTED + ']' + text + '[/COLOR][/SIZE]';
}

function bbButton(label) {
  return '[ICODE]' + NBSP + label + NBSP + '[/ICODE]';
}

function bbPageNav(page, total) {
  var parts = [];
  if (page > 1) { parts.push(bbButton('‹ Prev')); }
  pageList(page, total).forEach(function (p) {
    if (p === '…') {
      parts.push('…');
    } else if (p === page) {
      parts.push('[B][COLOR=' + BB_PALETTE[5] + ']' + NBSP + p + NBSP + '[/COLOR][/B]');
    } else {
      parts.push(bbButton(p));
    }
  });
  if (page < total) { parts.push(bbButton('Next ›')); }
  return '[RIGHT][COLOR=' + BB_MUTED + ']Page ' + page + ' of ' + total + '[/COLOR]   [SIZE=4]' + parts.join(' ') + '[/SIZE][/RIGHT]';
}

function bbName(user) {
  var name = userName(user);
  var kind = userKind(user);
  if (kind === 'banned') { return '[COLOR=#8a8a8a][S]' + name + '[/S][/COLOR]'; }
  if (kind === 'mod') { return '[COLOR=#d64545]' + name + '[/COLOR]'; }
  return name;
}

function bbAvatar(name, style, px, user) {
  var url = customAvatarUrl(user) || avatarUrl(name, style);
  if (url) {
    return '[IMG width="' + px + 'px"]' + url + '[/IMG]';
  }
  var color = BB_PALETTE[avatarIndex(name)];
  return px > 48 ? '[SIZE=7][COLOR=' + color + '][B]' + initial(name) + '[/B][/COLOR][/SIZE]'
                 : '[COLOR=' + color + ']■[/COLOR]';
}

// User titles under the name: Original Poster in bold, staff/verified/banned
// in their banner colour, everything else muted.
function bbTags(user, op) {
  var tags = [];
  if (op) {
    tags.push('[B]Original Poster[/B]');
  }
  ((user && user.tags) || []).forEach(function (tag) {
    if (bannerKind(tag.name)) {
      tags.push('[B][COLOR=' + bannerColor(tag.name) + ']' + tag.name + '[/COLOR][/B]');
    } else {
      tags.push('[COLOR=' + BB_MUTED + ']' + tag.name + '[/COLOR]');
    }
  });
  return tags;
}

// The rows for one post. Posts on the same page share one [TABLE] so the
// columns stay the same width all the way down, like a real thread.
function bbPostRows(entry, thread, options) {
  var post = entry.post;
  var name = userName(post.user);
  var isOp = !thread.isPrivate && sameUser(post.user, thread.op && thread.op.user);
  var content = String(post.content || '').replace(/\s+$/, '');
  var tags = bbTags(post.user, isOp);
  var out = [];

  if (options.layout === 'stacked') {
    // Header bar: avatar, name and titles. Content below.
    out.push('[TR]');
    out.push('[TH][LEFT]' + bbAvatar(name, options.avatars, 40, post.user) + ' [B]' + bbName(post.user) + '[/B]' +
      (tags.length ? '   [SIZE=2]' + tags.join('  ·  ') + '[/SIZE]' : '') + '[/LEFT][/TH]');
    out.push('[/TR]');
    out.push('[TR]');
    out.push('[TD]' + bbMuted((post.date || '') + '  ·  #' + entry.number) + '\n\n' + content + '[/TD]');
    out.push('[/TR]');
  } else {
    // Header bar: date and post number. Then user column + content.
    out.push('[TR]');
    out.push('[TH][SIZE=2]' + (post.date || '') + '[/SIZE][/TH]');
    out.push('[TH][RIGHT][SIZE=2]#' + entry.number + '[/SIZE][/RIGHT][/TH]');
    out.push('[/TR]');
    out.push('[TR]');
    out.push('[TD][CENTER]' + bbAvatar(name, options.avatars, 64, post.user) + '\n' +
      '[B]' + bbName(post.user) + '[/B]' +
      (tags.length ? '\n[SIZE=2]' + tags.join('\n') + '[/SIZE]' : '') + '[/CENTER][/TD]');
    out.push('[TD]' + content + '[/TD]');
    out.push('[/TR]');
  }
  return out;
}

function bbPostTable(entries, thread, options) {
  var rows = [];
  entries.forEach(function (entry) {
    rows.push.apply(rows, bbPostRows(entry, thread, options));
  });
  return ['[TABLE]'].concat(rows, ['[/TABLE]']).join('\n');
}

// Every message of a conversation in one table, numbered from 1, with no
// pages: XenForo conversations rarely run past one page.
function conversationEntries(thread) {
  return [thread.op || {}].concat(thread.replies || []).map(function (post, i) {
    return { post: post, number: i + 1 };
  });
}

function bbConversation(thread, snapshot, opts) {
  var opener = thread.op && thread.op.user;
  var people = pmParticipants(thread, snapshot.perspective).map(userName);
  return [
    bbMuted('Inbox ► Conversations'),
    '[HEADING=2]✉ ' + (thread.name || '') + '[/HEADING]',
    bbMuted('Private conversation started by ' + userName(opener) + ', ' + ((thread.op && thread.op.date) || '') +
      '  ·  Participants: ' + people.join(', ')),
    bbPostTable(conversationEntries(thread), thread, opts)
  ];
}

export function forumBBCode(snapshot, options) {
  options = options || {};
  var opts = {
    layout: options.layout === 'stacked' ? 'stacked' : 'sidebar',
    avatars: avatarStyle(options.avatars)
  };
  var forumName = snapshot.forumName || DEFAULT_FORUM_NAME;
  var out = [];

  out.push('[TABLE]');
  out.push('[TR]');
  out.push('[TH][SIZE=5]' + forumName + '[/SIZE][/TH]');
  out.push('[/TR]');
  out.push('[TR]');
  out.push('[TD][B]Welcome to the ' + forumName + ' message boards.[/B]\n' +
    'You are currently logged in, [U]' + userName(snapshot.perspective) + '[/U]\n' +
    '[SPOILER="You are viewing"]\n' +
    viewingLines(snapshot).map(function (l) { return '• ' + l; }).join('\n') +
    '\n[/SPOILER][/TD]');
  out.push('[/TR]');
  out.push('[/TABLE]');

  (snapshot.threads || []).forEach(function (thread, threadIndex) {
    var info = threadLayout(thread, snapshot.postsPerPage);
    var parts = locationParts(thread.location);
    var opName = userName(thread.op && thread.op.user);
    var opEntry = { post: thread.op || {}, number: 1 };

    if (threadIndex > 0) {
      out.push('[HR][/HR]');
    }
    out.push('');
    if (thread.isPrivate) {
      out.push.apply(out, bbConversation(thread, snapshot, opts));
      return;
    }
    out.push(bbMuted('Forums ► Boards' + (parts.length ? ' ► ' + parts.join(' ► ') : '')));
    out.push('[HEADING=2]' + (thread.name || '') + '[/HEADING]');
    out.push(bbMuted('Discussion' + (parts.length ? " in '" + parts[parts.length - 1] + "'" : '') +
      ' started by ' + opName + ', ' + ((thread.op && thread.op.date) || '')));

    if (info.opOnFirstPage) {
      // The OP is the first post of page 1.
      out.push(bbPageNav(1, info.endPage));
      var firstPage = info.pages.length && info.pages[0].page === 1 ? info.pages[0].posts : [];
      out.push(bbPostTable([opEntry].concat(firstPage), thread, opts));
    } else {
      out.push(bbPostTable([opEntry], thread, opts));
    }

    info.pages.forEach(function (page, i) {
      if (info.opOnFirstPage && i === 0) { return; }
      out.push(bbPageNav(page.page, info.endPage));
      out.push(bbPostTable(page.posts, thread, opts));
    });

    var lastPage = info.pages.length ? info.pages[info.pages.length - 1].page : info.startPage;
    out.push(bbPageNav(lastPage, info.endPage));
  });

  return out.join('\n');
}

// ---------------------------------------------------------------------------
// AO3 chapter HTML + work skin.
//
// The HTML is Classic PHO's own markup: the same paragraphs, the same <br />
// line breaks, the same bold and underline. A reader with "Hide Creator's
// Style" on, or anyone reading an AO3 download (downloads leave work skins
// out), gets Classic PHO. The work skin rebuilds the forum from it:
//   - `fm-x` spans hold classic-only text ("Posted On", "►", brackets) and
//     `fm-br` line breaks; the skin hides both and lays the pieces of each
//     line out as blocks (the user column is a float, the title strip and the
//     tabs come out of the first paragraph with negative margins)
//   - forum-only text comes from the skin's ::before rules, so it isn't there
//     without the skin. AO3 only allows a fixed string in `content` (no
//     attr(), no counter()), so per-user text such as avatar letters, post
//     numbers and the forum name is spelled out with empty spans, one class
//     per character (see glyphs()). That keeps one skin good for any interlude.
//
// AO3 rules this respects: no `style` attributes (`align` is allowed, and is
// how the ■ lines are centred; a <dd> is the indent), no media queries or
// grid, and nothing for AO3's paragraph pass to change (see ao3Html). The
// tests check the hidden view against a separate transcription of Classic.

var GLYPH_PUNCT = {
  ' ': 'sp', '_': 'us', '-': 'hy', '.': 'dt', '\'': 'ap', '!': 'ex', '?': 'qm', '&': 'am',
  ':': 'co', ',': 'cm', '(': 'lp', ')': 'rp', '#': 'hs', '@': 'at', '/': 'sl', '+': 'pl'
};

// Lower-case class names only, in case anything on the way normalises case.
function glyphClass(ch) {
  if (/[a-z0-9]/.test(ch)) { return 'fm-g-' + ch; }
  if (/[A-Z]/.test(ch)) { return 'fm-g-u' + ch.toLowerCase(); }
  return GLYPH_PUNCT[ch] ? 'fm-g-' + GLYPH_PUNCT[ch] : null;
}

// Text that only the work skin shows. Characters without a glyph are dropped.
export function glyphs(text) {
  return String(text === null || text === undefined ? '' : text).split('').map(function (ch) {
    var cls = glyphClass(ch);
    return cls ? '<span class="' + cls + '"></span>' : '';
  }).join('');
}

// Classic-only text, hidden by the work skin. `html` must already be escaped.
function classicOnly(html) {
  return '<span class="fm-x">' + html + '</span>';
}

// Mirrors the thread-page-footer component: "1, 2, 3 ... 6, 7, 8 ... 18, 19, 20".
export function classicPageList(page, total) {
  var items = [];
  var i;
  if (page - 1 > 5) {
    items.push(1, 2, 3, '...', page - 2, page - 1, page);
  } else {
    for (i = 1; i <= page; i++) { items.push(i); }
  }
  if (total - page > 5) {
    items.push(page + 1, page + 2, '...', total - 2, total - 1, total);
  } else {
    for (i = page + 1; i <= total; i++) { items.push(i); }
  }
  return items;
}

function htmlPageHead(page, total) {
  return '<p class="fm-pagehead"><strong>' + classicOnly('(Showing ') +
    '<span class="fm-pagelabel">page ' + page + ' of ' + total + '</span>' + classicOnly(')') + '</strong></p>';
}

function htmlPageEnd(page, total) {
  var parts = [];
  var items = classicPageList(page, total);
  items.forEach(function (item, i) {
    if (item === '...') {
      parts.push('<span class="fm-pg-gap"> ... </span>');
      return;
    }
    if (i > 0 && items[i - 1] !== '...') {
      parts.push(classicOnly(', '));
    }
    parts.push(item === page ? '<span class="fm-pg fm-pg-on">' + item + '</span>' : '<u class="fm-pg">' + item + '</u>');
  });
  return '<p class="fm-pagenav"><strong>' + classicOnly('End of Page.&nbsp;&nbsp;&nbsp;') +
    (page > 1 ? '<span class="fm-pg fm-prev"></span>' : '') + parts.join('') +
    (page < total ? '<span class="fm-pg fm-next"></span>' : '') + '</strong></p>';
}

function htmlBanners(user, isOp) {
  var banners = [];
  if (isOp) {
    banners.push('<span class="fm-banner fm-bn-op">' + classicOnly('(') + 'Original Poster' + classicOnly(')') + '</span>');
  }
  ((user && user.tags) || []).forEach(function (tag) {
    var kind = bannerKind(tag.name);
    var cls = kind ? 'fm-bn-' + kind : 'fm-bn' + (hashString(tag.name) % BB_PALETTE.length);
    banners.push('<span class="fm-banner ' + cls + '">' + classicOnly('(') + escapeHtml(tag.name) + classicOnly(')') + '</span>');
  });
  return banners;
}

// A line break that only the Classic layout uses; the skin hides it and lays
// the pieces out as blocks instead.
var FM_BR = '<br class="fm-br" />';

// The rendered body as its first paragraph's contents plus everything after
// it. Classic PHO runs the first paragraph straight on from "Posted On ...:",
// in the same paragraph, so the HTML has to as well.
function splitLead(bodyHtml) {
  var m = /^<p>([\s\S]*?)<\/p>(?:\n|$)/.exec(bodyHtml);
  return m ? { first: m[1], rest: bodyHtml.slice(m[0].length) } : { first: '', rest: bodyHtml };
}

// One post. Unstyled it is exactly the Classic PHO paragraph:
//   <strong>►Bagrat </strong> (Original Poster) (Veteran Member)<br />
//   Replied On Jan 2nd 2011:<br />
//   first paragraph of the post</p> <p>the rest ...
// and in a private message "<strong>Bagrat:</strong> first paragraph".
// `o.lead` is put at the start of the first paragraph (the thread title).
function htmlPost(post, o, bbToHtml) {
  var name = userName(post.user);
  // Classic PHO prints a post's line breaks as they are, blank lines included,
  // in one paragraph; AO3 also drops paragraph margins inside a reply's <dd>.
  var body = splitLead(bbToHtml ? bbToHtml(post.content || '', 'ao3', { lineBreaks: true, colorClass: ao3ColorClass, fontClass: ao3FontClass }) :
    (post.content ? '<p>' + escapeHtml(post.content).replace(/\r?\n/g, '<br />') + '</p>' : ''));
  var nameHtml = '<strong class="fm-name">' + (o.reply ? classicOnly('►') : '') + escapeHtml(name) +
    classicOnly(o.pm ? ':' : ' ') + '</strong>';
  // With a profile picture the skin draws it over the letter. The span stays
  // empty, so without the skin nothing of it shows.
  var avatarImage = ao3AvatarClass(post.user);
  var user = '<span class="fm-user"><span class="fm-avatar fm-av' + avatarIndex(name) +
    (avatarImage ? ' fm-avimg ' + avatarImage : '') + '">' + glyphs(initial(name)) + '</span>' +
    [nameHtml].concat(o.pm ? [] : htmlBanners(post.user, o.isOp)).join(' ') + '</span>';
  var num = '<span class="fm-num">' + glyphs(o.number) + '</span>';
  var lead;

  if (o.pm) {
    lead = user + '<span class="fm-attr">' + num + '</span>' + (body.first ? ' ' + body.first : '');
  } else {
    lead = user + FM_BR + '<span class="fm-attr">' + classicOnly(o.label + ' ') +
      '<span class="fm-date">' + escapeHtml(post.classicDate || post.date || '') + '</span>' + classicOnly(':') + num + '</span>' +
      (body.first ? FM_BR + body.first : '');
  }

  var tag = o.reply ? 'dd' : 'div';
  return [
    '<' + tag + ' class="fm-post' + (o.cls ? ' ' + o.cls : '') + '">',
    '<p class="fm-lead">' + (o.lead || '') + lead + '</p>',
    body.rest,
    '</' + tag + '>'
  ].filter(function (line) { return line !== ''; }).join('\n');
}

function htmlThread(thread, snapshot, bbToHtml) {
  var info = threadLayout(thread, snapshot.postsPerPage);
  var op = thread.op || {};
  var crumbs = ['Boards'].concat(locationParts(thread.location)).map(escapeHtml).join('<span class="fm-sep"> ► </span>');
  var head = '<span class="fm-thead">' +
    '<strong class="fm-title">' + classicOnly('♦ Topic: ') + escapeHtml(thread.name || '') + '</strong>' + FM_BR +
    '<strong class="fm-crumbs">' + classicOnly('In: ') + crumbs + '</strong>' + FM_BR + '</span>';
  var out = [];

  out.push('<div class="fm-thread">');
  out.push(htmlPost(op, { isOp: !!op.user, label: 'Posted On', number: 1, lead: head, cls: 'fm-op' }, bbToHtml));

  info.pages.forEach(function (page) {
    out.push(htmlPageHead(page.page, info.endPage));
    // Classic indents the replies. A <dd> is the one indent AO3 gives without
    // a line beside it (a blockquote has one, and loses its paragraph spacing).
    out.push('<dl class="fm-replies">');
    page.posts.forEach(function (entry) {
      out.push(htmlPost(entry.post, {
        reply: true,
        isOp: sameUser(entry.post.user, op.user),
        label: 'Replied On',
        number: entry.number
      }, bbToHtml));
    });
    out.push('</dl>');
    out.push(htmlPageEnd(page.page, info.endPage));
  });

  out.push('<p class="fm-sq" align="center">■</p>');
  out.push('</div>');
  return out.join('\n');
}

function htmlConversation(thread, snapshot, bbToHtml) {
  var out = [];
  out.push('<div class="fm-thread fm-pm">');
  out.push('<p class="fm-pmhead"><strong class="fm-pmfrom">' + classicOnly('♦ ') + 'Private Message ' +
    escapeHtml(pmHeadline(thread, snapshot.perspective)) + '</strong>' + FM_BR +
    '<span class="fm-title"><strong class="fm-x">Subject:</strong>' + classicOnly(' ') + '<span class="fm-pm-tag"></span>' +
    escapeHtml(thread.name || '') + '</span></p>');
  conversationEntries(thread).forEach(function (entry) {
    out.push(htmlPost(entry.post, { pm: true, number: entry.number }, bbToHtml));
  });
  out.push('<p class="fm-sq" align="center">■</p>');
  out.push('</div>');
  return out.join('\n');
}

// AO3 rewrites chapter HTML before storing it: text sitting directly in a
// <div> or <blockquote> gets wrapped in a new <p>, and anything block-level
// inside a <p> splits it. Both change what a reader without the work skin
// sees. So all text here is inside <p> tags, divs only ever hold blocks, and
// lines are joined by <br /> the way Classic PHO joins them; AO3 then has
// nothing to change.
export function ao3Html(snapshot, options) {
  options = options || {};
  var bbToHtml = options.bbToHtml;
  var forumName = snapshot.forumName || DEFAULT_FORUM_NAME;
  // Classic PHO always says Parahumans Online; another forum name only shows
  // with the skin.
  var welcomeName = forumName === DEFAULT_FORUM_NAME ? escapeHtml(forumName) :
    classicOnly(escapeHtml(DEFAULT_FORUM_NAME)) + '<span class="fm-fname">' + glyphs(forumName) + '</span>';
  var notice = ['<strong class="fm-welcome">Welcome to the ' + welcomeName + ' message boards.</strong>',
    '<span class="fm-login">You are currently logged in, <u>' + escapeHtml(userName(snapshot.perspective)) + '</u></span>',
    classicOnly('You are viewing:')
  ].concat(viewingLines(snapshot).map(function (line) {
    return '<span class="fm-vl">' + classicOnly('• ') + escapeHtml(line) + '</span>';
  }));
  var out = [];

  out.push('<div class="fm-forum">');
  out.push('<p class="fm-top" align="center">' + classicOnly('■') + '<span class="fm-header"><span class="fm-logo">' + glyphs(forumName) +
    '</span><span class="fm-navrow"><span class="fm-tab fm-tab-on fm-tab-forums"></span><span class="fm-tab fm-tab-new"></span>' +
    '<span class="fm-tab fm-tab-members"></span></span></span></p>');
  out.push('<p class="fm-notice">' + notice.join(FM_BR) + '</p>');
  out.push('<p class="fm-sq" align="center">■</p>');

  (snapshot.threads || []).forEach(function (thread) {
    out.push(thread.isPrivate ? htmlConversation(thread, snapshot, bbToHtml) : htmlThread(thread, snapshot, bbToHtml));
  });

  out.push('</div>');
  return out.join('\n');
}

// The work skin. Paste it into AO3 > Skins > Create Work Skin, then pick that
// skin on the work. AO3 prefixes every selector with #workskin by itself.
// Every AO3-usable profile picture in a snapshot, once each.
function avatarPictures(snapshot) {
  var seen = {};
  var out = [];
  var add = function (user) {
    var url = ao3ImageUrl(user && user.avatarUrl);
    if (url && !seen[url]) { seen[url] = true; out.push(url); }
  };
  if (!snapshot) { return out; }
  add(snapshot.perspective);
  (snapshot.threads || []).forEach(function (thread) {
    add(thread.op && thread.op.user);
    (thread.replies || []).forEach(function (post) { add(post.user); });
  });
  return out;
}

// `snapshot` is optional: with it, the skin also draws that interlude's
// profile pictures.
export function workSkinCss(themeName, snapshot) {
  var t = THEMES[themeName] || THEMES[DEFAULT_THEME];
  var sans = '"Segoe UI", "Helvetica Neue", Roboto, Arial, sans-serif';
  var rules = [];
  var rule = function (selector, body) {
    rules.push(selector + ' {\n  ' + body.join(';\n  ') + ';\n}');
  };

  rule('.fm-forum', ['margin: 1.5em 0', 'padding: 0 0 0.75em', 'background: ' + t.page, 'color: ' + t.text,
    'font-family: ' + sans, 'font-size: 0.95em', 'line-height: 1.5', 'border: 1px solid ' + t.border, 'border-radius: 4px']);
  rule('.fm-forum p', ['margin: 0 0 0.75em']);
  rule('.fm-forum a', ['color: ' + t.accent]);
  // Classic-only text, its line breaks and the ■ separators. Everything the
  // forum shows as its own block is laid out as one below.
  rule('.fm-x, .fm-sq, .fm-br', ['display: none']);

  // The forum header sits in the first ■ line.
  rule('.fm-forum .fm-top', ['margin: 0', 'text-align: left']);
  rule('.fm-header', ['display: block', 'background: ' + t.header, 'color: ' + t.headerText, 'border-bottom: 3px solid ' + t.accent,
    'border-radius: 4px 4px 0 0']);
  rule('.fm-logo', ['display: block', 'padding: 0.6em 0.9em 0.3em', 'font-size: 1.6em', 'font-weight: bold', 'letter-spacing: 0.02em']);
  rule('.fm-navrow', ['display: flex', 'flex-wrap: wrap', 'padding: 0 0.6em', 'background: ' + t.tab]);
  rule('.fm-tab', ['padding: 0.45em 0.8em', 'font-size: 0.9em', 'color: ' + t.headerText]);
  rule('.fm-tab-on', ['background: ' + t.accent, 'color: ' + t.accentText, 'font-weight: bold']);
  rule('.fm-tab-forums:before', ['content: "Forums"']);
  rule('.fm-tab-new:before', ['content: "What’s new"']);
  rule('.fm-tab-members:before', ['content: "Members"']);

  rule('.fm-forum .fm-notice', ['margin: 0.75em', 'padding: 0.6em 0.9em', 'background: ' + t.notice, 'border: 1px solid ' + t.border,
    'border-left: 4px solid ' + t.accent, 'border-radius: 3px']);
  rule('.fm-welcome, .fm-login', ['display: block']);
  rule('.fm-vl', ['display: inline-block', 'margin: 0.3em 0.9em 0 0', 'font-size: 0.8em', 'color: ' + t.muted]);

  rule('.fm-thread', ['margin: 1.25em 0.75em 0.75em']);
  // The thread title is the header strip of the first post's box: it starts
  // inside that post's first paragraph, so it reaches out over the padding.
  rule('.fm-thead', ['display: flex', 'flex-direction: column', 'margin: -0.6em -0.9em 0.6em -9.4em', 'padding: 0.5em 0.9em 0.6em',
    'background: ' + t.notice, 'border-bottom: 1px solid ' + t.border]);
  rule('.fm-forum .fm-pmhead', ['display: flex', 'flex-direction: column', 'margin: 0 0 0.6em']);
  rule('.fm-crumbs, .fm-pmfrom', ['order: -1', 'display: block', 'font-size: 0.8em', 'font-weight: normal', 'color: ' + t.muted]);
  rule('.fm-crumbs:before', ['content: "Forums ► "']);
  rule('.fm-pmfrom:before', ['content: "Inbox ► "']);
  rule('.fm-title', ['display: block', 'margin: 0.2em 0 0', 'font-size: 1.45em', 'font-weight: normal', 'line-height: 1.3', 'color: ' + t.text]);
  rule('.fm-pm-tag:before', ['content: "Private"']);
  rule('.fm-pm-tag', ['display: inline-block', 'margin-right: 0.4em', 'padding: 0.1em 0.45em', 'vertical-align: middle',
    'font-size: 0.55em', 'font-weight: bold', 'letter-spacing: 0.05em', 'text-transform: uppercase',
    'background: ' + t.accent, 'color: ' + t.accentText, 'border-radius: 3px']);
  rule('.fm-pm .fm-post', ['border-left: 3px solid ' + t.accent]);

  // The replies' list, which AO3 indents; the forum doesn't.
  rule('.fm-forum .fm-replies', ['margin: 0', 'padding: 0', 'border: none']);

  rule('.fm-forum .fm-pagehead, .fm-forum .fm-pagenav', ['margin: 0.6em 0', 'font-size: 0.8em', 'color: ' + t.muted]);
  rule('.fm-pagehead strong, .fm-pagenav strong', ['font-weight: normal']);
  rule('.fm-pagelabel', ['display: inline-block']);
  rule('.fm-pagelabel:first-letter', ['text-transform: uppercase']);
  rule('.fm-pagenav', ['text-align: right']);
  rule('.fm-pg', ['display: inline-block', 'min-width: 1.2em', 'margin: 0 0 0.25em 0.2em', 'padding: 0.15em 0.5em',
    'text-align: center', 'text-decoration: none', 'background: ' + t.block, 'border: 1px solid ' + t.border,
    'border-radius: 3px', 'color: ' + t.accent]);
  rule('.fm-pg-on', ['background: ' + t.accent, 'border-color: ' + t.accent, 'color: ' + t.accentText, 'font-weight: bold']);
  rule('.fm-pg-gap', ['margin: 0 0.2em', 'color: ' + t.muted]);
  rule('.fm-prev:before', ['content: "‹ Prev"']);
  rule('.fm-next:before', ['content: "Next ›"']);

  // A post is the Classic paragraph(s) in a box. The user column floats out
  // into the box's left padding; its huge bottom padding, cancelled by the
  // same negative margin, carries its background to the bottom of the box,
  // which clips it (overflow: hidden also makes the box wrap the column).
  rule('.fm-post', ['overflow: hidden', 'margin: 0 0 0.6em', 'padding: 0.6em 0.9em 0.6em 9.4em', 'background: ' + t.block,
    'border: 1px solid ' + t.border, 'border-radius: 3px', 'word-wrap: break-word']);
  rule('.fm-user', ['float: left', 'display: block', 'box-sizing: border-box', 'width: 8.5em', 'margin: -0.6em 0 -999em -9.4em',
    'padding: 0.75em 0.4em 999em', 'background: ' + t.user, 'border-right: 1px solid ' + t.border, 'text-align: center',
    'line-height: 1.4']);
  rule('.fm-avatar', ['display: block', 'width: 2.3em', 'height: 2.3em', 'margin: 0 auto 0.15em', 'line-height: 2.3em',
    'font-size: 1.9em', 'font-weight: bold', 'text-align: center', 'color: #ffffff', 'border-radius: 4px']);
  rule('.fm-name', ['display: block', 'font-weight: bold', 'font-size: 1.05em', 'color: ' + t.accent]);
  rule('.fm-banner', ['display: block', 'margin: 0.3em auto 0', 'padding: 0.1em 0.4em', 'font-size: 0.72em', 'font-weight: bold',
    'line-height: 1.5', 'color: #ffffff', 'border-radius: 3px']);
  rule('.fm-attr', ['display: block', 'padding-bottom: 0.4em', 'margin-bottom: 0.6em', 'border-bottom: 1px solid ' + t.border,
    'font-size: 0.8em', 'color: ' + t.muted]);
  rule('.fm-num', ['float: right']);
  rule('.fm-num:before', ['content: "#"']);
  rule('.fm-post:after', ['content: "Report Like Quote Reply"', 'display: block', 'margin-top: 0.6em', 'font-size: 0.75em',
    'color: ' + t.muted, 'text-align: right', 'word-spacing: 1em']);

  BB_PALETTE.forEach(function (color, i) {
    rule('.fm-av' + i + ', .fm-bn' + i, ['background: ' + color]);
  });
  rule('.fm-bn-op', ['background: ' + t.accent, 'color: ' + t.accentText]);
  rule('.fm-bn-mod', ['background: #d64545']);
  rule('.fm-bn-verified', ['background: #3a8fd6']);
  rule('.fm-bn-banned', ['background: #8a8a8a', 'text-decoration: line-through']);

  // BBCode used inside post bodies.
  rule('.fm-quote', ['margin: 0.5em 0 0.9em', 'padding: 0', 'background: ' + t.quote, 'border: 1px solid ' + t.border,
    'border-left: 3px solid ' + t.accent, 'font-family: ' + sans]);
  rule('.fm-forum .fm-quote-head, .fm-forum .fm-spoiler-head, .fm-forum .fm-code-head', ['margin: 0']);
  rule('.fm-quote-head', ['padding: 0.35em 0.7em', 'font-size: 0.85em', 'font-weight: bold', 'color: ' + t.accent]);
  rule('.fm-quote-body', ['padding: 0.35em 0.7em 0.1em']);
  rule('.fm-spoiler', ['margin: 0.5em 0 0.9em', 'border: 1px solid ' + t.border, 'border-radius: 3px']);
  rule('.fm-spoiler-head', ['padding: 0.3em 0.7em', 'font-size: 0.85em', 'font-weight: bold', 'background: ' + t.quote,
    'border-bottom: 1px solid ' + t.border]);
  rule('.fm-spoiler-body', ['padding: 0.5em 0.7em 0.1em']);
  rule('.fm-ispoiler', ['padding: 0 0.2em', 'background: ' + t.quote, 'border-bottom: 1px dotted ' + t.muted]);
  rule('.fm-code', ['margin: 0.5em 0 0.9em', 'border: 1px solid ' + t.border, 'background: ' + t.quote]);
  rule('.fm-code-head', ['padding: 0.3em 0.7em', 'font-size: 0.8em', 'color: ' + t.muted]);
  rule('.fm-code pre', ['margin: 0', 'padding: 0.5em 0.7em', 'white-space: pre-wrap', 'font-family: Consolas, Menlo, monospace',
    'color: ' + t.text, 'background: transparent', 'border: none']);
  rule('.fm-icode', ['padding: 0 0.3em', 'color: ' + t.text, 'background: ' + t.quote, 'border: 1px solid ' + t.border, 'border-radius: 3px',
    'font-family: Consolas, Menlo, monospace']);
  rule('.fm-align-center', ['text-align: center']);
  rule('.fm-align-right', ['text-align: right']);
  rule('.fm-align-left', ['text-align: left']);
  rule('.fm-align-justify', ['text-align: justify']);
  rule('.fm-indent-1', ['margin-left: 2em']);
  rule('.fm-indent-2', ['margin-left: 4em']);
  rule('.fm-indent-3', ['margin-left: 6em']);
  rule('.fm-table', ['margin: 0.5em 0 0.9em', 'border-collapse: collapse', 'width: auto']);
  rule('.fm-table td, .fm-table th', ['padding: 0.3em 0.6em', 'border: 1px solid ' + t.border, 'vertical-align: top']);
  rule('.fm-table th', ['background: ' + t.quote, 'font-weight: bold']);
  rule('.fm-heading', ['margin: 0.6em 0 0.4em', 'font-family: ' + sans, 'color: ' + t.text]);
  rule('.fm-img', ['max-width: 100%', 'height: auto']);
  rule('.fm-hr', ['border: none', 'border-top: 1px solid ' + t.border, 'margin: 0.8em 0']);
  rule('.fm-media', ['margin: 0.5em 0', 'font-size: 0.9em']);
  rule('.fm-mention', ['color: ' + t.accent]);
  rule('.fm-fakelink', ['cursor: default']);
  // [COLOR] and [FONT] from post text (see ao3ColorClass and ao3FontClass).
  AO3_PALETTE.forEach(function (hex) {
    rules.push('.fm-c-' + hex.slice(1) + ' { color: ' + hex + '; }');
  });
  EDITOR_FONTS.forEach(function (font) {
    rule('.fm-font-' + fontSlug(font.name), ['font-family: ' + font.stack]);
  });
  [0.65, 0.8, 1, 1.15, 1.4, 1.7, 2.1].forEach(function (size, i) {
    rule('.fm-size-' + (i + 1), ['font-size: ' + size + 'em']);
  });

  // Glyphs: the characters glyphs() spells out with empty spans. AO3 reads the
  // skin with css_parser, which takes a lone "(" for the start of a url(...)
  // and swallows the declaration, so brackets go in as CSS escapes: "\28"
  // still shows as "(". So do the characters AO3 may HTML-escape on the way
  // in (it turns "&gt;" back into ">"), and anything else that could trip it.
  var glyphRule = function (cls, ch) {
    var text = /[(){};"'&<>\\]/.test(ch) ? '\\' + ch.charCodeAt(0).toString(16) : ch;
    rules.push('.' + cls + ':before { content: "' + text + '"; }');
  };
  'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (ch) {
    glyphRule('fm-g-' + ch, ch);
    glyphRule('fm-g-u' + ch, ch.toUpperCase());
  });
  '0123456789'.split('').forEach(function (ch) { glyphRule('fm-g-' + ch, ch); });
  Object.keys(GLYPH_PUNCT).forEach(function (ch) { glyphRule('fm-g-' + GLYPH_PUNCT[ch], ch); });

  // Members' profile pictures, for this interlude only. AO3 leaves the work
  // skin out when a reader hides the creator's style and in every download,
  // so then the pictures go and the letter avatars stay.
  var pictures = avatarPictures(snapshot);
  if (pictures.length) {
    rule('.fm-avimg', ['background-size: cover', 'background-position: center']);
    rule('.fm-avimg span', ['display: none']);
    pictures.forEach(function (url) {
      rule('.' + ao3AvatarClass({ avatarUrl: url }), ['background-image: url(' + url + ')']);
    });
  }

  return rules.join('\n\n') + '\n';
}

// ---------------------------------------------------------------------------
// Fiction.live chapter HTML.
//
// Fiction.live keeps divs, spans, tables, images, `class` and inline `style`
// in a chapter (ty.sanitizeInner in its site script), but drops <summary>.
// So the whole forum look goes inline on each element: one paste into the
// chapter editor's Source view, nothing else to set up. Images load as they
// are, so avatars are real pictures.
//
// With `pageButtons`, each thread page is wrapped in an {if} and gets {button}
// page links, using fiction.live's scripting ("Kascode"). Readers then see one
// page at a time. It needs scripting turned on in Story Settings, and the
// author always sees the raw {…} code; readers see it run. Without it, every
// page shows, one after another.
//
// The chapter editor (CKEditor 5) rewrites styles as it loads them, so:
//   - no one-sided borders: any border-left/right/top/bottom makes it drop
//     the element's whole style. Those lines are inset box-shadows instead.
//   - no word-wrap (it becomes <code>); overflow-wrap does the same job
//   - font-weight: bold becomes <strong>, which is fine
//   - chapters keep line breaks (white-space: pre-wrap), so there are none
//     between the blocks
//   - neighbouring spans with the same style (or none) get merged, so
//     every span has a style and same-style spans have a space between

var FL_FONT = '"Segoe UI", "Helvetica Neue", Roboto, Arial, sans-serif';
var FL_MONO = 'Consolas, Menlo, monospace';
// Text the scripting reads is in these (the editor's Scripting Code Block).
var FL_CODE_OPEN = '<pre><code class="language-fiction.live scripting">';
var FL_CODE_CLOSE = '</code></pre>';

function flCode(script) {
  return FL_CODE_OPEN + escapeHtml(script) + FL_CODE_CLOSE;
}

// Styles for the classes bbcodeToHtml(…, 'xf') puts on post text.
function flBodyStyles(t) {
  var styles = {
    'bb-quote': 'margin: 0.5em 0 0.8em; padding: 0; border: 1px solid ' + t.border + '; box-shadow: inset 3px 0 0 ' + t.accent + '; background: ' + t.quote,
    'bb-quote-head': 'padding: 0.35em 0.7em; font-weight: bold; font-size: 0.9em; color: ' + t.accent,
    'bb-quote-body': 'padding: 0.35em 0.7em 0.5em',
    'bb-spoiler': 'margin: 0.5em 0 0.8em; border: 1px solid ' + t.border + '; border-radius: 3px',
    'bb-spoiler-head': 'padding: 0.3em 0.7em; font-size: 0.85em; font-weight: bold; background: ' + t.quote + '; box-shadow: inset 0 -1px 0 ' + t.border,
    'bb-spoiler-body': 'display: block; padding: 0.5em 0.7em',
    'bb-code': 'margin: 0.5em 0 0.8em; border: 1px solid ' + t.border + '; background: ' + t.quote,
    'bb-code-head': 'padding: 0.3em 0.7em; font-size: 0.8em; color: ' + t.muted,
    'bb-icode': 'padding: 0 0.3em; border: 1px solid ' + t.border + '; border-radius: 3px; background: ' + t.quote + '; color: ' + t.text +
      '; font-family: ' + FL_MONO + '; font-size: 0.9em',
    'bb-table': 'width: 100%; margin: 0.3em 0 0.8em; border-collapse: collapse',
    'bb-hr': 'border: 0; height: 1px; background: ' + t.border + '; margin: 0.8em 0',
    'bb-heading': 'margin: 0.6em 0 0.3em; color: ' + t.text,
    'bb-heading-1': 'font-size: 1.6em; font-weight: bold',
    'bb-heading-2': 'font-size: 1.4em; font-weight: bold',
    'bb-heading-3': 'font-size: 1.2em; font-weight: bold',
    'bb-img': 'max-width: 100%; margin: 0.3em 0',
    'bb-media': 'margin: 0.5em 0',
    'bb-mention': 'color: ' + t.accent + '; font-weight: bold',
    'bb-fakelink': 'color: ' + t.accent + '; cursor: default',
    'bb-list': 'margin: 0.3em 0 0.6em; padding-left: 1.6em',
    'bb-align-center': 'text-align: center',
    'bb-align-right': 'text-align: right',
    'bb-align-left': 'text-align: left',
    'bb-align-justify': 'text-align: justify'
  };
  [0.65, 0.8, 1, 1.15, 1.4, 1.7, 2.1].forEach(function (size, i) {
    styles['bb-size-' + (i + 1)] = 'font-size: ' + size + 'em';
  });
  [1, 2, 3].forEach(function (level) {
    styles['bb-indent-' + level] = 'margin-left: ' + (2 * level) + 'em';
  });
  return styles;
}

// Tags with no class of their own that still need the forum look.
function flTagStyles(t) {
  return {
    a: 'color: ' + t.accent,
    pre: 'margin: 0; padding: 0.5em 0.7em; white-space: pre-wrap; font-family: ' + FL_MONO + '; background: transparent; border: none; color: ' + t.text,
    td: 'padding: 0.4em 0.6em; border: 1px solid ' + t.border + '; vertical-align: middle',
    th: 'padding: 0.4em 0.6em; border: 1px solid ' + t.border + '; vertical-align: middle; font-weight: bold; text-align: center; background: ' + t.quote
  };
}

// <details>/<summary> don't survive fiction.live, so spoilers become a box
// with fiction.live's own click-to-reveal <spoiler> inside.
var FL_RENAME = { 'bb-spoiler': 'div', 'bb-spoiler-head': 'div', 'bb-spoiler-body': 'spoiler', 'bb-ispoiler': 'spoiler' };
var FL_VOID = { br: true, img: true, hr: true, input: true };

// Post text: rendered as the forum shows it, with every bb- class swapped for
// inline styles.
export function fictionLiveBody(html, theme) {
  var t = THEMES[theme] || THEMES[DEFAULT_THEME];
  var styles = flBodyStyles(t);
  var tagStyles = flTagStyles(t);
  var stack = [];
  return String(html || '').replace(/<(\/?)([a-z][a-z0-9]*)([^>]*?)(\s*\/)?>/gi, function (m, close, tag, attrs, selfClose) {
    tag = tag.toLowerCase();
    if (close) {
      return '</' + (stack.length ? stack.pop() : tag) + '>';
    }
    var classes = ((/\sclass="([^"]*)"/.exec(attrs) || [])[1] || '').split(/\s+/).filter(Boolean);
    var name = tag;
    var css = [];
    if (tagStyles[tag]) { css.push(tagStyles[tag]); }
    classes.forEach(function (cls) {
      if (FL_RENAME[cls]) { name = FL_RENAME[cls]; }
      if (styles[cls]) { css.push(styles[cls]); }
    });
    var existing = /\sstyle="([^"]*)"/.exec(attrs);
    // fiction.live drops alt, so leave it out.
    attrs = attrs.replace(/\sclass="[^"]*"/, '').replace(/\sstyle="[^"]*"/, '').replace(/\salt="[^"]*"/, '');
    if (existing) { css.unshift(existing[1]); }
    if (!FL_VOID[tag] && !selfClose) { stack.push(name); }
    return '<' + name + attrs + (css.length ? ' style="' + css.join('; ') + '"' : '') + (FL_VOID[tag] ? ' />' : '>');
  });
}

function flStyle(parts) {
  return ' style="' + parts.join('; ') + '"';
}

function flAvatar(user, style, t) {
  var name = userName(user);
  var url = customAvatarUrl(user) || avatarUrl(name, style);
  var box = ['display: block', 'width: 4.4em', 'height: 4.4em', 'margin: 0 auto 0.3em', 'border-radius: 4px'];
  if (url) {
    return '<img src="' + escapeHtml(url) + '"' + flStyle(box.concat(['object-fit: cover', 'max-width: 100%'])) + ' />';
  }
  return '<div' + flStyle(box.concat(['line-height: 4.4em', 'font-size: 1em', 'text-align: center', 'background: ' + BB_PALETTE[avatarIndex(name)],
    'color: #ffffff'])) + '><span style="font-size: 2.2em; font-weight: bold">' + escapeHtml(initial(name)) + '</span></div>';
}

function flName(user, t) {
  var kind = userKind(user);
  var color = kind === 'banned' ? '#8a8a8a' : kind === 'mod' ? '#d64545' : t.accent;
  return '<div' + flStyle(['font-size: 1.05em', 'color: ' + color, 'overflow-wrap: break-word',
    kind === 'banned' ? 'text-decoration: line-through' : 'text-decoration: none']) + '><strong>' + escapeHtml(userName(user)) + '</strong></div>';
}

function flBanners(user, isOp, t) {
  var banners = [];
  var banner = function (label, bg, fg) {
    banners.push('<div' + flStyle(['display: inline-block', 'margin: 0.3em 0.1em 0', 'padding: 0.1em 0.5em', 'font-size: 0.72em',
      'line-height: 1.5', 'border-radius: 3px', 'background: ' + bg, 'color: ' + fg]) + '><strong>' + escapeHtml(label) + '</strong></div>');
  };
  if (isOp) { banner('Original Poster', t.accent, t.accentText); }
  ((user && user.tags) || []).forEach(function (tag) {
    var kind = bannerKind(tag.name);
    var bg = kind === 'mod' ? '#d64545' : kind === 'verified' ? '#3a8fd6' : kind === 'banned' ? '#8a8a8a' :
      BB_PALETTE[hashString(tag.name) % BB_PALETTE.length];
    banner(tag.name, bg, '#ffffff');
  });
  return banners.join('<br />');
}

function flPost(post, o, t, options) {
  var bbToHtml = options.bbToHtml;
  var body = post.content ? (bbToHtml ? fictionLiveBody(bbToHtml(post.content, 'xf'), options.theme) :
    escapeHtml(post.content).replace(/\r?\n/g, '<br />')) : '';
  return '<div' + flStyle(['display: flex', 'flex-wrap: wrap', 'margin: 0 0 0.6em', 'background: ' + t.block, 'border: 1px solid ' + t.border,
      'border-radius: 3px', 'overflow: hidden'].concat(o.pm ? ['box-shadow: inset 3px 0 0 ' + t.accent] : [])) + '>' +
    '<div' + flStyle(['flex: 1 0 8.5em', 'min-width: 0', 'padding: 0.75em 0.5em', 'background: ' + t.user, 'box-shadow: inset -1px 0 0 ' + t.border,
      'text-align: center']) + '>' +
      flAvatar(post.user, options.avatars, t) + flName(post.user, t) + (o.pm ? '' : flBanners(post.user, o.isOp, t)) +
    '</div>' +
    '<div' + flStyle(['flex: 999 1 22em', 'min-width: 0', 'padding: 0.6em 0.9em', 'display: flex', 'flex-direction: column']) + '>' +
      '<div' + flStyle(['display: flex', 'justify-content: space-between', 'padding-bottom: 0.4em', 'margin-bottom: 0.6em',
        'box-shadow: inset 0 -1px 0 ' + t.border, 'font-size: 0.8em', 'color: ' + t.muted]) + '>' +
        '<span style="margin-right: 1em">' + escapeHtml(post.date || '') + '</span><span style="margin-left: auto">#&#8203;' + o.number + '</span></div>' +
      '<div' + flStyle(['flex: 1 0 auto', 'overflow-wrap: break-word', 'color: ' + t.text]) + '>' + body + '</div>' +
      '<div' + flStyle(['margin-top: 0.6em', 'font-size: 0.75em', 'color: ' + t.muted, 'text-align: right', 'word-spacing: 1em']) +
        '>Report Like Quote Reply</div>' +
    '</div>' +
  '</div>';
}

function flPageChip(label, current, t) {
  return '<span' + flStyle(['display: inline-block', 'min-width: 1.2em', 'margin: 0 0 0.25em 0.2em', 'padding: 0.15em 0.5em', 'text-align: center',
    'border-radius: 3px', 'border: 1px solid ' + (current ? t.accent : t.border), 'background: ' + (current ? t.accent : t.block),
    'color: ' + (current ? t.accentText : t.accent)]) + '>' + (current ? '<strong>' + label + '</strong>' : label) + '</span>';
}

// The page row: "Page 2 of 5" on the left, page links on the right. With
// scripting, links to pages in this interlude are {button}s.
function flPageNav(page, info, t, variable) {
  var have = {};
  info.pages.forEach(function (p) { have[p.page] = true; });
  var left = '<span style="margin-right: 1em">Page ' + page + ' of ' + info.endPage + '</span>';
  var row = ['display: flex', 'flex-wrap: wrap', 'justify-content: space-between', 'align-items: center', 'margin: 0.6em 0', 'font-size: 0.8em',
    'color: ' + t.muted];
  if (!variable) {
    var chips = [];
    if (page > 1) { chips.push(flPageChip('‹ Prev', false, t)); }
    pageList(page, info.endPage).forEach(function (p) {
      chips.push(p === '…' ? '<span style="margin: 0 0.2em">…</span>' : flPageChip(String(p), p === page, t));
    });
    if (page < info.endPage) { chips.push(flPageChip('Next ›', false, t)); }
    // Spaces between the chips: the editor merges neighbouring spans that have
    // the same style, which would fuse "2" and "Next ›" into one chip.
    return '<div' + flStyle(row) + '>' + left + '<span style="margin-left: auto">' + chips.join(' ') + '</span></div>';
  }
  var buttons = [];
  var prev = null;
  var next = null;
  info.pages.forEach(function (p, i) {
    if (p.page === page) {
      prev = i > 0 ? info.pages[i - 1].page : null;
      next = i < info.pages.length - 1 ? info.pages[i + 1].page : null;
    }
  });
  var go = function (label, target) {
    return '{button "' + label + '"}{set ' + variable + ' ' + target + '}{refresh}{/button}';
  };
  if (prev !== null) { buttons.push(go('‹ Prev', prev)); }
  info.pages.forEach(function (p) {
    if (p.page !== page) { buttons.push(go(String(p.page), p.page)); }
  });
  if (next !== null) { buttons.push(go('Next ›', next)); }
  return '<div' + flStyle(row) + '>' + left + '</div>' + (buttons.length ? flCode(buttons.join('')) : '');
}

function flThread(thread, snapshot, t, options, index) {
  var info = threadLayout(thread, snapshot.postsPerPage);
  var op = thread.op || {};
  var crumbs = ['Forums', 'Boards'].concat(locationParts(thread.location)).map(escapeHtml).join(' ► ');
  // One variable per thread. Named from the thread so another chapter's
  // thread doesn't share it (scripting variables are per story).
  var variable = options.pageButtons && info.pages.length > 1 ?
    'tmp' + hashString((thread.name || '') + '|' + index + '|' + info.startPage).toString(36) : null;
  var out = [];

  out.push('<div' + flStyle(['margin: 1.25em 0.75em 0.75em']) + '>');
  out.push('<div' + flStyle(['font-size: 0.8em', 'color: ' + t.muted]) + '>' + crumbs + '</div>');
  out.push('<div' + flStyle(['margin: 0.2em 0 0.6em', 'font-size: 1.45em', 'line-height: 1.3', 'color: ' + t.text]) + '>' +
    escapeHtml(thread.name || '') + '</div>');
  if (variable) {
    out.push(flCode('{if not ' + variable + '}{set ' + variable + ' ' + info.pages[0].page + '}{/if}'));
  }
  out.push(flPost(op, { isOp: !!op.user, number: 1 }, t, options));

  info.pages.forEach(function (page) {
    if (variable) { out.push(flCode('{if ' + variable + ' == ' + page.page + '}')); }
    out.push(flPageNav(page.page, info, t, variable));
    page.posts.forEach(function (entry) {
      out.push(flPost(entry.post, { isOp: sameUser(entry.post.user, op.user), number: entry.number }, t, options));
    });
    out.push(flPageNav(page.page, info, t, variable));
    if (variable) { out.push(flCode('{/if}')); }
  });
  out.push('</div>');
  return out.join('');
}

function flConversation(thread, snapshot, t, options) {
  var out = [];
  out.push('<div' + flStyle(['margin: 1.25em 0.75em 0.75em']) + '>');
  out.push('<div' + flStyle(['font-size: 0.8em', 'color: ' + t.muted]) + '>Inbox ► Private Message ' +
    escapeHtml(pmHeadline(thread, snapshot.perspective)) + '</div>');
  out.push('<div' + flStyle(['margin: 0.2em 0 0.6em', 'font-size: 1.45em', 'line-height: 1.3', 'color: ' + t.text]) + '>' +
    '<span' + flStyle(['display: inline-block', 'margin-right: 0.4em', 'padding: 0.1em 0.45em', 'vertical-align: middle', 'font-size: 0.55em',
      'letter-spacing: 0.05em', 'background: ' + t.accent, 'color: ' + t.accentText, 'border-radius: 3px']) + '><strong>PRIVATE</strong></span>' +
    escapeHtml(thread.name || '') + '</div>');
  conversationEntries(thread).forEach(function (entry) {
    out.push(flPost(entry.post, { pm: true, number: entry.number }, t, options));
  });
  out.push('</div>');
  return out.join('');
}

// options: { theme, avatars, bbToHtml, pageButtons }
export function fictionLiveHtml(snapshot, options) {
  options = options || {};
  var t = THEMES[options.theme] || THEMES[DEFAULT_THEME];
  options = { theme: THEMES[options.theme] ? options.theme : DEFAULT_THEME, avatars: avatarStyle(options.avatars),
    bbToHtml: options.bbToHtml, pageButtons: !!options.pageButtons };
  var forumName = snapshot.forumName || DEFAULT_FORUM_NAME;
  var tab = function (label, on) {
    return '<span' + flStyle(['padding: 0.45em 0.8em', 'font-size: 0.9em', 'color: ' + (on ? t.accentText : t.headerText),
      on ? 'background: ' + t.accent : 'background: transparent']) + '>' + (on ? '<strong>' + label + '</strong>' : label) + '</span>';
  };
  var out = [];

  out.push('<div' + flStyle(['margin: 1em 0', 'padding: 0 0 0.75em', 'background: ' + t.page, 'color: ' + t.text, 'font-family: ' + FL_FONT,
    'font-size: 0.8em', 'line-height: 1.5', 'border: 1px solid ' + t.border, 'border-radius: 4px', 'overflow: hidden']) + '>');
  out.push('<div' + flStyle(['background: ' + t.header, 'color: ' + t.headerText, 'box-shadow: inset 0 -3px 0 ' + t.accent, 'padding-bottom: 3px']) + '>' +
    '<div' + flStyle(['padding: 0.6em 0.9em 0.3em', 'font-size: 1.6em', 'letter-spacing: 0.02em']) + '><strong>' +
    escapeHtml(forumName) + '</strong></div>' +
    '<div' + flStyle(['display: flex', 'flex-wrap: wrap', 'padding: 0 0.6em', 'background: ' + t.tab]) + '>' +
    [tab('Forums', true), tab('What’s new', false), tab('Members', false)].join(' ') + '</div></div>');
  out.push('<div' + flStyle(['margin: 0.75em', 'padding: 0.6em 0.9em 0.6em 1.15em', 'background: ' + t.notice, 'border: 1px solid ' + t.border,
    'box-shadow: inset 4px 0 0 ' + t.accent, 'border-radius: 3px']) + '>' +
    '<div><strong>Welcome to the ' + escapeHtml(forumName) + ' message boards.</strong></div>' +
    '<div>You are currently logged in, <u>' + escapeHtml(userName(snapshot.perspective)) + '</u></div>' +
    '<div' + flStyle(['margin-top: 0.3em', 'font-size: 0.8em', 'color: ' + t.muted]) + '>' +
    viewingLines(snapshot).map(escapeHtml).join(' &nbsp;·&nbsp; ') + '</div></div>');

  (snapshot.threads || []).forEach(function (thread, i) {
    out.push(thread.isPrivate ? flConversation(thread, snapshot, t, options) : flThread(thread, snapshot, t, options, i));
  });

  out.push('</div>');
  return out.join('');
}

// Colours for the in-app XenForo preview (`.xf-preview`, `bb-` classes). The
// layout lives in app.scss; this only paints it in the chosen theme. Forum
// BBCode can't change the forum's own colours, so this is preview-only.
export function xfPreviewCss(themeName) {
  var t = THEMES[themeName] || THEMES[DEFAULT_THEME];
  var p = '.xf-preview';
  var rules = [];
  var rule = function (selectors, body) {
    rules.push(selectors.map(function (s) { return p + s; }).join(', ') + ' { ' + body.join('; ') + '; }');
  };
  rule([''], ['background: ' + t.page, 'color: ' + t.text]);
  rule([' a', ' .bb-mention'], ['color: ' + t.accent]);
  rule([' .bb-table'], ['background: ' + t.block]);
  rule([' .bb-table td', ' .bb-table th'], ['border-color: ' + t.border]);
  rule([' .bb-table th'], ['background: ' + t.quote]);
  rule([' .bb-quote', ' .bb-spoiler-body', ' .bb-code'], ['background: ' + t.quote, 'border-color: ' + t.border]);
  rule([' .bb-quote'], ['border-left-color: ' + t.accent]);
  rule([' .bb-quote-head'], ['color: ' + t.accent]);
  rule([' .bb-spoiler-head'], ['background: ' + t.quote, 'color: ' + t.text, 'border: 1px solid ' + t.border]);
  rule([' .bb-icode'], ['background: ' + t.quote, 'border-color: ' + t.border, 'color: ' + t.text]);
  rule([' .bb-code pre'], ['background: ' + t.block, 'color: ' + t.text, 'border-color: ' + t.border]);
  rule([' .bb-code-head'], ['color: ' + t.muted]);
  rule([' .bb-hr'], ['border-color: ' + t.border]);
  rule([' .bb-ispoiler'], ['background: ' + t.text, 'color: ' + t.text]);
  rule([' .bb-ispoiler:hover'], ['background: transparent']);
  return rules.join('\n') + '\n';
}
