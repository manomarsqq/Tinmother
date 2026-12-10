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

// The short pager beside a thread's title: "1 2 3 4 5 … 74" near the start.
function topPageList(current, total) {
  return total > 9 && current < 4 ? [1, 2, 3, 4, 5, '…', total] : pageList(current, total);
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
// Forum details: the banner, member stats, views and reactions that make the
// AO3 and fiction.live outputs look like a live forum. Anything the writer
// leaves blank gets a believable value worked out from the member's or
// thread's name, so it is the same every time and in every chapter.

// Pictures drawn by scripts/make-forum-art.py. Published chapters link to
// them, so this folder only ever gains files.
export var FORUM_ASSETS = 'https://manomarsqq.github.io/Tinmother/forum/v1/';
// No tagline unless the writer types one. 0.10.0 stored a made-up one in
// every interlude it saved; that one counts as none.
export var DEFAULT_TAGLINE = '';
var OLD_TAGLINE = 'The Brockton Bay Community Network';
var NAV_TABS = ['Forums', 'Media', 'Wiki', 'Members', 'Groups'];

// `css` is the emoji as CSS escapes, which keeps the work skin plain there.
export var REACTIONS = [
  { key: 'like', emoji: '👍', css: '\\1F44D', name: 'Like' },
  { key: 'love', emoji: '❤️', css: '\\2764\\FE0F', name: 'Love' },
  { key: 'haha', emoji: '😂', css: '\\1F602', name: 'Haha' },
  { key: 'wow', emoji: '😮', css: '\\1F62E', name: 'Wow' },
  { key: 'sad', emoji: '😢', css: '\\1F622', name: 'Sad' },
  { key: 'angry', emoji: '😡', css: '\\1F621', name: 'Angry' },
  { key: 'fire', emoji: '🔥', css: '\\1F525', name: 'Fire' },
  { key: 'eyes', emoji: '👀', css: '\\1F440', name: 'Eyes' },
  { key: 'skull', emoji: '💀', css: '\\1F480', name: 'Dead' },
  { key: 'think', emoji: '🤔', css: '\\1F914', name: 'Thinking' },
  { key: 'pray', emoji: '🙏', css: '\\1F64F', name: 'Thanks' },
  { key: 'down', emoji: '👎', css: '\\1F44E', name: 'Dislike' }
];

// A steady "random" number from 0 up to 1 for a name.
function steady(text, salt) {
  return (hashString(salt + '/' + text + '/' + salt) % 9973) / 9973;
}

function withCommas(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
}

// 847, 8.2k, 12.4k, 1.3m
export function compactCount(n) {
  if (n >= 999950) { return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'm'; }
  if (n >= 1000) { return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k'; }
  return String(Math.round(n));
}

function typed(value) {
  return String(value === null || value === undefined ? '' : value).trim();
}

// "84,291", "84291" or "12.4k" as a number, or NaN.
function readCount(text) {
  var m = /^([\d,.]+)\s*([km]?)$/i.exec(typed(text));
  if (!m) { return NaN; }
  return parseFloat(m[1].replace(/,/g, '')) * ({ k: 1000, m: 1000000 }[m[2].toLowerCase()] || 1);
}

// The earliest year anyone posts in: members joined before it.
export function forumYear(snapshot) {
  var years = [];
  var add = function (post) {
    var m = /\b(\d{4})\b/.exec((post && (post.date || post.classicDate)) || '');
    if (m) { years.push(parseInt(m[1], 10)); }
  };
  ((snapshot && snapshot.threads) || []).forEach(function (thread) {
    add(thread.op);
    (thread.replies || []).forEach(add);
  });
  return years.length ? Math.min.apply(null, years) : 2011;
}

// { joined, posts, reputation }, all text. What the writer typed wins.
export function memberStats(user, year) {
  var name = userName(user);
  var kind = userKind(user);
  var regular = kind === 'mod' || ((user && user.tags) || []).some(function (tag) {
    return /veteran|guy in the know/i.test(tag.name);
  });
  var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var joinedYear = (year || 2011) - (regular ? 3 : 1) - Math.floor(steady(name, 'year') * 4);
  var posts = regular ? 3000 + steady(name, 'posts') * 9000 : 25 + Math.pow(steady(name, 'posts'), 2) * 3200;
  var reputation = posts * (1.2 + steady(name, 'rep') * 3.4);
  return {
    joined: typed(user && user.joined) ||
      months[Math.floor(steady(name, 'month') * 12)] + ' ' + (1 + Math.floor(steady(name, 'day') * 28)) + ', ' + joinedYear,
    posts: typed(user && user.postCount) || withCommas(posts),
    reputation: typed(user && user.reputation) ||
      (kind === 'banned' ? '-' + withCommas(reputation / 4 + 12) : '+' + withCommas(reputation))
  };
}

// { views, replies } as text, plus viewCount for working out reactions.
export function threadStats(thread, postsPerPage) {
  var info = threadLayout(thread, postsPerPage);
  var ppp = Math.max(1, parseInt(postsPerPage, 10) || 10);
  var name = thread.name || '';
  var last = info.pages[info.pages.length - 1];
  var shown = last ? last.posts[last.posts.length - 1].number - 1 : 0;
  // More pages than the interlude shows: the last one is partly full.
  var replies = info.endPage > (last ? last.page : info.startPage) ?
    Math.max(shown, (info.endPage - 1) * ppp + Math.floor(steady(name, 'replies') * ppp)) : shown;
  var typedReplies = readCount(thread.replyCount);
  if (!isNaN(typedReplies)) { replies = typedReplies; }
  var views = (replies + 1) * (24 + steady(name, 'views') * 40) + steady(name, 'more') * 180;
  var typedViews = readCount(thread.views);
  if (!isNaN(typedViews)) { views = typedViews; }
  return {
    views: typed(thread.views) || withCommas(views),
    replies: typed(thread.replyCount) || withCommas(replies),
    viewCount: views
  };
}

// "❤️ 12.4k 👀 3.1k" as [{ key, emoji, count }]; the count is '' when there's
// no number. Emoji outside REACTIONS are ignored.
export function parseReactions(text) {
  var out = [];
  var rest = String(text || '').replace(/️/g, '');
  var match = function (r) {
    return rest.indexOf(r.emoji.replace(/️/g, '')) === 0;
  };
  while (rest) {
    var found = REACTIONS.filter(match)[0];
    if (!found) { rest = rest.slice(1); continue; }
    rest = rest.slice(found.emoji.replace(/️/g, '').length);
    var count = /^\s*([\d,.]*\d[km]?)/i.exec(rest);
    if (count) { rest = rest.slice(count[0].length); }
    out.push({ key: found.key, emoji: found.emoji, count: count ? count[1].toLowerCase() : '' });
  }
  return out;
}

// A post's reactions. Blank means likes, and an emoji without a number gets
// one that suits the thread's views; "none" means no reactions.
export function postReactions(post, number, viewCount) {
  var text = typed(post.reactions);
  if (/^(none|no|-|0)$/i.test(text)) { return []; }
  var chosen = parseReactions(text);
  if (!chosen.length) { chosen = [{ key: REACTIONS[0].key, emoji: REACTIONS[0].emoji, count: '' }]; }
  var seed = userName(post.user) + (post.content || '');
  var share = number === 1 ? 0.03 + steady(seed, 'likes') * 0.06 : (0.004 + steady(seed, 'likes') * 0.03) / (1 + number / 40);
  return chosen.map(function (r, i) {
    var count = (viewCount || 0) * share * Math.pow(0.4, i) * (i ? 0.7 + steady(seed, r.key) * 0.6 : 1);
    return { key: r.key, emoji: r.emoji, count: r.count || compactCount(Math.max(1, Math.round(count))) };
  });
}

// "castle.jpg (3.7 MB)" for the line under a picture in a post.
export function attachmentName(url) {
  var file = String(url || '').replace(/[?#].*$/, '').split('/').pop();
  try { file = decodeURIComponent(file); } catch (e) { file = String(file); }
  if (!file || file.length > 48) { file = 'image' + (/\.\w{3,4}$/.exec(file || '') || ['.jpg'])[0]; }
  return file + ' (' + (0.3 + steady(url, 'size') * 4.4).toFixed(1) + ' MB)';
}

// The numbers on the envelope and the bell, as text; '' is no badge. Left
// blank, the envelope counts the interlude's conversations (or gets a small
// steady number) and the bell has none.
export function headerBadges(snapshot) {
  var pms = (snapshot.threads || []).filter(function (thread) { return thread.isPrivate; }).length;
  var badge = function (value, auto) {
    var text = typed(value);
    if (/^(none|no|-|0+)$/i.test(text)) { return ''; }
    return text || auto;
  };
  return {
    inbox: badge(snapshot.inboxCount, String(pms || 1 + hashString(userName(snapshot.perspective)) % 5)),
    alerts: badge(snapshot.alertCount, '')
  };
}

// What every thread in the interlude shares.
function forumContext(snapshot) {
  var name = snapshot.forumName || DEFAULT_FORUM_NAME;
  var isPho = name === DEFAULT_FORUM_NAME;
  return {
    extras: snapshot.forumExtras !== 'hide',
    year: forumYear(snapshot),
    logo: isPho ? name + ' (PHO)' : name,
    tagline: typed(snapshot.forumTagline) === OLD_TAGLINE ? '' : typed(snapshot.forumTagline || DEFAULT_TAGLINE),
    search: isPho ? 'PHO' : name,
    badges: headerBadges(snapshot)
  };
}

// A blend of two #rrggbb colours.
function blend(a, b, amount) {
  var x = parseColor(a);
  var y = parseColor(b);
  return toHex([0, 1, 2].map(function (i) { return Math.round(x[i] + (y[i] - x[i]) * amount); }));
}

// ---------------------------------------------------------------------------
// Forum BBCode (SpaceBattles / Sufficient Velocity / Questionable Questing).
// Things learned from posts on SpaceBattles (December 2026):
//   - a [TABLE] is always full width and sizes its columns from what is in
//     them, so a member column changes width from table to table, and every
//     cell is centred top to bottom. So each post is a table of one cell: the
//     member is an [FLEFT] float at the top left, and the post an [INDENT]
//     wide enough to clear it. A line of see-through underscores keeps every
//     member block the same width. The column is kept narrow (a 48px avatar,
//     100px in all) because the same layout shows on phones.
//   - [INDENT=n] is 20px a level but stops at 5 (100px)
//   - every run of spaces, no-break and em spaces included, becomes one space,
//     so gaps are see-through underscores
//   - a post may hold at most 10 pictures, so past that the avatars turn into
//     letters (bbBudget)
//   - [FAS=name] needs its [/FAS], or the icon is drawn again where the
//     surrounding tag closes
//   - all three forums have the same add-on tags on top of XenForo's own:
//     [FLEFT], [FRIGHT], and Font Awesome icons as [FAS=name][/FAS]
//   - [TH] cells are shaded, with a coloured line
//     under them; [BGCOLOR] doesn't exist, so coloured avatars are pictures
//   - a typed @Name becomes a real mention when posted, and notifies whoever
//     has that name, so bbSafeMentions() breaks them up

var BB_ACCENT = BB_PALETTE[5];
var BB_IMAGE_LIMIT = 10;
// 86px of underscores at 9px Courier New: the member column's width.
var BB_SPACER = '[FONT=Courier New][SIZE=1][COLOR=transparent]' + new Array(17).join('_') + '[/COLOR][/SIZE][/FONT]';
// 100px: the member column plus the float's 10px margin.
var BB_INDENT_OPEN = '[INDENT=5]';
var BB_INDENT_CLOSE = '[/INDENT]';
// The forum turns every kind of space into a plain one, so to keep an emoji
// with its count, word joiners go on both sides of the space.
var BB_NOBREAK = '\u2060 \u2060';

// A gap of about `width` spaces that the forum won't squash into one.
function bbGap(width) {
  return ' [COLOR=transparent]' + new Array(Math.max(1, width - 1)).join('_') + '[/COLOR] ';
}

function bbMuted(text, size) {
  return '[SIZE=' + (size || 2) + '][COLOR=' + BB_MUTED + ']' + text + '[/COLOR][/SIZE]';
}

function bbIcon(name) {
  return '[FAS=' + name + '][/FAS]';
}

// Keeps a button in one piece when the pager wraps on a phone. No spaces
// round the label: [ICODE] can't hold other tags, and a word joiner at its
// edge would glue it to the buttons beside it.
function bbKeep(label) {
  return String(label).replace(/ /g, BB_NOBREAK);
}

function bbButton(label) {
  return '[ICODE]' + bbKeep(label) + '[/ICODE]';
}

function bbPageNav(page, total) {
  var parts = [];
  if (page > 1) { parts.push(bbButton('‹ Prev')); }
  pageList(page, total).forEach(function (p) {
    if (p === '…') {
      parts.push('…');
    } else if (p === page) {
      parts.push('[B][COLOR=' + BB_ACCENT + ']' + bbKeep(p) + '[/COLOR][/B]');
    } else {
      parts.push(bbButton(p));
    }
  });
  if (page < total) { parts.push(bbButton('Next ›')); }
  return '[RIGHT][COLOR=' + BB_MUTED + ']Page ' + page + ' of ' + total + '[/COLOR]' + bbGap(3) + '[SIZE=4]' + parts.join(' ') + '[/SIZE][/RIGHT]';
}

function bbName(user) {
  var name = userName(user);
  var kind = userKind(user);
  if (kind === 'banned') { return '[COLOR=#8a8a8a][S]' + name + '[/S][/COLOR]'; }
  if (kind === 'mod') { return '[COLOR=#d64545]' + name + '[/COLOR]'; }
  return name;
}

function bbAvatar(name, style, px, user) {
  var url = style === 'letter' ? null : customAvatarUrl(user) || avatarUrl(name, style);
  if (url) {
    return '[IMG width="' + px + 'px"]' + url + '[/IMG]';
  }
  var color = BB_PALETTE[avatarIndex(name)];
  return px >= 48 ? '[SIZE=7][COLOR=' + color + '][B]' + initial(name) + '[/B][/COLOR][/SIZE]'
                 : '[B][COLOR=' + color + ']' + initial(name) + '[/COLOR][/B]';
}

// Titles under the name: the OP, staff, verified and banned members in their
// banner colour, anything else muted. No titles at all is a Registered Member.
function bbTags(user, op) {
  var tags = [];
  if (op) {
    tags.push('[B][COLOR=' + BB_ACCENT + ']Original Poster[/COLOR][/B]');
  }
  ((user && user.tags) || []).forEach(function (tag) {
    if (bannerKind(tag.name)) {
      tags.push('[B][COLOR=' + bannerColor(tag.name) + ']' + tag.name + '[/COLOR][/B]');
    } else {
      tags.push('[COLOR=' + BB_MUTED + ']' + tag.name + '[/COLOR]');
    }
  });
  if (!((user && user.tags) || []).length) {
    tags.push('[COLOR=' + BB_MUTED + ']Registered Member[/COLOR]');
  }
  return tags;
}

// Icons rather than "Joined:", "Posts:" and "Reputation:", which made the
// lines too wide for the member column.
function bbStats(user, year) {
  var stats = memberStats(user, year);
  var rep = stats.reputation.charAt(0) === '-' ? '#d64545' : '#4caf50';
  var icon = function (name) { return '[COLOR=' + BB_MUTED + ']' + bbIcon(name) + '[/COLOR] '; };
  return '[SIZE=2]' + icon('calendar') + stats.joined + '\n' +
    icon('comment') + stats.posts + '\n' +
    icon('thumbs-up') + '[COLOR=' + rep + ']' + stats.reputation + '[/COLOR][/SIZE]';
}

// Reactions on the left, Reply / Quote / Report on the right.
function bbFoot(reactions) {
  var buttons = [bbIcon('reply') + ' Reply', bbIcon('quote-left') + ' Quote', bbIcon('flag') + ' Report'].join(bbGap(5));
  return '[FRIGHT]' + bbMuted(buttons) + '[/FRIGHT]' + (reactions.length ? '[SIZE=2]' + reactions.map(function (r) {
    return r.emoji + BB_NOBREAK + r.count;
  }).join(bbGap(3)) + '[/SIZE]' : ' ');
}

// A typed @Name becomes a real mention when it's posted. A word joiner after
// the @ looks the same and stops that. Links (Tinmother's own fake mentions),
// [PLAIN] and code are left alone, as XenForo leaves them.
function bbSafeMentions(text) {
  return String(text).split(/(\[url[^\]]*\][\s\S]*?\[\/url\]|\[(plain|code|icode|php|html)\][\s\S]*?\[\/\2\])/i)
    .map(function (part, i) {
      if (i % 3 === 1) { return part; }
      if (i % 3 === 2) { return ''; }
      return part.replace(/(^|[\s\](,\/'"])@(?=[^\s\[@⁠])/g, '$1@⁠');
    }).join('');
}

// One post, as its own table.
function bbPost(entry, thread, options) {
  var post = entry.post;
  var name = userName(post.user);
  var pm = !!thread.isPrivate;
  var isOp = !pm && sameUser(post.user, thread.op && thread.op.user);
  var content = bbSafeMentions(String(post.content || '').replace(/\s+$/, ''));
  var tags = bbTags(post.user, isOp);
  var extras = options.ctx.extras && !pm;
  var foot = bbFoot(extras ? postReactions(post, entry.number, options.viewCount) : []);
  var number = bbMuted('#' + entry.number);
  var date = bbMuted(post.date || '');

  if (options.layout === 'stacked') {
    return [
      '[TABLE]',
      '[TR]',
      '[TH][LEFT][FRIGHT]' + number + '[/FRIGHT]' + bbAvatar(name, options.avatars, 40, post.user) + ' [B]' + bbName(post.user) + '[/B]' + bbGap(3) +
        '[SIZE=2]' + tags.join('  ·  ') + '[/SIZE][/LEFT][/TH]',
      '[/TR]',
      '[TR]',
      '[TD]' + date + (extras ? bbGap(3) + bbMuted(memberLine(post.user, options.ctx.year)) : '') + '\n\n' + content + '\n\n' + foot + '[/TD]',
      '[/TR]',
      '[/TABLE]'
    ].join('\n');
  }
  var member = bbAvatar(name, options.avatars, 48, post.user) + '\n' +
    '[B]' + bbName(post.user) + '[/B]\n' +
    '[SIZE=2]' + tags.join('\n') + '[/SIZE]' +
    (extras ? '\n\n' + bbStats(post.user, options.ctx.year) : '') +
    '\n' + BB_SPACER;
  return [
    '[TABLE]',
    '[TR]',
    '[TD][FLEFT][CENTER]' + member + '[/CENTER][/FLEFT]' + BB_INDENT_OPEN + '[FRIGHT]' + number + '[/FRIGHT]' + date + '\n\n' +
      content + '\n\n' + foot + BB_INDENT_CLOSE + '[/TD]',
    '[/TR]',
    '[/TABLE]'
  ].join('\n');
}

function memberLine(user, year) {
  var stats = memberStats(user, year);
  return 'Joined ' + stats.joined + '  ·  ' + stats.posts + ' posts';
}

function bbPosts(entries, thread, options) {
  return entries.map(function (entry) { return bbPost(entry, thread, options); }).join('\n');
}

// Every message of a conversation, numbered from 1, with no pages: XenForo
// conversations rarely run past one page.
function conversationEntries(thread) {
  return [thread.op || {}].concat(thread.replies || []).map(function (post, i) {
    return { post: post, number: i + 1 };
  });
}

// The forum's banner and nav bar, with the reader's inbox, alerts and name.
function bbHeader(snapshot, ctx, options) {
  var me = snapshot.perspective;
  var badge = function (icon, count) {
    return bbIcon(icon) + (count ? ' [SIZE=2][B][COLOR=#e0533d]' + count + '[/COLOR][/B][/SIZE]' : '');
  };
  var tabs = NAV_TABS.map(function (tab, i) {
    return i === 0 ? '[B][COLOR=' + BB_ACCENT + ']' + tab + '[/COLOR][/B]' : tab;
  }).join(bbGap(6));
  var emblem = options.trim >= 3 ? '' : '[FLEFT][IMG width="48px"]' + FORUM_ASSETS + 'emblem.png[/IMG][/FLEFT]';
  var avatar = options.trim >= 1 ? '' : bbAvatar(userName(me), options.avatars, 20, me) + ' ';
  return [
    '[TABLE]',
    '[TR]',
    '[TH][LEFT]' + emblem + '[SIZE=6][B]' + ctx.logo + '[/B][/SIZE]' +
      (ctx.tagline ? '\n[SIZE=3][I]' + ctx.tagline + '[/I][/SIZE]' : '') + '[/LEFT][/TH]',
    '[/TR]',
    '[TR]',
    '[TD][FRIGHT]' + badge('envelope', ctx.badges.inbox) + bbGap(6) + badge('bell', ctx.badges.alerts) + bbGap(6) +
      avatar + '[B]' + userName(me) + '[/B][/FRIGHT]' + tabs + '[/TD]',
    '[/TR]',
    '[/TABLE]'
  ].join('\n');
}

function bbThread(thread, snapshot, options) {
  var ctx = options.ctx;
  var info = threadLayout(thread, snapshot.postsPerPage);
  var stats = threadStats(thread, snapshot.postsPerPage);
  var parts = ['Forums', 'Boards'].concat(locationParts(thread.location));
  var op = thread.op || {};
  var opts = { layout: options.layout, avatars: options.avatars, trim: options.trim, ctx: options.ctx, viewCount: stats.viewCount };
  var opEntry = { post: op, number: 1 };
  var meta = [bbIcon('user') + ' ' + userName(op.user)];
  var out = [];

  if (op.date) { meta.push(bbIcon('clock') + ' ' + op.date); }
  if (ctx.extras) {
    meta.push(bbIcon('eye') + ' ' + stats.views + ' views', bbIcon('comments') + ' ' + stats.replies + ' replies');
  }
  out.push(bbMuted(parts.join(' › ')));
  out.push('[HEADING=2]' + (thread.name || '') + '[/HEADING]');
  out.push(bbMuted(meta.join(bbGap(6))));

  if (info.opOnFirstPage) {
    // The OP is the first post of page 1.
    out.push(bbPageNav(1, info.endPage));
    var firstPage = info.pages.length && info.pages[0].page === 1 ? info.pages[0].posts : [];
    out.push(bbPosts([opEntry].concat(firstPage), thread, opts));
  } else {
    out.push(bbPosts([opEntry], thread, opts));
  }

  info.pages.forEach(function (page, i) {
    if (info.opOnFirstPage && i === 0) { return; }
    out.push(bbPageNav(page.page, info.endPage));
    out.push(bbPosts(page.posts, thread, opts));
  });

  var lastPage = info.pages.length ? info.pages[info.pages.length - 1].page : info.startPage;
  out.push(bbPageNav(lastPage, info.endPage));
  return out;
}

function bbConversation(thread, snapshot, options) {
  var opener = thread.op && thread.op.user;
  var people = pmParticipants(thread, snapshot.perspective).map(userName);
  return [
    bbMuted('Inbox › Conversations'),
    '[HEADING=2]' + bbIcon('envelope') + ' ' + (thread.name || '') + '[/HEADING]',
    bbMuted('Private conversation started by ' + userName(opener) + ', ' + ((thread.op && thread.op.date) || '') +
      bbGap(6) + 'Participants: ' + people.join(', ')),
    bbPosts(conversationEntries(thread), thread, options)
  ];
}

// How many pictures a piece of BBCode shows.
export function bbImageCount(text) {
  return (String(text).match(/\[img[\s=\]]/gi) || []).length;
}

// The forum turns away a post with more than 10 pictures. Past that, give up
// pictures in this order until it fits: the reader's own small avatar in the
// nav bar, then every post's avatar (they become letters), then the emblem.
// Pictures in the posts themselves are the writer's to cut.
export function forumBBCode(snapshot, options) {
  options = options || {};
  var text;
  for (var trim = 0; trim <= 3; trim++) {
    text = forumBBCodeTrimmed(snapshot, options, trim);
    if (bbImageCount(text) <= BB_IMAGE_LIMIT) { break; }
  }
  return text;
}

function forumBBCodeTrimmed(snapshot, options, trim) {
  var opts = {
    layout: options.layout === 'stacked' ? 'stacked' : 'sidebar',
    avatars: trim >= 2 ? 'letter' : avatarStyle(options.avatars),
    trim: trim,
    ctx: forumContext(snapshot)
  };
  var out = [bbHeader(snapshot, opts.ctx, opts)];

  (snapshot.threads || []).forEach(function (thread, threadIndex) {
    if (threadIndex > 0) {
      out.push('[HR][/HR]');
    }
    out.push('');
    out.push.apply(out, thread.isPrivate ? bbConversation(thread, snapshot, opts) : bbThread(thread, snapshot, opts));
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
  ' ': 'sp', '_': 'ln', '-': 'hy', '.': 'dt', '\'': 'ap', '!': 'ex', '?': 'qm', '&': 'am',
  ':': 'co', ',': 'cm', '(': 'lp', ')': 'rp', '#': 'hs', '@': 'at', '/': 'sl', '+': 'pl'
};

// Other characters a name, tagline or file name may have, as fm-g-x<hex>: the
// rest of ASCII, accented Latin letters, dashes, curly quotes and a few signs.
var GLYPH_CODES = (function () {
  var codes = [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x203a, 0x20ac, 0x2122, 0x2605, 0x2665];
  '"$%*;<=>[\\]^`{|}~'.split('').forEach(function (ch) { codes.push(ch.charCodeAt(0)); });
  for (var code = 0xa1; code <= 0x17f; code++) {
    if (code !== 0xad) { codes.push(code); }
  }
  return codes;
}());

// Lower-case class names only, in case anything on the way normalises case.
function glyphClass(ch) {
  if (/[a-z0-9]/.test(ch)) { return 'fm-g-' + ch; }
  if (/[A-Z]/.test(ch)) { return 'fm-g-u' + ch.toLowerCase(); }
  if (GLYPH_PUNCT[ch]) { return 'fm-g-' + GLYPH_PUNCT[ch]; }
  return GLYPH_CODES.indexOf(ch.charCodeAt(0)) >= 0 ? 'fm-g-x' + ch.charCodeAt(0).toString(16) : null;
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

function htmlPageHead(page, total, first) {
  return '<p class="fm-pagehead' + (first ? ' fm-first' : '') + '"><strong>' + classicOnly('(Showing ') +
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
  return '<p class="fm-pagenav' + (total > 1 ? '' : ' fm-single') + '"><strong>' + classicOnly('End of Page.&nbsp;&nbsp;&nbsp;') +
    (page > 1 ? '<span class="fm-pg fm-prev"></span>' : '') + parts.join('') +
    (page < total ? '<span class="fm-pg fm-next"></span>' : '') + '</strong></p>';
}

// Staff, verified and banned members and the OP get a coloured banner; other
// titles are plain text under the name.
function htmlBanners(user, isOp) {
  var banners = [];
  if (isOp) {
    banners.push('<span class="fm-banner fm-bn-op">' + classicOnly('(') + 'Original Poster' + classicOnly(')') + '</span>');
  }
  ((user && user.tags) || []).forEach(function (tag) {
    var kind = bannerKind(tag.name);
    banners.push('<span class="' + (kind ? 'fm-banner fm-bn-' + kind : 'fm-rank') + '">' + classicOnly('(') + escapeHtml(tag.name) +
      classicOnly(')') + '</span>');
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

// An avatar only the skin draws: the member's letter, or their picture over it.
function htmlAvatar(user) {
  var name = userName(user);
  var picture = ao3AvatarClass(user);
  return '<span class="fm-avatar fm-av' + avatarIndex(name) + (picture ? ' fm-avimg ' + picture : '') + '">' + glyphs(initial(name)) + '</span>';
}

// Joined, posts and reputation. The labels are in the skin.
function htmlStats(user, year) {
  var stats = memberStats(user, year);
  var line = function (cls, value) {
    return '<span class="fm-stat ' + cls + '"><span class="fm-sv">' + glyphs(value) + '</span></span>';
  };
  return '<span class="fm-stats">' + line('fm-joined', stats.joined) + line('fm-posts', stats.posts) +
    line('fm-rep ' + (stats.reputation.charAt(0) === '-' ? 'fm-rep-down' : 'fm-rep-up'), stats.reputation) + '</span>';
}

// Reactions on the left, Reply / Quote / Report on the right.
function htmlFoot(reactions, isOp) {
  return '<span class="fm-foot">' + reactions.map(function (r) {
    return '<span class="fm-react fm-r-' + r.key + '">' + glyphs(r.count) + '</span>';
  }).join('') + (reactions.length && isOp ? '<span class="fm-react fm-r-add"></span>' : '') +
    '<span class="fm-btns"><span class="fm-btn fm-btn-reply"></span><span class="fm-btn fm-btn-quote"></span>' +
    '<span class="fm-btn fm-btn-report"></span></span></span>';
}

// A picture on a line of its own is shown big, with its file name under it.
function htmlAttachments(html) {
  return html.replace(/(^|<p>|<br \/>)<img class="fm-img"( src="([^"]*)"[^>]*\/>)(?=<br \/>|<\/p>|$)/g, function (m, before, rest, src) {
    return before + '<img class="fm-img fm-img-big"' + rest + '<span class="fm-attach">' + glyphs(attachmentName(src)) + '</span>';
  });
}

// One post. Unstyled it is exactly the Classic PHO paragraph:
//   <strong>►Bagrat </strong> (Original Poster) (Veteran Member)<br />
//   Replied On Jan 2nd 2011:<br />
//   first paragraph of the post</p> <p>the rest ...
// and in a private message "<strong>Bagrat:</strong> first paragraph".
// Everything else about it is an empty span the skin fills in.
// `o.lead` is put at the start of the first paragraph (the thread title).
function htmlPost(post, o, bbToHtml, ctx) {
  var name = userName(post.user);
  var kind = userKind(post.user);
  // Classic PHO prints a post's line breaks as they are, blank lines included,
  // in one paragraph; AO3 also drops paragraph margins inside a reply's <dd>.
  var html = bbToHtml ? bbToHtml(post.content || '', 'ao3', { lineBreaks: true, colorClass: ao3ColorClass, fontClass: ao3FontClass }) :
    (post.content ? '<p>' + escapeHtml(post.content).replace(/\r?\n/g, '<br />') + '</p>' : '');
  var body = splitLead(ctx.extras ? htmlAttachments(html) : html);
  var nameHtml = '<strong class="fm-name' + (kind ? ' fm-name-' + kind : '') + '">' +
    (o.reply ? classicOnly('►') : '') + escapeHtml(name) + classicOnly(o.pm ? ':' : ' ') + '</strong>';
  var hasTags = !!(post.user && post.user.tags && post.user.tags.length);
  var user = '<span class="fm-user">' + htmlAvatar(post.user) +
    [nameHtml].concat(o.pm ? [] : htmlBanners(post.user, o.isOp)).join(' ') +
    (o.pm || hasTags ? '' : '<span class="fm-rank fm-rank-none"></span>') +
    (o.pm || !ctx.extras ? '' : htmlStats(post.user, ctx.year)) + '</span>';
  var num = '<span class="fm-num">' + glyphs(o.number) + '</span>';
  var foot = htmlFoot(o.pm || !ctx.extras ? [] : postReactions(post, o.number, o.viewCount), !!o.lead);
  var lead;

  if (o.pm) {
    lead = user + '<span class="fm-attr">' + num + '</span>' + (body.first ? ' ' + body.first : '');
  } else {
    lead = user + FM_BR + '<span class="fm-attr">' + classicOnly(o.label + ' ') +
      '<span class="fm-date">' + escapeHtml(post.classicDate || post.date || '') + '</span>' + classicOnly(':') + num + '</span>' +
      (body.first ? FM_BR + body.first : '');
  }

  // The foot goes at the end of the post's last paragraph. A post that ends in
  // a quote or a list has none, so it gets a paragraph with nothing but empty
  // spans in it, which takes up no room when the skin is hidden.
  var rest = body.rest;
  if (!rest) {
    lead += foot;
  } else if (/(^|\n)<p>[^\n]*<\/p>$/.test(rest)) {
    rest = rest.replace(/<\/p>$/, foot + '</p>');
  } else {
    rest += '\n<p class="fm-footp">' + foot + '</p>';
  }

  var tag = o.reply ? 'dd' : 'div';
  return [
    '<' + tag + ' class="fm-post' + (o.cls ? ' ' + o.cls : '') + '">',
    '<p class="fm-lead">' + (o.lead || '') + lead + '</p>',
    rest,
    '</' + tag + '>'
  ].filter(function (line) { return line !== ''; }).join('\n');
}

// Under the title: who started it, when, views and replies, and the pages.
function htmlMeta(thread, info, stats, ctx) {
  var op = thread.op || {};
  var item = function (icon, text) { return '<span class="fm-mi fm-mi-' + icon + '">' + glyphs(text) + '</span>'; };
  var current = info.pages.length ? info.pages[0].page : info.startPage;
  var pager = info.endPage < 2 ? '' : '<span class="fm-pager">' + topPageList(current, info.endPage).map(function (p) {
    return p === '…' ? '<span class="fm-pg fm-pg-dots"></span>' :
      '<span class="fm-pg' + (p === current ? ' fm-pg-on' : '') + '">' + glyphs(p) + '</span>';
  }).join('') + (current < info.endPage ? '<span class="fm-pg fm-pg-more"></span>' : '') + '</span>';
  return '<span class="fm-meta">' + item('user', userName(op.user)) + (op.date ? item('clock', op.date) : '') +
    (ctx.extras ? item('eye', stats.views) + item('comments', stats.replies) : '') + pager + '</span>';
}

function htmlCrumbs(parts) {
  return parts.map(function (part, i) {
    return '<span class="fm-crumb' + (i === parts.length - 1 ? ' fm-crumb-on' : '') + '">' + escapeHtml(part) + '</span>';
  }).join('<span class="fm-sep">' + classicOnly(' ► ') + '</span>');
}

function htmlThread(thread, snapshot, bbToHtml, ctx) {
  var info = threadLayout(thread, snapshot.postsPerPage);
  var stats = threadStats(thread, snapshot.postsPerPage);
  var op = thread.op || {};
  var head = '<span class="fm-thead">' +
    '<strong class="fm-title">' + classicOnly('♦ Topic: ') + escapeHtml(thread.name || '') + '</strong>' + FM_BR +
    '<strong class="fm-crumbs">' + classicOnly('In: ') + htmlCrumbs(['Boards'].concat(locationParts(thread.location))) +
    '<span class="fm-search">' + glyphs(ctx.search) + '</span></strong>' + FM_BR +
    htmlMeta(thread, info, stats, ctx) + '</span>';
  var out = [];

  out.push('<div class="fm-thread">');
  out.push(htmlPost(op, { isOp: !!op.user, label: 'Posted On', number: 1, lead: head, cls: 'fm-op', viewCount: stats.viewCount }, bbToHtml, ctx));

  info.pages.forEach(function (page, i) {
    out.push(htmlPageHead(page.page, info.endPage, i === 0));
    // Classic indents the replies. A <dd> is the one indent AO3 gives without
    // a line beside it (a blockquote has one, and loses its paragraph spacing).
    out.push('<dl class="fm-replies">');
    page.posts.forEach(function (entry) {
      out.push(htmlPost(entry.post, {
        reply: true,
        isOp: sameUser(entry.post.user, op.user),
        label: 'Replied On',
        number: entry.number,
        viewCount: stats.viewCount
      }, bbToHtml, ctx));
    });
    out.push('</dl>');
    out.push(htmlPageEnd(page.page, info.endPage));
  });

  out.push('<p class="fm-sq" align="center">■</p>');
  out.push('</div>');
  return out.join('\n');
}

function htmlConversation(thread, snapshot, bbToHtml, ctx) {
  var out = [];
  out.push('<div class="fm-thread fm-pm">');
  out.push('<p class="fm-pmhead"><strong class="fm-pmfrom">' + classicOnly('♦ ') + 'Private Message ' +
    escapeHtml(pmHeadline(thread, snapshot.perspective)) + '</strong>' + FM_BR +
    '<span class="fm-title"><strong class="fm-x">Subject:</strong>' + classicOnly(' ') + '<span class="fm-pm-tag"></span>' +
    escapeHtml(thread.name || '') + '</span></p>');
  conversationEntries(thread).forEach(function (entry) {
    out.push(htmlPost(entry.post, { pm: true, number: entry.number }, bbToHtml, ctx));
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
  var ctx = forumContext(snapshot);
  var badge = function (text) { return text ? '<span class="fm-badge">' + glyphs(text) + '</span>' : ''; };
  // The "Welcome to…" notice is Classic PHO's. The forum look hides it: the
  // header shows who is logged in instead.
  var notice = ['<strong>Welcome to the ' + escapeHtml(DEFAULT_FORUM_NAME) + ' message boards.</strong>',
    'You are currently logged in, <u>' + escapeHtml(userName(snapshot.perspective)) + '</u>',
    'You are viewing:'
  ].concat(viewingLines(snapshot).map(function (line) { return '• ' + escapeHtml(line); }));
  var out = [];

  out.push('<div class="fm-forum">');
  out.push('<p class="fm-top" align="center">' + classicOnly('■') + '<span class="fm-header"><span class="fm-brand"><span class="fm-emblem"></span>' +
    '<span class="fm-names"><span class="fm-logo">' + glyphs(ctx.logo) + '</span>' +
    (ctx.tagline ? '<span class="fm-tagline">' + glyphs(ctx.tagline) + '</span>' : '') + '</span></span>' +
    '<span class="fm-navrow">' + NAV_TABS.map(function (tab, i) {
      return '<span class="fm-tab' + (i === 0 ? ' fm-tab-on' : '') + ' fm-tab-' + tab.toLowerCase() + '"></span>';
    }).join('') + '<span class="fm-tools"><span class="fm-inbox">' + badge(ctx.badges.inbox) +
    '</span><span class="fm-bell">' + badge(ctx.badges.alerts) + '</span><span class="fm-me">' + htmlAvatar(snapshot.perspective) + '<span class="fm-myname">' +
    glyphs(userName(snapshot.perspective)) + '</span></span></span></span></span></p>');
  out.push('<p class="fm-notice">' + notice.join('<br />') + '</p>');
  out.push('<p class="fm-sq" align="center">■</p>');

  (snapshot.threads || []).forEach(function (thread) {
    out.push(thread.isPrivate ? htmlConversation(thread, snapshot, bbToHtml, ctx) : htmlThread(thread, snapshot, bbToHtml, ctx));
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

  var themeKey = THEMES[themeName] ? themeName : DEFAULT_THEME;
  var raised = blend(t.block, t.text, 0.07);
  var picture = function (file) { return 'background-image: url(' + FORUM_ASSETS + file + ')'; };

  rule('.fm-forum', ['margin: 1.5em 0', 'padding: 0 0 0.6em', 'background: ' + t.page, 'color: ' + t.text,
    'font-family: ' + sans, 'font-size: 0.95em', 'line-height: 1.5', 'border: 1px solid ' + t.border, 'border-radius: 4px', 'overflow: hidden']);
  rule('.fm-forum p', ['margin: 0 0 0.75em']);
  rule('.fm-forum a', ['color: ' + t.accent]);
  // Classic-only text, its line breaks, the welcome notice and the ■
  // separators. Everything the forum shows as its own block is laid out as
  // one below.
  rule('.fm-x, .fm-sq, .fm-br, .fm-notice, .fm-first, .fm-single', ['display: none']);

  // The banner and the nav sit in the first ■ line.
  rule('.fm-forum .fm-top', ['margin: 0 0 0.2em', 'text-align: left']);
  rule('.fm-header', ['display: block', 'color: ' + t.headerText]);
  rule('.fm-brand', ['display: flex', 'align-items: center', 'min-height: 4.6em', 'padding: 0.5em 0.9em', 'background-color: ' + t.header,
    picture('skyline-' + themeKey + '.jpg'), 'background-repeat: no-repeat', 'background-position: right center', 'background-size: auto 100%']);
  rule('.fm-emblem', ['display: block', 'flex: 0 0 auto', 'width: 3.5em', 'height: 3.5em', 'margin-right: 0.6em', picture('emblem.png'),
    'background-repeat: no-repeat', 'background-position: center', 'background-size: contain']);
  rule('.fm-names', ['display: block', 'min-width: 0']);
  rule('.fm-logo', ['display: block', 'font-size: 1.7em', 'font-weight: bold', 'font-style: italic', 'line-height: 1.15',
    'text-transform: uppercase', 'text-shadow: 0 1px 4px ' + t.header]);
  rule('.fm-tagline', ['display: block', 'font-size: 0.95em', 'font-style: italic', 'line-height: 1.3', 'text-shadow: 0 1px 3px ' + t.header]);
  rule('.fm-navrow', ['display: flex', 'flex-wrap: wrap', 'align-items: stretch', 'padding: 0 0.5em',
    'background: linear-gradient(to bottom, ' + blend(t.tab, t.headerText, 0.08) + ' 0%, ' + t.tab + ' 100%)',
    'border-top: 1px solid ' + blend(t.tab, t.headerText, 0.14), 'border-bottom: 1px solid ' + blend(t.tab, t.headerText, 0.2)]);
  rule('.fm-tab', ['padding: 0.5em 0.9em', 'color: ' + t.headerText]);
  rule('.fm-tab-on', ['font-weight: bold',
    'background: linear-gradient(to bottom, ' + blend(t.tab, t.accent, 0.2) + ' 0%, ' + blend(t.tab, t.accent, 0.42) + ' 100%)']);
  NAV_TABS.forEach(function (tab) { rule('.fm-tab-' + tab.toLowerCase() + ':before', ['content: "' + tab + '"']); });
  rule('.fm-tools', ['display: flex', 'align-items: center', 'margin-left: auto', 'padding: 0.25em 0.4em']);
  rule('.fm-inbox, .fm-bell', ['position: relative', 'display: block', 'width: 1.35em', 'height: 1.35em', 'margin-right: 1.3em', 'background-repeat: no-repeat',
    'background-position: center', 'background-size: contain']);
  rule('.fm-inbox', [picture('icon-envelope.png')]);
  rule('.fm-bell', [picture('icon-bell.png')]);
  rule('.fm-badge', ['position: absolute', 'top: -0.75em', 'left: 1.15em', 'min-width: 1.05em', 'padding: 0 0.3em', 'font-size: 0.68em',
    'font-weight: bold', 'line-height: 1.55', 'text-align: center', 'background: #d8343f', 'color: #ffffff', 'border-radius: 3px']);
  rule('.fm-me', ['display: flex', 'align-items: center']);
  rule('.fm-myname', ['font-size: 0.85em']);

  rule('.fm-thread', ['margin: 0 0.6em 1.2em']);
  // Breadcrumbs, title and thread details start inside the first post's
  // paragraph. They reach out over that post's padding and cover its box in
  // the page colour, so they look like they're above it.
  rule('.fm-thead', ['display: flex', 'flex-direction: column', 'margin: -0.7em -0.8em 0.8em -9.7em', 'background: ' + t.page,
    'border-bottom: 1px solid ' + t.border]);
  rule('.fm-crumbs', ['order: -1', 'display: flex', 'flex-wrap: wrap', 'align-items: center', 'margin: 0 0 0.7em', 'padding: 0.45em 0.3em',
    'font-size: 0.9em', 'font-weight: normal', 'border-bottom: 1px solid ' + t.border]);
  rule('.fm-crumb-on', ['font-weight: bold']);
  rule('.fm-sep', ['margin: 0 0.6em', 'color: ' + t.muted]);
  rule('.fm-sep:before', ['content: "›"']);
  rule('.fm-search', ['margin-left: auto', 'min-width: 8em', 'padding: 0.2em 0.8em 0.2em 2em', 'color: ' + t.muted, 'background-color: ' + t.block,
    picture('icon-search.png'), 'background-repeat: no-repeat', 'background-position: 0.6em center', 'background-size: 1em 1em',
    'border: 1px solid ' + blend(t.border, t.text, 0.12), 'border-radius: 4px']);
  rule('.fm-search:before', ['content: "Search "']);
  rule('.fm-search:after', ['content: "…"']);
  rule('.fm-title', ['display: block', 'margin: 0 0.15em 0.2em', 'font-size: 1.6em', 'font-weight: bold', 'line-height: 1.25', 'color: ' + t.text]);
  rule('.fm-meta', ['display: flex', 'flex-wrap: wrap', 'align-items: center', 'margin: 0 0.3em 0.5em', 'font-size: 0.9em', 'color: ' + t.muted]);
  rule('.fm-mi', ['margin-right: 1.1em', 'padding-left: 1.45em', 'background-repeat: no-repeat', 'background-position: left center',
    'background-size: 1.05em 1.05em']);
  ['user', 'clock', 'eye', 'comments'].forEach(function (icon) { rule('.fm-mi-' + icon, [picture('icon-' + icon + '.png')]); });
  rule('.fm-mi-eye:after', ['content: " views"']);
  rule('.fm-mi-comments:after', ['content: " replies"']);
  rule('.fm-pager', ['display: flex', 'margin: 0.2em 0 0.2em auto']);

  rule('.fm-forum .fm-pmhead', ['display: flex', 'flex-direction: column', 'margin: 0 0 0.6em']);
  rule('.fm-pmfrom', ['order: -1', 'display: block', 'margin: 0 0 0.7em', 'padding: 0.45em 0.3em', 'font-size: 0.9em', 'font-weight: normal',
    'border-bottom: 1px solid ' + t.border]);
  rule('.fm-pmfrom:before', ['content: "Inbox › "', 'color: ' + t.muted]);
  rule('.fm-pm-tag', ['display: inline-block', 'margin-right: 0.6em', 'padding: 0.1em 0.45em', 'vertical-align: middle',
    'font-size: 0.5em', 'letter-spacing: 0.05em', 'text-transform: uppercase',
    'background: ' + t.accent, 'color: ' + t.accentText, 'border-radius: 3px']);
  rule('.fm-pm-tag:before', ['content: "Private"']);

  // The replies' list, which AO3 indents; the forum doesn't.
  rule('.fm-forum .fm-replies', ['margin: 0', 'padding: 0', 'border: none']);

  rule('.fm-forum .fm-pagehead, .fm-forum .fm-pagenav', ['margin: 0.6em 0', 'font-size: 0.9em']);
  rule('.fm-pagehead strong, .fm-pagenav strong', ['font-weight: normal']);
  rule('.fm-pagehead', ['padding: 0.25em 0.8em', 'text-align: center', 'color: ' + t.muted, 'background: ' + t.notice,
    'border: 1px solid ' + t.border, 'border-radius: 4px']);
  rule('.fm-pagelabel', ['display: inline-block']);
  rule('.fm-pagelabel:first-letter', ['text-transform: uppercase']);
  rule('.fm-pagenav', ['text-align: right']);
  rule('.fm-pg', ['display: inline-block', 'min-width: 1em', 'margin: 0 0 0 -1px', 'padding: 0.15em 0.6em', 'text-align: center',
    'text-decoration: none', 'background: ' + t.block, 'border: 1px solid ' + blend(t.border, t.text, 0.12), 'color: ' + t.text]);
  rule('.fm-pg-on', ['font-weight: bold', 'background: ' + blend(t.block, t.accent, 0.4)]);
  rule('.fm-pg-gap', ['margin: 0 0.2em', 'color: ' + t.muted]);
  rule('.fm-pg-dots:before', ['content: "…"']);
  rule('.fm-pg-more:before', ['content: "›"']);
  rule('.fm-prev:before', ['content: "‹ Prev"']);
  rule('.fm-next:before', ['content: "Next ›"']);

  // A post is the Classic paragraph(s) in a box. The box's background paints
  // the member column and the line beside it all the way down; the member's
  // details float out into the box's left padding, on top of that.
  rule('.fm-forum .fm-post', ['overflow: hidden', 'margin: 0 0 0.6em', 'padding: 0.7em 0.8em 0.7em 9.7em',
    'background: linear-gradient(to right, ' + t.user + ' 8.95em, ' + t.border + ' 8.95em, ' + t.border + ' 9.02em, ' + t.block + ' 9.02em)',
    'border: 1px solid ' + t.border, 'border-radius: 5px', 'word-wrap: break-word']);
  rule('.fm-forum .fm-op', ['border: none', 'box-shadow: inset 0 0 0 1px ' + t.border]);
  rule('.fm-pm .fm-post', ['border-left: 3px solid ' + t.accent]);
  rule('.fm-user', ['float: left', 'display: block', 'box-sizing: border-box', 'width: 8.95em', 'margin: 0 0 0 -9.7em',
    'padding: 0.1em 0.6em 0.6em', 'line-height: 1.4']);
  rule('.fm-avatar', ['display: block', 'width: 2.1em', 'height: 2.1em', 'margin: 0 0 0.2em', 'line-height: 2.1em',
    'font-size: 1.6em', 'font-weight: bold', 'text-align: center', 'color: #ffffff', 'border-radius: 50%',
    'box-shadow: 0 0 0 1px ' + blend(t.user, t.text, 0.3)]);
  rule('.fm-op .fm-avatar', ['font-size: 2.3em']);
  rule('.fm-me .fm-avatar', ['margin: 0 0.6em 0 0', 'font-size: 0.8em']);
  rule('.fm-name', ['display: block', 'font-weight: bold', 'font-size: 1.05em', 'line-height: 1.3', 'color: ' + t.text]);
  rule('.fm-name-mod', ['color: #e46a6a']);
  rule('.fm-name-banned', ['color: ' + t.muted, 'text-decoration: line-through']);
  rule('.fm-rank', ['display: block', 'font-size: 0.85em']);
  rule('.fm-rank-none:before', ['content: "Registered Member"']);
  rule('.fm-banner', ['display: inline-block', 'margin: 0.25em 0.2em 0 0', 'padding: 0.05em 0.5em', 'font-size: 0.75em', 'font-weight: bold',
    'line-height: 1.5', 'color: #ffffff', 'border-radius: 3px']);
  rule('.fm-stats', ['display: block', 'margin-top: 0.6em', 'font-size: 0.8em']);
  rule('.fm-stat', ['display: flex', 'flex-wrap: wrap', 'justify-content: space-between']);
  rule('.fm-sv', ['white-space: nowrap']);
  rule('.fm-joined:before', ['content: "Joined:"']);
  rule('.fm-posts:before', ['content: "Posts:"']);
  rule('.fm-rep:before', ['content: "Reputation:"']);
  rule('.fm-rep-up .fm-sv', ['color: ' + (themeKey === 'daylight' ? '#3f8f2f' : '#8fc46a')]);
  rule('.fm-rep-down .fm-sv', ['color: #e46a6a']);
  rule('.fm-attr', ['display: block', 'overflow: hidden', 'padding-bottom: 0.35em', 'margin-bottom: 0.6em', 'border-bottom: 1px solid ' + t.border,
    'font-size: 0.87em', 'color: ' + t.muted]);
  rule('.fm-op .fm-attr', ['display: none']);
  rule('.fm-num', ['float: right']);
  rule('.fm-num:before', ['content: "#"']);

  rule('.fm-forum .fm-footp', ['margin: 0']);
  rule('.fm-foot', ['display: flex', 'flex-wrap: wrap', 'align-items: center', 'margin: 1.1em 0 -0.6em', 'font-size: 0.87em', 'line-height: 1.5']);
  rule('.fm-react', ['margin: 0 0.5em 0.3em 0', 'padding: 0.2em 0.75em', 'background: ' + raised,
    'border: 1px solid ' + blend(t.border, t.text, 0.15), 'border-radius: 1.2em']);
  REACTIONS.forEach(function (r) { rule('.fm-r-' + r.key + ':before', ['content: "' + r.css + '"', 'margin-right: 0.45em']); });
  rule('.fm-r-add:before', ['content: "+"']);
  rule('.fm-btns', ['display: flex', 'flex-wrap: wrap', 'margin-left: auto']);
  rule('.fm-btn', ['margin: 0 0.35em 0.3em 0', 'padding: 0.15em 0.6em', 'background-color: ' + raised,
    'border: 1px solid ' + blend(t.border, t.text, 0.2), 'border-radius: 4px']);
  rule('.fm-btn-reply, .fm-btn-quote', ['padding-left: 1.9em', 'background-repeat: no-repeat', 'background-position: 0.6em center',
    'background-size: 0.95em 0.95em']);
  rule('.fm-btn-reply', [picture('icon-reply.png')]);
  rule('.fm-btn-quote', [picture('icon-quote.png')]);
  rule('.fm-btn-reply:before', ['content: "Reply"']);
  rule('.fm-btn-quote:before', ['content: "Quote"']);
  rule('.fm-btn-report:before', ['content: "Report"']);
  rule('.fm-img-big', ['display: block', 'margin: 0.5em auto 0']);
  rule('.fm-attach', ['display: block', 'width: auto', 'text-align: left', 'margin: 0.3em 0 0', 'padding-left: 1.6em', 'font-size: 0.9em', 'color: ' + t.muted,
    picture('icon-download.png'), 'background-repeat: no-repeat', 'background-position: left center', 'background-size: 1.05em 1.05em']);

  BB_PALETTE.forEach(function (color, i) {
    rule('.fm-av' + i, ['background-color: ' + color]);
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
  GLYPH_CODES.forEach(function (code) {
    rules.push('.fm-g-x' + code.toString(16) + ':before { content: "\\' + code.toString(16) + '"; }');
  });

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
    'bb-list': 'margin: 0 0 0 1.6em; padding: 0',
    'bb-align-center': 'text-align: center',
    'bb-align-right': 'text-align: right',
    'bb-align-left': 'text-align: left',
    'bb-align-justify': 'text-align: justify'
  };
  [0.65, 0.8, 1, 1.15, 1.4, 1.7, 2.1].forEach(function (size, i) {
    styles['bb-size-' + (i + 1)] = 'font-size: ' + size + 'em';
  });
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].forEach(function (level) {
    styles['bb-indent-' + level] = 'margin-left: ' + (2 * level) + 'em';
  });
  return styles;
}

// Tags with no class of their own that still need the forum look.
function flTagStyles(t) {
  return {
    a: 'color: ' + t.accent,
    // fiction.live's stylesheet takes the bullets off every <li>, but its
    // editor moves a list's style onto the items, which puts them back.
    ul: 'list-style-type: disc',
    ol: 'list-style-type: decimal',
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

// Text loose beside a block (a quote, a list, a picture) gets a <p> from the
// editor, with a paragraph's margins. Put each such run in a <div> instead.
function flRuns(html) {
  var out = [];
  var run = '';
  var open = [];
  var blocks = false;
  var flush = function () {
    if (run) { out.push('<div>' + run + '</div>'); }
    run = '';
  };
  (html.match(/<[^>]+>|[^<]+/g) || []).forEach(function (piece) {
    var tag = /^<(\/?)([a-z0-9-]+)/i.exec(piece);
    var isBlock = !!tag && /^(div|ul|ol|li|table|thead|tbody|tr|td|th|pre|hr|h[1-6]|blockquote|p)$/i.test(tag[2]);
    var isVoid = !!tag && FL_VOID[tag[2].toLowerCase()];
    if (isBlock && !tag[1] && !open.length) { flush(); blocks = true; }
    run += piece;
    if (tag && tag[1]) { open.pop(); } else if (tag && !isVoid) { open.push(tag[2]); }
    // A block at the top level has just ended.
    if (isBlock && !open.length) { out.push(run); run = ''; }
  });
  flush();
  return blocks ? out.join('') : html;
}

function flStyle(parts) {
  return ' style="' + escapeHtml(parts.join('; ')) + '"';
}

function flImage(url, styles) {
  return '<img src="' + escapeHtml(url) + '"' + flStyle(styles) + ' />';
}

// A picture on its own. The editor puts a loose <img> beside blocks in a new
// <p>, with a paragraph's margins; in a box of its own it's left alone.
function flPicture(url, box, styles) {
  return '<div' + flStyle(box) + '>' + flImage(url, ['display: block', 'margin: 0'].concat(styles)) + '</div>';
}

// A small picture before a label. Inline images keep their place in a line.
function flIcon(name, size, margin) {
  return flImage(FORUM_ASSETS + 'icon-' + name + '.png', ['display: inline-block', 'width: ' + (size || 1) + 'em', 'height: ' + (size || 1) + 'em',
    'margin: ' + (margin || '0 0.35em 0 0'), 'vertical-align: -0.12em']);
}

function flAvatar(user, style, size, margin) {
  var name = userName(user);
  var url = customAvatarUrl(user) || avatarUrl(name, style);
  var box = ['display: block', 'width: ' + size + 'em', 'height: ' + size + 'em', 'margin: ' + margin, 'border-radius: 50%'];
  if (url) {
    return flPicture(url, box.concat(['overflow: hidden']), ['width: ' + size + 'em', 'height: ' + size + 'em', 'object-fit: cover', 'border-radius: 50%']);
  }
  return '<div' + flStyle(box.concat(['line-height: ' + size + 'em', 'text-align: center', 'background: ' + BB_PALETTE[avatarIndex(name)],
    'color: #ffffff'])) + '><span style="font-size: ' + (size / 2).toFixed(1) + 'em"><strong>' + escapeHtml(initial(name)) + '</strong></span></div>';
}

function flName(user, t) {
  var kind = userKind(user);
  var color = kind === 'banned' ? t.muted : kind === 'mod' ? '#e46a6a' : t.text;
  return '<div' + flStyle(['font-size: 1.1em', 'line-height: 1.3', 'color: ' + color, 'overflow-wrap: break-word',
    kind === 'banned' ? 'text-decoration: line-through' : 'text-decoration: none']) + '><strong>' + escapeHtml(userName(user)) + '</strong></div>';
}

// Staff, verified and banned members and the OP get a coloured banner; other
// titles are plain text.
function flTitles(user, isOp, t) {
  var out = [];
  var plain = function (label) {
    out.push('<div' + flStyle(['font-size: 0.85em', 'color: ' + t.text]) + '>' + escapeHtml(label) + '</div>');
  };
  var banner = function (label, bg, fg) {
    out.push('<div><span' + flStyle(['display: inline-block', 'margin: 0.25em 0 0', 'padding: 0.05em 0.5em', 'font-size: 0.75em', 'line-height: 1.5',
      'border-radius: 3px', 'background: ' + bg, 'color: ' + fg]) + '><strong>' + escapeHtml(label) + '</strong></span></div>');
  };
  var tags = (user && user.tags) || [];
  if (isOp) { banner('Original Poster', t.accent, t.accentText); }
  tags.forEach(function (tag) {
    var kind = bannerKind(tag.name);
    if (kind) { banner(tag.name, kind === 'mod' ? '#d64545' : kind === 'verified' ? '#3a8fd6' : '#8a8a8a', '#ffffff'); } else { plain(tag.name); }
  });
  if (!tags.length) { plain('Registered Member'); }
  return out.join('');
}

function flStats(user, year, t, themeKey) {
  var stats = memberStats(user, year);
  var down = stats.reputation.charAt(0) === '-';
  var line = function (label, value, color) {
    return '<div' + flStyle(['display: flex', 'justify-content: space-between', 'color: ' + t.text]) + '><span style="margin-right: 0.6em">' + label +
      '</span><span' + flStyle(['margin-left: auto', 'white-space: nowrap'].concat(color ? ['color: ' + color] : [])) + '>' + escapeHtml(value) + '</span></div>';
  };
  return '<div' + flStyle(['flex: 1 1 100%', 'margin-top: 0.6em', 'font-size: 0.8em']) + '>' + line('Joined:', stats.joined) + line('Posts:', stats.posts) +
    line('Reputation:', stats.reputation, down ? '#e46a6a' : themeKey === 'daylight' ? '#3f8f2f' : '#8fc46a') + '</div>';
}

// Reactions on the left, Reply / Quote / Report on the right. Spaces between
// the chips keep the editor from merging them.
function flFoot(reactions, isOp, t) {
  var raised = blend(t.block, t.text, 0.07);
  var chip = function (text) {
    return '<span' + flStyle(['display: inline-block', 'margin: 0 0.3em 0.3em 0', 'padding: 0.2em 0.75em', 'background: ' + raised,
      'border: 1px solid ' + blend(t.border, t.text, 0.15), 'border-radius: 1.2em', 'color: ' + t.text]) + '>' + text + '</span>';
  };
  var button = function (label, icon) {
    return '<span' + flStyle(['display: inline-block', 'margin: 0 0 0.3em 0.2em', 'padding: 0.15em 0.65em', 'background: ' + raised,
      'border: 1px solid ' + blend(t.border, t.text, 0.2), 'border-radius: 4px', 'color: ' + t.text]) + '>' + (icon || '') + label + '</span>';
  };
  var chips = reactions.map(function (r) { return chip(r.emoji + ' ' + escapeHtml(r.count)); });
  if (chips.length && isOp) { chips.push(chip('+')); }
  return '<div' + flStyle(['display: flex', 'flex-wrap: wrap', 'align-items: center', 'margin-top: 1.1em', 'font-size: 0.9em']) + '>' +
    (chips.length ? '<div style="margin-right: 1em">' + chips.join(' ') + '</div>' : '') +
    '<div style="margin-left: auto">' + [button('Reply', flIcon('reply', 0.9)), button('Quote', flIcon('quote', 0.9)), button('Report')].join(' ') +
    '</div></div>';
}

// A picture on a line of its own is centred, with its file name under it. The
// marker is for the line break after it, which the new block makes spare. Not in
// a spoiler: fiction.live's <spoiler> breaks with blocks inside.
function flAttachments(html, t) {
  return html.replace(/(^|<br \/>|<div\b[^>]*>)(<img src="([^"]*)" style="(?:width: \d+px; )?)max-width: 100%; margin: 0\.3em 0(" \/>)(?=<br \/>|<\/div>|$)/g, function (m, before, open, src, close) {
    return before + '<div style="text-align: center">' + open + 'max-width: 100%; margin: 0.5em auto 0' + close + '</div><div' +
      flStyle(['margin: 0.3em 0 0', 'text-align: left', 'font-size: 0.9em', 'color: ' + t.muted]) + '>' + flIcon('download') + escapeHtml(attachmentName(src)) + '</div>\u0000';
  }).replace(/\u0000(<br \/>)?/g, '');
}

function flPost(post, o, t, options, ctx) {
  var bbToHtml = options.bbToHtml;
  var body = post.content ? (bbToHtml ? fictionLiveBody(bbToHtml(post.content, 'xf'), options.theme) :
    escapeHtml(post.content).replace(/\r?\n/g, '<br />')) : '';
  var extras = ctx.extras && !o.pm;
  body = flRuns(ctx.extras ? flAttachments(body, t) : body);
  // The member column sits beside the post, or above it when there's no room.
  return '<div' + flStyle(['display: flex', 'flex-wrap: wrap', 'margin: 0 0 0.6em', 'background: ' + t.block, 'border: 1px solid ' + t.border,
      'border-radius: 5px', 'overflow: hidden'].concat(o.pm ? ['box-shadow: inset 3px 0 0 ' + t.accent] : [])) + '>' +
    '<div' + flStyle(['flex: 1 0 9.7em', 'box-sizing: border-box', 'min-width: 0', 'padding: 0.8em', 'display: flex', 'flex-wrap: wrap',
      'align-content: flex-start', 'line-height: 1.4', 'background: ' + t.user, 'box-shadow: inset -1px 0 0 ' + t.border]) + '>' +
      flAvatar(post.user, options.avatars, o.op ? 4.8 : 3.4, '0 0.7em 0.3em 0') +
      '<div style="flex: 1 1 7em; min-width: 0">' + flName(post.user, t) + (o.pm ? '' : flTitles(post.user, o.isOp, t)) + '</div>' +
      (extras ? flStats(post.user, ctx.year, t, options.theme) : '') +
    '</div>' +
    '<div' + flStyle(['flex: 999 1 22em', 'min-width: 0', 'padding: 0.7em 1em', 'display: flex', 'flex-direction: column']) + '>' +
      (o.op ? '' : '<div' + flStyle(['display: flex', 'justify-content: space-between', 'padding-bottom: 0.35em', 'margin-bottom: 0.6em',
        'box-shadow: inset 0 -1px 0 ' + t.border, 'font-size: 0.87em', 'color: ' + t.muted]) + '>' +
        '<span style="margin-right: 1em">' + escapeHtml(post.date || '') + '</span><span style="margin-left: auto">#&#8203;' + o.number + '</span></div>') +
      '<div' + flStyle(['flex: 1 0 auto', 'overflow-wrap: break-word', 'color: ' + t.text]) + '>' + body + '</div>' +
      flFoot(extras ? postReactions(post, o.number, o.viewCount) : [], o.op, t) +
    '</div>' +
  '</div>';
}

function flPageChip(label, current, t) {
  return '<span' + flStyle(['display: inline-block', 'min-width: 1em', 'margin: 0', 'padding: 0.15em 0.6em', 'text-align: center', 'border-radius: 3px',
    'border: 1px solid ' + blend(t.border, t.text, 0.12), 'background: ' + (current ? blend(t.block, t.accent, 0.4) : t.block), 'color: ' + t.text]) + '>' +
    (current ? '<strong>' + label + '</strong>' : label) + '</span>';
}

// Spaces between the chips: the editor merges neighbouring spans that have the
// same style, which would fuse "2" and "›" into one chip.
function flPager(page, total, t, words) {
  var chips = [];
  if (words && page > 1) { chips.push(flPageChip('‹ Prev', false, t)); }
  (words ? pageList : topPageList)(page, total).forEach(function (p) { chips.push(flPageChip(String(p), p === page, t)); });
  if (page < total) { chips.push(flPageChip(words ? 'Next ›' : '›', false, t)); }
  return chips.join(' ');
}

// The row under a page's posts. With scripting, links to the pages in this
// interlude are {button}s.
function flPageNav(page, info, t, variable) {
  if (info.endPage < 2) { return ''; }
  if (!variable) {
    return '<div' + flStyle(['margin: 0.6em 0', 'font-size: 0.9em', 'text-align: right']) + '>' + flPager(page, info.endPage, t, true) + '</div>';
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
  return '<div' + flStyle(['margin: 0.6em 0', 'font-size: 0.9em', 'color: ' + t.muted]) + '>Page ' + page + ' of ' + info.endPage + '</div>' +
    (buttons.length ? flCode(buttons.join('')) : '');
}

// Breadcrumbs with the search box.
function flCrumbs(parts, search, t) {
  return '<div' + flStyle(['display: flex', 'flex-wrap: wrap', 'align-items: center', 'margin: 0 0 0.7em', 'padding: 0.45em 0.3em', 'font-size: 0.9em',
      'box-shadow: inset 0 -1px 0 ' + t.border]) + '>' +
    '<div style="margin-right: 1em">' + parts.map(function (part, i) {
      return i === parts.length - 1 ? '<strong>' + escapeHtml(part) + '</strong>' : escapeHtml(part);
    }).join('<span style="color: ' + t.muted + '">&nbsp; › &nbsp;</span>') + '</div>' +
    (search ? '<div' + flStyle(['margin-left: auto', 'min-width: 10em', 'padding: 0.2em 0.6em', 'background: ' + t.block, 'color: ' + t.muted,
      'border: 1px solid ' + blend(t.border, t.text, 0.12), 'border-radius: 4px']) + '>' + flIcon('search') + 'Search ' + escapeHtml(search) + '…</div>' : '') +
    '</div>';
}

function flTitle(html, t) {
  return '<div' + flStyle(['margin: 0 0.15em 0.2em', 'font-size: 1.6em', 'line-height: 1.25', 'color: ' + t.text]) + '>' + html + '</div>';
}

function flMeta(thread, info, stats, t, ctx, variable) {
  var op = thread.op || {};
  var item = function (icon, text) {
    return '<span style="display: inline-block; margin: 0 0.7em 0 0">' + flIcon(icon) + escapeHtml(text) + '</span>';
  };
  var items = [item('user', userName(op.user))];
  if (op.date) { items.push(item('clock', op.date)); }
  if (ctx.extras) { items.push(item('eye', stats.views + ' views'), item('comments', stats.replies + ' replies')); }
  var current = info.pages.length ? info.pages[0].page : info.startPage;
  return '<div' + flStyle(['display: flex', 'flex-wrap: wrap', 'align-items: center', 'margin: 0 0.3em 0.6em', 'font-size: 0.9em', 'color: ' + t.muted]) + '>' +
    '<div>' + items.join(' ') + '</div>' +
    (info.endPage > 1 && !variable ? '<div style="margin-left: auto">' + flPager(current, info.endPage, t) + '</div>' : '') + '</div>';
}

function flThread(thread, snapshot, t, options, index, ctx) {
  var info = threadLayout(thread, snapshot.postsPerPage);
  var stats = threadStats(thread, snapshot.postsPerPage);
  var op = thread.op || {};
  // One variable per thread. Named from the thread so another chapter's
  // thread doesn't share it (scripting variables are per story).
  var variable = options.pageButtons && info.pages.length > 1 ?
    'tmp' + hashString((thread.name || '') + '|' + index + '|' + info.startPage).toString(36) : null;
  var out = [];

  out.push('<div style="margin: 0 0.6em 1.2em">');
  out.push(flCrumbs(['Boards'].concat(locationParts(thread.location)), ctx.search, t));
  out.push(flTitle('<strong>' + escapeHtml(thread.name || '') + '</strong>', t));
  out.push(flMeta(thread, info, stats, t, ctx, variable));
  if (variable) {
    out.push(flCode('{if not ' + variable + '}{set ' + variable + ' ' + info.pages[0].page + '}{/if}'));
  }
  out.push(flPost(op, { op: true, isOp: !!op.user, number: 1, viewCount: stats.viewCount }, t, options, ctx));

  info.pages.forEach(function (page, i) {
    if (variable) {
      out.push(flCode('{if ' + variable + ' == ' + page.page + '}'));
    } else if (i > 0) {
      out.push('<div' + flStyle(['margin: 0.6em 0', 'padding: 0.25em 0.8em', 'text-align: center', 'font-size: 0.9em', 'color: ' + t.muted,
        'background: ' + t.notice, 'border: 1px solid ' + t.border, 'border-radius: 4px']) + '>Page ' + page.page + ' of ' + info.endPage + '</div>');
    }
    page.posts.forEach(function (entry) {
      out.push(flPost(entry.post, { isOp: sameUser(entry.post.user, op.user), number: entry.number, viewCount: stats.viewCount }, t, options, ctx));
    });
    out.push(flPageNav(page.page, info, t, variable));
    if (variable) { out.push(flCode('{/if}')); }
  });
  out.push('</div>');
  return out.join('');
}

function flConversation(thread, snapshot, t, options, ctx) {
  var out = [];
  out.push('<div style="margin: 0 0.6em 1.2em">');
  out.push(flCrumbs(['Inbox', 'Private Message ' + pmHeadline(thread, snapshot.perspective)], '', t));
  out.push(flTitle('<span' + flStyle(['display: inline-block', 'margin-right: 0.6em', 'padding: 0.1em 0.45em', 'vertical-align: middle', 'font-size: 0.5em',
    'letter-spacing: 0.05em', 'background: ' + t.accent, 'color: ' + t.accentText, 'border-radius: 3px']) + '><strong>PRIVATE</strong></span><strong>' +
    escapeHtml(thread.name || '') + '</strong>', t));
  conversationEntries(thread).forEach(function (entry) {
    out.push(flPost(entry.post, { pm: true, number: entry.number }, t, options, ctx));
  });
  out.push('</div>');
  return out.join('');
}

// The banner with the skyline, then the nav with the reader's inbox.
function flHeader(snapshot, t, options, ctx) {
  var badge = function (text) {
    return text ? '<span' + flStyle(['display: inline-block', 'margin-left: 0.2em', 'padding: 0 0.4em', 'font-size: 0.7em', 'line-height: 1.5',
      'background: #d8343f', 'color: #ffffff', 'border-radius: 3px']) + '><strong>' + escapeHtml(text) + '</strong></span>' : '';
  };
  var tab = function (label, on) {
    return '<span' + flStyle(['display: inline-block', 'padding: 0.5em 0.9em', 'color: ' + t.headerText,
      'background: ' + (on ? blend(t.tab, t.accent, 0.34) : 'transparent')]) + '>' + (on ? '<strong>' + label + '</strong>' : label) + '</span>';
  };
  return '<div' + flStyle(['display: flex', 'align-items: center', 'justify-content: space-between', 'overflow: hidden', 'background: ' + t.header,
      'color: ' + t.headerText]) + '>' +
      // The shadow fades the skyline's left edge when there isn't room for all of it.
      '<div' + flStyle(['flex: 1 0 auto', 'position: relative', 'box-sizing: border-box', 'max-width: 100%', 'display: flex', 'align-items: center',
        'padding: 0.5em 0.9em', 'background: ' + t.header, 'box-shadow: 0 0 1.5em 1.5em ' + t.header]) + '>' +
        flPicture(FORUM_ASSETS + 'emblem.png', ['width: 3.5em', 'height: 3.5em', 'margin: 0 0.6em 0 0'], ['width: 3.5em', 'height: 3.5em']) +
        '<div style="min-width: 0"><div' + flStyle(['font-size: 1.7em', 'font-style: italic', 'line-height: 1.15', 'text-transform: uppercase']) + '><strong>' +
          escapeHtml(ctx.logo) + '</strong></div>' +
          (ctx.tagline ? '<div' + flStyle(['font-size: 0.95em', 'font-style: italic', 'line-height: 1.3']) + '>' + escapeHtml(ctx.tagline) + '</div>' : '') +
        '</div></div>' +
      flPicture(FORUM_ASSETS + 'skyline-' + options.theme + '.jpg', ['flex: 0 1 34em', 'min-width: 0', 'height: 5em', 'overflow: hidden'],
        ['width: 100%', 'max-width: 100%', 'height: 5em', 'object-fit: cover', 'object-position: right center']) +
    '</div>' +
    '<div' + flStyle(['display: flex', 'flex-wrap: wrap', 'align-items: center', 'margin-bottom: 0.2em', 'padding: 0 0.5em', 'background: ' + t.tab,
      'box-shadow: inset 0 1px 0 ' + blend(t.tab, t.headerText, 0.14) + ', inset 0 -1px 0 ' + blend(t.tab, t.headerText, 0.2)]) + '>' +
      '<div>' + NAV_TABS.map(function (label, i) { return tab(label, i === 0); }).join(' ') + '</div>' +
      '<div' + flStyle(['margin-left: auto', 'display: flex', 'align-items: center', 'padding: 0.25em 0.4em', 'color: ' + t.headerText]) + '>' +
        '<div style="margin-right: 1.1em">' + flIcon('envelope', 1.3, '0') + badge(ctx.badges.inbox) + '</div>' +
        '<div style="margin-right: 1.1em">' + flIcon('bell', 1.3, '0') + badge(ctx.badges.alerts) + '</div>' +
        flAvatar(snapshot.perspective, options.avatars, 1.8, '0 0.5em 0 0') +
        '<div style="font-size: 0.85em">' + escapeHtml(userName(snapshot.perspective)) + '</div>' +
      '</div></div>';
}

// options: { theme, avatars, bbToHtml, pageButtons }
export function fictionLiveHtml(snapshot, options) {
  options = options || {};
  options = { theme: THEMES[options.theme] ? options.theme : DEFAULT_THEME, avatars: avatarStyle(options.avatars),
    bbToHtml: options.bbToHtml, pageButtons: !!options.pageButtons };
  var t = THEMES[options.theme];
  var ctx = forumContext(snapshot);
  var out = [];

  out.push('<div' + flStyle(['margin: 1em 0', 'padding: 0 0 0.6em', 'background: ' + t.page, 'color: ' + t.text, 'font-family: ' + FL_FONT,
    'font-size: 0.8em', 'line-height: 1.5', 'border: 1px solid ' + t.border, 'border-radius: 4px', 'overflow: hidden']) + '>');
  out.push(flHeader(snapshot, t, options, ctx));
  (snapshot.threads || []).forEach(function (thread, i) {
    out.push(thread.isPrivate ? flConversation(thread, snapshot, t, options, ctx) : flThread(thread, snapshot, t, options, i, ctx));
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
