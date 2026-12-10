// Tests for the framework-free output formats. Run with: node --test tests/node
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { bbcodeToHtml, quoteAuthor } from '../../app/utils/bbcode.js';
import {
  forumBBCode, ao3Html, workSkinCss, xfPreviewCss, threadLayout, pageList, numToWord, THEMES, avatarUrl,
  pmParticipants, pmHeadline, classicPageList, glyphs, avatarIndex,
  EDITOR_COLORS, EDITOR_FONTS, AO3_PALETTE, ao3ColorClass, ao3FontClass, parseColor,
  ao3ImageUrl, ao3AvatarClass, customAvatarUrl, fictionLiveHtml,
  FORUM_ASSETS, bbImageCount, memberStats, threadStats, compactCount, parseReactions, postReactions, headerBadges
} from '../../app/utils/forum-format.js';

var bagrat = { id: '1', name: 'Bagrat', tags: [{ id: '1', name: 'Veteran Member' }, { id: '18', name: 'Moderator' }] };
var tin = { id: '2', name: 'Tin_Mother', tags: [] };

function snapshot(replyCount, extra) {
  var replies = [];
  for (var i = 0; i < replyCount; i++) {
    replies.push({ user: i % 2 ? bagrat : tin, date: 'Jan 2, 2011', content: 'Reply ' + (i + 1) });
  }
  return Object.assign({
    title: 'Test',
    forumName: 'Parahumans Online',
    postsPerPage: 10,
    perspective: tin,
    threads: [{
      name: 'Endbringer Thread',
      location: 'Places ► America ► Brockton Bay',
      startPage: 1,
      endPage: 1,
      op: { user: bagrat, date: 'Jan 1, 2011', content: 'First post\n\n[b]bold[/b]' },
      replies: replies
    }]
  }, extra || {});
}

// --- BBCode parser --------------------------------------------------------

test('basic inline tags', function () {
  assert.equal(bbcodeToHtml('[b]a[/b] [i]b[/i] [u]c[/u] [s]d[/s]', 'xf'),
    '<strong>a</strong> <em>b</em> <u>c</u> <s>d</s>');
});

test('escapes HTML and keeps unknown tags literal', function () {
  assert.equal(bbcodeToHtml('<script>[foo]x[/foo]', 'xf'), '&lt;script&gt;[foo]x[/foo]');
});

test('unclosed and stray tags stay literal', function () {
  assert.equal(bbcodeToHtml('[b]open', 'xf'), '[b]open');
  assert.equal(bbcodeToHtml('close[/b]', 'xf'), 'close[/b]');
});

test('newlines become <br /> and blocks eat the adjacent newline', function () {
  assert.equal(bbcodeToHtml('a\nb', 'xf'), 'a<br />b');
  assert.equal(bbcodeToHtml('a\n[quote]q[/quote]\nb', 'xf'),
    'a<blockquote class="bb-quote"><div class="bb-quote-body">q</div></blockquote>b');
});

test('quote author parsing', function () {
  assert.equal(quoteAuthor('"Bagrat, post: 123, member: 4"'), 'Bagrat');
  assert.equal(quoteAuthor('Bagrat'), 'Bagrat');
  assert.match(bbcodeToHtml('[quote="Bagrat, post: 1"]hi[/quote]', 'xf'), /Bagrat said:/);
});

test('color and font: inline style in xf, a skin class in ao3', function () {
  assert.equal(bbcodeToHtml('[color=red]x[/color]', 'xf'), '<span style="color: red">x</span>');
  assert.equal(bbcodeToHtml('[color=red]x[/color]', 'ao3'), '<p>x</p>', 'dropped without a colorClass');
  assert.equal(bbcodeToHtml('[color=red]x[/color]', 'ao3', { colorClass: ao3ColorClass }), '<p><span class="fm-c-ff0000">x</span></p>');
  assert.equal(bbcodeToHtml('[color=red;background:url(x)]x[/color]', 'xf'), 'x');
});

test('ao3 mode never emits style attributes', function () {
  var html = bbcodeToHtml('[color=#f00][font=Arial][size=5]x[/size][/font][/color] [center]c[/center]', 'ao3');
  assert.doesNotMatch(html, /style=/);
  assert.match(html, /fm-size-5/);
  assert.match(html, /fm-align-center/);
});

test('urls are validated', function () {
  assert.equal(bbcodeToHtml('[url=https://a.b/c]x[/url]', 'xf'), '<a href="https://a.b/c">x</a>');
  // Not a web address: a fake link, with no href to follow.
  assert.equal(bbcodeToHtml('[url=javascript:alert(1)]x[/url]', 'xf'), '<a class="bb-fakelink">x</a>');
  assert.equal(bbcodeToHtml('[img]javascript:x[/img]', 'xf'), 'javascript:x');
});

test('code and plain keep their contents raw', function () {
  assert.match(bbcodeToHtml('[code][b]x[/b][/code]', 'xf'), /<pre>\[b\]x\[\/b\]<\/pre>/);
  assert.equal(bbcodeToHtml('[plain][b]x[/b][/plain]', 'xf'), '[b]x[/b]');
});

test('lists', function () {
  assert.equal(bbcodeToHtml('[list]\n[*]a\n[*]b\n[/list]', 'xf'), '<ul class="bb-list"><li>a</li><li>b</li></ul>');
  assert.match(bbcodeToHtml('[list=1][*]a[/list]', 'xf'), /^<ol/);
});

test('tables ignore whitespace between rows and cells', function () {
  assert.equal(bbcodeToHtml('[TABLE]\n[TR]\n[TD]a\nb[/TD]\n[TH]c[/TH]\n[/TR]\n[/TABLE]', 'xf'),
    '<table class="bb-table"><tbody><tr><td>a<br />b</td><th>c</th></tr></tbody></table>');
});

test('ao3 mode splits paragraphs', function () {
  assert.equal(bbcodeToHtml('one\ntwo\n\nthree', 'ao3'), '<p>one<br />two</p>\n<p>three</p>');
});

test('spoilers', function () {
  assert.match(bbcodeToHtml('[spoiler=Big reveal]x[/spoiler]', 'xf'), /<details class="bb-spoiler"><summary class="bb-spoiler-head">Spoiler: Big reveal/);
  assert.match(bbcodeToHtml('[spoiler]x[/spoiler]', 'ao3'), /fm-spoiler-head">Spoiler</);
});

// --- Paging ---------------------------------------------------------------

test('page numbering matches the classic components', function () {
  // startPage 1: OP is post #1, so page 1 holds 9 replies.
  var layout = threadLayout(snapshot(12).threads[0], 10);
  assert.deepEqual(layout.pages.map(function (p) { return p.page; }), [1, 2]);
  assert.equal(layout.pages[0].posts.length, 9);
  assert.equal(layout.pages[0].posts[0].number, 2);
  assert.equal(layout.pages[1].posts[0].number, 11);
  assert.equal(layout.endPage, 2);

  // startPage 5: replies start at the top of page 5, numbered from #41.
  var thread = Object.assign({}, snapshot(3).threads[0], { startPage: 5, endPage: 9 });
  var later = threadLayout(thread, 10);
  assert.equal(later.pages[0].page, 5);
  assert.equal(later.pages[0].posts[0].number, 41);
  assert.equal(later.endPage, 9);
  assert.equal(later.opOnFirstPage, false);
});

test('page list collapses long ranges', function () {
  assert.deepEqual(pageList(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageList(10, 20), [1, '…', 8, 9, 10, 11, 12, '…', 20]);
  assert.deepEqual(pageList(1, 20), [1, 2, 3, '…', 20]);
});

test('numToWord', function () {
  assert.equal(numToWord(10), 'Ten');
  assert.equal(numToWord('25'), 'Twenty-five');
});

// --- Forum BBCode -----------------------------------------------------------

test('forum BBCode: balanced tags and expected pieces', function () {
  var out = forumBBCode(snapshot(12));
  ['TABLE', 'TR', 'TD', 'TH', 'SIZE', 'COLOR', 'B', 'CENTER', 'RIGHT', 'SPOILER', 'ICODE', 'FLEFT', 'FRIGHT', 'INDENT', 'FONT', 'FAS'].forEach(function (tag) {
    var opens = (out.match(new RegExp('\\[' + tag + '(=[^\\]]*)?\\]', 'g')) || []).length;
    var closes = (out.match(new RegExp('\\[\\/' + tag + '\\]', 'g')) || []).length;
    assert.equal(opens, closes, tag + ' balanced');
  });
  assert.doesNotMatch(out, /Welcome to/);
  assert.match(out, /\[FLEFT\]\[IMG width="48px"\]https:\/\/manomarsqq\.github\.io\/Tinmother\/forum\/v1\/emblem\.png\[\/IMG\]\[\/FLEFT\]\[SIZE=6\]\[B\]Parahumans Online \(PHO\)\[\/B\]/);
  assert.match(out, /\[SIZE=2\]\[COLOR=#8c8c8c\]Forums › Boards › Places › America › Brockton Bay\[\/COLOR\]\[\/SIZE\]\n\[HEADING=2\]Endbringer Thread\[\/HEADING\]/);
  assert.match(out, /\[FAS=user\]\[\/FAS\] Bagrat .*\[FAS=clock\]\[\/FAS\] Jan 1, 2011/);
  assert.match(out, /Page 2 of 2/);
  assert.match(out, /#13\[/); // 12 replies + OP
  assert.match(out, /\[B\]\[COLOR=#3a8fd6\]Original Poster\[\/COLOR\]\[\/B\]/);
  assert.match(out, /\[COLOR=#d64545\]Moderator\[\/COLOR\]/);
});

test('forum BBCode renders through our own parser into tables', function () {
  var html = bbcodeToHtml(forumBBCode(snapshot(3)), 'xf');
  // The header, then a table of one cell for each post.
  assert.equal((html.match(/<table/g) || []).length, 1 + 4);
  assert.equal((html.match(/<tr>/g) || []).length, 2 + 4);
  assert.equal((html.match(/<div class="bb-fleft">/g) || []).length, 1 + 4);
  assert.equal((html.match(/class="bb-indent bb-indent-5"/g) || []).length, 4);
  assert.match(html, /<i class="bb-fa fa fa-reply" aria-hidden="true"><\/i>/);
  assert.doesNotMatch(html, /\[\/?(TABLE|TR|TD|TH|FLEFT|FRIGHT|INDENT|FAS)[\]=]/);
});

test('forum BBCode: one table per post, OP pinned before later pages', function () {
  var out = forumBBCode(snapshot(12));
  // header + 13 posts
  assert.equal((out.match(/\[TABLE\]/g) || []).length, 14);

  var later = snapshot(3);
  later.threads[0].startPage = 4;
  later.threads[0].endPage = 6;
  var laterOut = forumBBCode(later);
  // header + pinned OP + 3 posts of page 4
  assert.equal((laterOut.match(/\[TABLE\]/g) || []).length, 5);
  assert.match(laterOut, /#31\[/);
  assert.ok(laterOut.indexOf('#1[') < laterOut.indexOf('Page 4 of 6'));
});

test('forum BBCode stacked layout', function () {
  var out = forumBBCode(snapshot(2), { layout: 'stacked' });
  assert.match(out, /\[TH\]\[LEFT\]\[FRIGHT\]\[SIZE=2\]\[COLOR=#8c8c8c\]#1\[\/COLOR\]\[\/SIZE\]\[\/FRIGHT\]\[IMG width="40px"\]https:\/\/api\.dicebear\.com/);
  var letters = forumBBCode(snapshot(2), { layout: 'stacked', avatars: 'letter' });
  assert.match(letters, /\[\/FRIGHT\]\[B\]\[COLOR=#[0-9a-f]{6}\]B\[\/COLOR\]\[\/B\] \[B\]/);
  assert.equal(bbImageCount(letters), 1); // the emblem
});

// --- AO3 ------------------------------------------------------------------

test('AO3 html: no style attributes, no forbidden tags, balanced divs', function () {
  var html = ao3Html(snapshot(12, { threads: [Object.assign(snapshot(12).threads[0], {
    op: { user: bagrat, date: 'Jan 1, 2011', content: '[color=red]red[/color] [quote=Tin]q[/quote] <b>raw</b>' }
  })] }), { bbToHtml: bbcodeToHtml });
  assert.doesNotMatch(html, /style=/);
  assert.doesNotMatch(html, /<(script|style|details|summary|iframe)/);
  assert.equal((html.match(/<div/g) || []).length, (html.match(/<\/div>/g) || []).length);
  assert.match(html, /&lt;b&gt;raw&lt;\/b&gt;/);
  assert.ok(html.includes('<span class="fm-num"><span class="fm-g-1"></span><span class="fm-g-3"></span></span>'));
  assert.ok(html.includes('fm-bn-mod"><span class="fm-x">(</span>Moderator<span class="fm-x">)</span>'));
  assert.ok(html.includes('fm-bn-op"><span class="fm-x">(</span>Original Poster<span class="fm-x">)</span>'));
});

test('Classic page list, with the last page included', function () {
  assert.deepEqual(classicPageList(1, 2), [1, 2]);
  assert.deepEqual(classicPageList(2, 2), [1, 2]);
  assert.deepEqual(classicPageList(10, 20), [1, 2, 3, '...', 8, 9, 10, 11, 12, '...', 18, 19, 20]);
  assert.deepEqual(classicPageList(3, 4), [1, 2, 3, 4]);
});

test('glyphs spell text with empty spans the work skin fills in', function () {
  assert.equal(glyphs('Ab 1'), '<span class="fm-g-ua"></span><span class="fm-g-b"></span><span class="fm-g-sp"></span><span class="fm-g-1"></span>');
  assert.equal(glyphs('é’'), '<span class="fm-g-xe9"></span><span class="fm-g-x2019"></span>');
  assert.equal(glyphs('漢'), '');
  var css = workSkinCss('midnight');
  ['fm-g-ua', 'fm-g-b', 'fm-g-sp', 'fm-g-1', 'fm-g-ap', 'fm-g-qm', 'fm-g-xe9', 'fm-g-x2019', 'fm-g-x5c'].forEach(function (cls) {
    assert.ok(css.includes('.' + cls + ':before { content: "'), cls);
  });
});

test('every glyph has a class of its own', function () {
  // "S" and "_" once shared fm-g-us, so every "S" showed as "_".
  var seen = {};
  (workSkinCss('midnight').match(/\.fm-g-\w+(?=:before)/g) || []).forEach(function (cls) {
    assert.ok(!seen[cls], cls + ' is defined twice');
    seen[cls] = true;
  });
  assert.notEqual(glyphs('S'), glyphs('_'));
});

test('AO3 html never puts a newline between inline elements', function () {
  var html = ao3Html(snapshot(3), { bbToHtml: bbcodeToHtml });
  html.split('\n').forEach(function (line) {
    assert.match(line, /^<\/?(div|p|ul|h3|blockquote|table|dl|dd)\b/, 'line starts with a block tag: ' + line);
  });
});

test('work skin CSS uses only AO3-friendly constructs', function () {
  Object.keys(THEMES).forEach(function (name) {
    var css = workSkinCss(name);
    assert.doesNotMatch(css, /@media|@import|var\(|position: fixed|!important/);
    assert.match(css, /\.fm-post \{/);
    // AO3 only keeps `content` when it's a single quoted string.
    (css.match(/(?<![-\w])content:[^;]*;/g) || []).forEach(function (decl) {
      assert.match(decl, /^content: "[^"]*";$/, decl);
    });
    assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
  });
});

test('work skin survives css_parser, which AO3 uses to read it', function () {
  Object.keys(THEMES).forEach(function (name) {
    var css = workSkinCss(name);
    // css_parser splits a rule's body on ";" and treats a piece with a "(" but
    // no ")" after it as an unfinished url(...), so the declaration vanishes
    // and AO3 says "There don't seem to be any rules for ...".
    (css.match(/\{[^}]*\}/g) || []).forEach(function (body) {
      body.slice(1, -1).split(';').forEach(function (decl) {
        var open = decl.indexOf('(');
        assert.ok(open === -1 || decl.indexOf(')', open) !== -1, name + ': unmatched "(" in: ' + decl.trim());
      });
    });
    assert.ok(css.includes('.fm-g-lp:before { content: "\\28"; }'));
    assert.ok(css.includes('.fm-g-rp:before { content: "\\29"; }'));
    assert.ok(css.includes('.fm-g-am:before { content: "\\26"; }'));
    // Nothing AO3 might HTML-escape, inside or outside a string.
    assert.doesNotMatch(css.replace(/ > /g, ' '), /[&<>']/);
  });
});

// --- Forum BBCode polish (from a real XenForo test post) -------------------

test('sidebar posts: member floated left at a fixed width, date and number over the post', function () {
  var out = forumBBCode(snapshot(1));
  // Narrow enough to leave room for the post on a phone.
  assert.match(out, /\[TD\]\[FLEFT\]\[CENTER\]\[IMG width="48px"\]https:\/\/api\.dicebear\.com\/9\.x\/initials\/png\?seed=Bagrat/);
  // A see-through line of underscores holds the column at one width; no picture.
  assert.match(out, /\[FONT=Courier New\]\[SIZE=1\]\[COLOR=transparent\]_{16}\[\/COLOR\]\[\/SIZE\]\[\/FONT\]\[\/CENTER\]\[\/FLEFT\]/);
  assert.doesNotMatch(out, /spacer\.png/);
  // INDENT stops at 5 levels (100px) on the forum: the column plus its margin.
  assert.match(out, /\[\/FLEFT\]\[INDENT=5\]\[FRIGHT\]\[SIZE=2\]\[COLOR=#8c8c8c\]#2\[\/COLOR\]\[\/SIZE\]\[\/FRIGHT\]\[SIZE=2\]\[COLOR=#8c8c8c\]Jan 2, 2011\[\/COLOR\]\[\/SIZE\]\n\nReply 1\n\n/);
  assert.doesNotMatch(out, /\[INDENT=([6-9]|\d\d)\]/);
  // Stats are icons, not "Joined:" and friends, which were too wide.
  assert.match(out, /\[COLOR=#8c8c8c\]\[FAS=calendar\]\[\/FAS\]\[\/COLOR\] \w{3} \d+, \d{4}\n\[COLOR=#8c8c8c\]\[FAS=comment\]\[\/FAS\]\[\/COLOR\] [\d,]+\n\[COLOR=#8c8c8c\]\[FAS=thumbs-up\]\[\/FAS\]\[\/COLOR\] \[COLOR=#4caf50\]\+[\d,]+\[\/COLOR\]/);
  assert.doesNotMatch(out, /Joined:|Reputation:/);
  assert.match(out, /\[FAS=reply\]\[\/FAS\] Reply .*\[FAS=quote-left\]\[\/FAS\] Quote .*\[FAS=flag\]\[\/FAS\] Report/);
});

test('forum BBCode: no more than 10 pictures in a post', function () {
  var few = forumBBCode(snapshot(3));
  assert.equal(bbImageCount(few), 1 + 1 + 4); // emblem, reader's avatar, 4 posts
  [9, 30].forEach(function (n) {
    var out = forumBBCode(snapshot(n));
    assert.ok(bbImageCount(out) <= 10, n + ' replies: ' + bbImageCount(out));
    assert.match(out, /emblem\.png/); // the emblem stays while it can
    assert.match(out, /\[SIZE=7\]\[COLOR=#[0-9a-f]{6}\]\[B\]B\[\/B\]\[\/COLOR\]\[\/SIZE\]/); // letter avatars
  });
  // With 9 posts the avatars still fit once the reader's own goes.
  assert.equal(bbImageCount(forumBBCode(snapshot(7))), 1 + 1 + 8);
  var nine = forumBBCode(snapshot(8));
  assert.equal(bbImageCount(nine), 1 + 9);
  assert.doesNotMatch(nine, /\[IMG width="20px"\]/);
  // Pictures in the posts themselves are never touched.
  var snap = snapshot(0);
  snap.threads[0].op.content = new Array(12).join('[IMG]https://example.com/a.png[/IMG]');
  var heavy = forumBBCode(snap);
  assert.equal(bbImageCount(heavy), 11);
  assert.doesNotMatch(heavy, /emblem\.png/);
});

test('forum BBCode: gaps survive the forum squashing spaces, and nothing splits on a phone', function () {
  var out = forumBBCode(snapshot(12));
  // A reaction stays with its count: word joiners round the space.
  assert.match(out, /\[SIZE=2\]👍\u2060 \u2060\d+\[\/SIZE\]/);
  // Page buttons have no spaces of their own to break at.
  assert.match(out, /\[ICODE\]‹\u2060 \u2060Prev\[\/ICODE\] \[ICODE\]1\[\/ICODE\] \[B\]\[COLOR=#3a8fd6\]2\[\/COLOR\]\[\/B\]/);
  assert.doesNotMatch(out, / {2}|\u00a0{2}/);
  assert.match(out, /\[B\]\[COLOR=#3a8fd6\]Forums\[\/COLOR\]\[\/B\] \[COLOR=transparent\]_+\[\/COLOR\] Media/);
  // Every icon is closed, or XenForo draws it twice.
  assert.equal((out.match(/\[FAS=[\w-]+\]/g) || []).length, (out.match(/\[FAS=[\w-]+\]\[\/FAS\]/g) || []).length);
});

test('forum BBCode: typed @mentions are broken up, fake mention links are not', function () {
  var snap = snapshot(0);
  snap.threads[0].op.content = '@Tin_Mother hi (@Bagrat) [URL=#]@Lung[/URL] [ICODE]@code[/ICODE] mail@example.com';
  var out = forumBBCode(snap);
  assert.ok(out.includes('@\u2060Tin_Mother hi (@\u2060Bagrat) [URL=#]@Lung[/URL] [ICODE]@code[/ICODE] mail@example.com'));
});

test('names: plain for members, red for staff, struck grey for banned', function () {
  var banned = { id: '9', name: 'Troll', tags: [{ id: '17', name: 'Banned' }] };
  var snap = snapshot(1);
  snap.threads[0].replies[0].user = banned;
  var out = forumBBCode(snap);
  assert.match(out, /\[B\]\[COLOR=#d64545\]Bagrat\[\/COLOR\]\[\/B\]/); // Bagrat has a Moderator tag
  assert.match(out, /\[B\]\[COLOR=#8a8a8a\]\[S\]Troll\[\/S\]\[\/COLOR\]\[\/B\]/);
  assert.match(out, /\[COLOR=#8c8c8c\]Veteran Member\[\/COLOR\]/);
});

test('thread titles use HEADING and threads are split with HR', function () {
  var snap = snapshot(1);
  snap.threads.push(Object.assign({}, snap.threads[0], { name: 'Second thread' }));
  var out = forumBBCode(snap);
  assert.match(out, /\[HEADING=2\]Endbringer Thread\[\/HEADING\]/);
  assert.equal((out.match(/\[HR\]\[\/HR\]/g) || []).length, 1);
});

test('avatar URLs are stable, encoded, and use the palette for initials', function () {
  assert.equal(avatarUrl('Bagrat', 'initials'), avatarUrl('Bagrat', 'initials'));
  assert.match(avatarUrl('A B&C', 'thumbs'), /seed=A%20B%26C/);
  assert.match(avatarUrl('Bagrat', 'initials'), /backgroundColor=[0-9a-f]{6}&?/);
  assert.equal(avatarUrl('Bagrat', 'letter'), null);
  assert.match(avatarUrl('Bagrat', 'nonsense'), /\/initials\//);
});

test('parser: IMG width attribute and [HR][/HR]', function () {
  assert.equal(bbcodeToHtml('[IMG width="64px"]https://a.b/c.png[/IMG]', 'xf'),
    '<img class="bb-img" src="https://a.b/c.png" alt="" style="width: 64px" />');
  assert.doesNotMatch(bbcodeToHtml('[IMG width="64px"]https://a.b/c.png[/IMG]', 'ao3'), /style=/);
  assert.equal(bbcodeToHtml('a[HR][/HR]b', 'xf'), 'a<hr class="bb-hr" />b');
});

test('AO3: every avatar style is a CSS letter, so nothing shows when the skin is hidden', function () {
  ['thumbs', 'identicon', 'initials', 'letter'].forEach(function (style) {
    var html = ao3Html(snapshot(1), { avatars: style });
    assert.doesNotMatch(html, /<img|dicebear/);
    assert.ok(html.includes('<span class="fm-avatar fm-av' + avatarIndex('Bagrat') + '"><span class="fm-g-ub"></span></span>'));
  });
});

test('every theme has every colour, and the preview CSS uses it', function () {
  var keys = Object.keys(THEMES.midnight);
  assert.ok(Object.keys(THEMES).length >= 8);
  assert.ok(THEMES.blackgreen, 'blackened green theme exists');
  Object.keys(THEMES).forEach(function (name) {
    assert.deepEqual(Object.keys(THEMES[name]).sort(), keys.slice().sort(), name);
    assert.match(xfPreviewCss(name), new RegExp('background: ' + THEMES[name].page));
  });
});

// --- Private messages ------------------------------------------------------

var weld = { id: '3', name: 'Weld', tags: [] };

function conversation(op, replies) {
  return {
    name: 'About last night',
    isPrivate: true,
    location: 'ignored ► here',
    startPage: 4,
    endPage: 9,
    op: { user: op, date: 'Feb 1, 2011', content: 'Hey.' },
    replies: (replies || []).map(function (user, i) {
      return { user: user, date: 'Feb 1, 2011', content: 'Message ' + (i + 2) };
    })
  };
}

test('PM participants: order of first message, then the inbox owner', function () {
  var pm = conversation(bagrat, [weld, bagrat, weld]);
  assert.deepEqual(pmParticipants(pm, tin).map(function (u) { return u.name; }), ['Bagrat', 'Weld', 'Tin_Mother']);
  assert.deepEqual(pmParticipants(conversation(tin, [bagrat]), tin).map(function (u) { return u.name; }), ['Tin_Mother', 'Bagrat']);
});

test('PM headline: from the sender, or to everyone else when the inbox owner wrote first', function () {
  assert.equal(pmHeadline(conversation(bagrat, [tin]), tin), 'from Bagrat');
  assert.equal(pmHeadline(conversation(tin, [bagrat, weld]), tin), 'to Bagrat, Weld');
  assert.equal(pmHeadline(conversation(tin, []), tin), 'from Tin_Mother');
  assert.equal(pmHeadline(conversation(null, []), tin), 'from Placeholder_User');
});

test('forum BBCode: a conversation is numbered posts with no pages and no OP tag', function () {
  var snap = snapshot(2);
  snap.threads.push(conversation(bagrat, [tin, bagrat]));
  var out = forumBBCode(snap);
  var pmPart = out.substring(out.indexOf('Inbox'));
  assert.ok(pmPart.includes('[HEADING=2][FAS=envelope][/FAS] About last night[/HEADING]'));
  assert.match(pmPart, /Private conversation started by Bagrat, Feb 1, 2011 \[COLOR=transparent\]_+\[\/COLOR\] Participants: Bagrat, Tin_Mother/);
  assert.equal(pmPart.split('[TABLE]').length - 1, 3);
  assert.ok(pmPart.includes('#3['));
  assert.doesNotMatch(pmPart, /Original Poster|Page \d+ of|ignored|Joined:|👍/);
  // The thread before it still has its OP tag, and threads are split by HR.
  assert.match(out.substring(0, out.indexOf('Inbox')), /Original Poster/);
  assert.ok(out.includes('[HR][/HR]\n\n[SIZE=2][COLOR=#8c8c8c]Inbox'));
});

test('forum BBCode conversation stays balanced and renders', function () {
  var snap = snapshot(0);
  snap.threads = [conversation(tin, [bagrat])];
  ['sidebar', 'stacked'].forEach(function (layout) {
    var out = forumBBCode(snap, { layout: layout });
    ['TABLE', 'TR', 'TD', 'TH', 'HEADING'].forEach(function (tag) {
      var open = out.split('[' + tag + ']').length + out.split('[' + tag + '=').length - 2;
      var close = out.split('[/' + tag + ']').length - 1;
      assert.equal(open, close, layout + ' ' + tag);
    });
    assert.match(bbcodeToHtml(out, 'xf'), /<table class="bb-table">/);
  });
});

// --- AO3 without the work skin -------------------------------------------
//
// Classic PHO, transcribed separately from the template in
// app/documents/view/template.hbs (the preview branch), as AO3 can take it:
// align="center" for the centred ■ lines and a <dd> per indented reply,
// since AO3 drops style attributes. Post text is rendered the way a
// forum renders the Classic BBCode.
function classicPageString(index, startPage, endPage, perPage) {
  // thread-page-footer's pageString, in its HTML (preview) form.
  var offset = startPage === 1 ? 1 : 0;
  var current = Math.floor((index + offset) / perPage + startPage);
  var s = '';
  var i;
  if (current - 1 > 5) {
    s += '<u>1</u>, <u>2</u>, <u>3</u> ... <u>' + (current - 2) + '</u>, <u>' + (current - 1) + '</u>, ' + current;
  } else {
    for (i = 1; i < current; i++) { s += '<u>' + i + '</u>, '; }
    s += current;
  }
  if (endPage - current > 5) {
    s += ', <u>' + (current + 1) + '</u>, <u>' + (current + 2) + '</u> ... <u>' + (endPage - 2) + '</u>, <u>' + (endPage - 1) + '</u>, <u>' + endPage + '</u>';
  } else {
    for (i = current + 1; i <= endPage; i++) { s += ', <u>' + i + '</u>'; }
  }
  return s;
}

function classicReference(snap) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var name = function (u) { return u ? u.name : 'Placeholder_User'; };
  var words = { 10: 'Ten', 15: 'Fifteen', 20: 'Twenty', 25: 'Twenty-five', 2: 'Two' };
  // The first paragraph of the post runs on in the same paragraph.
  var post = function (lead, content) {
    var body = bbcodeToHtml(content || '', 'ao3', { lineBreaks: true });
    var m = /^<p>([\s\S]*?)<\/p>\n?/.exec(body);
    return m ? '<p>' + lead + m[1] + '</p>\n' + body.slice(m[0].length) : '<p>' + lead.replace(/<br \/>$|\s$/, '') + '</p>\n' + body;
  };
  var tags = function (u, isOp) {
    return (isOp ? ' (Original Poster)' : '') + ((u && u.tags) || []).map(function (t) { return ' (' + esc(t.name) + ')'; }).join('');
  };
  var out = ['<p align="center">■</p>',
    '<p><strong>Welcome to the Parahumans Online message boards.</strong><br />' +
    'You are currently logged in, <u>' + esc(name(snap.perspective)) + '</u><br />You are viewing:<br />' +
    ['Threads you have replied to', 'AND Threads that have new replies', 'OR private message conversations with new replies',
      'Thread OP is displayed.', words[snap.postsPerPage] + ' posts per page', 'Last ten messages in private message history.',
      'Threads and private messages are ordered chronologically.'].map(function (l) { return '• ' + l; }).join('<br />') + '</p>',
    '<p align="center">■</p>'];
  snap.threads.forEach(function (thread) {
    var op = thread.op;
    if (thread.isPrivate) {
      out.push('<p><strong>♦ Private Message ' + esc(pmHeadline(thread, snap.perspective)) + '</strong><br /><strong>Subject:</strong> ' + esc(thread.name) + '</p>');
      [op].concat(thread.replies).forEach(function (p) {
        out.push(post('<strong>' + esc(name(p.user)) + ':</strong> ', p.content));
      });
    } else {
      out.push(post('<strong>♦ Topic: ' + esc(thread.name) + '</strong><br /><strong>In: ' +
        ['Boards'].concat(thread.location.split('►').map(function (s) { return s.trim(); })).map(esc).join(' ► ') + '</strong><br />' +
        '<strong>' + esc(name(op.user)) + ' </strong>' + tags(op.user, true) + '<br />Posted On ' + op.classicDate + ':<br />', op.content));
      var sp = thread.startPage, pp = snap.postsPerPage, n = thread.replies.length;
      thread.replies.forEach(function (p, i) {
        var offset = sp === 1 ? 1 : 0;
        if (i === 0 || (sp === 1 ? (i + 1) % pp === 0 : i % pp === 0)) {
          out.push('<p><strong>(Showing page ' + Math.floor((i + offset) / pp + sp) + ' of ' + thread.endPage + ')</strong></p>');
          out.push('<dl>');
        }
        out.push('<dd>');
        out.push(post('<strong>►' + esc(name(p.user)) + ' </strong>' + tags(p.user, p.user && op.user && p.user.id === op.user.id) +
          '<br />Replied On ' + p.classicDate + ':<br />', p.content));
        out.push('</dd>');
        if (i === n - 1 || (sp === 1 ? (i + 2) % pp === 0 : (i + 1) % pp === 0)) {
          out.push('</dl>');
          out.push('<p><strong>End of Page.&nbsp;&nbsp;&nbsp;' + classicPageString(i, sp, thread.endPage, pp) + '</strong></p>');
        }
      });
    }
    out.push('<p align="center">■</p>');
  });
  // Classes and wrapper divs don't show without the skin either.
  return hiddenView(out.join('\n'));
}

// What AO3 renders once the work skin is gone: text the skin hides is back,
// and spans, classes and wrapper divs make no difference.
function hiddenView(html) {
  var prev;
  do { prev = html; html = html.replace(/<span[^>]*><\/span>/g, ''); } while (html !== prev);
  // A paragraph with nothing in it but empty spans takes up no room.
  html = html.replace(/<p class="fm-footp"><\/p>/g, '');
  html = html.replace(/<\/?span[^>]*>/g, '').replace(/ class="[^"]*"/g, '').replace(/<\/?div>/g, '');
  return normalizeHtml(html);
}

// Whitespace the browser collapses, and one block per line.
function normalizeHtml(html) {
  return html.replace(/[ \t]+/g, ' ')
    .replace(/\s*(<br \/>)\s*/g, '$1')
    .replace(/\s*(<\/?(?:p|blockquote|ul|ol|li|dl|dd|div|table|tr|td|th|pre|h\d)\b[^>]*>)\s*/g, '\n$1\n')
    .split('\n').map(function (l) { return l.trim(); }).filter(Boolean).join('\n');
}

function classicSnapshot() {
  var snap = snapshot(13, { postsPerPage: 10 });
  var t = snap.threads[0];
  t.endPage = 2;
  t.op.classicDate = 'Jan 1st 2011';
  t.op.content = 'First post\nsecond line\n\n[b]bold[/b] & <things>\n[quote="Tin"]Quoted[/quote]\nAfter the quote';
  t.replies.forEach(function (p) { p.classicDate = 'Jan 2nd 2011'; });
  t.replies[2].content = '[quote]Starts with a quote[/quote]\nThen text';
  t.replies[4].content = '';
  t.replies[5].content = 'A list:\n[list][*]one[*]two[/list]';
  snap.threads.push(conversation(bagrat, [tin]));
  snap.threads[1].replies[0].content = 'Two\n\nparagraphs';
  return snap;
}

test('AO3 with the creator\'s style hidden is exactly Classic PHO', function () {
  var snap = classicSnapshot();
  var got = hiddenView(ao3Html(snap, { bbToHtml: bbcodeToHtml })).split('\n');
  var want = classicReference(snap).split('\n');
  want.forEach(function (line, i) { assert.equal(got[i], line, 'line ' + (i + 1)); });
  assert.equal(got.length, want.length);
});

test('AO3 hidden view: a long thread starting past page 1, and another forum name', function () {
  var snap = snapshot(25, { postsPerPage: 10, forumName: 'Spacebattles' });
  var t = snap.threads[0];
  t.startPage = 7; t.endPage = 20;
  t.op.classicDate = 'Jan 1st 2011';
  t.replies.forEach(function (p) { p.classicDate = 'Jan 2nd 2011'; });
  var got = hiddenView(ao3Html(snap, { bbToHtml: bbcodeToHtml }));
  assert.equal(got, classicReference(snap));
  assert.ok(got.includes('End of Page.&nbsp;&nbsp;&nbsp;<u>1</u>, <u>2</u>, <u>3</u> ... <u>5</u>, <u>6</u>, 7, <u>8</u>, <u>9</u> ... <u>18</u>, <u>19</u>, <u>20</u>'));
  // The other forum name only shows with the skin.
  assert.ok(ao3Html(snap).includes('<span class="fm-logo">' + glyphs('Spacebattles') + '</span>'));
});

// AO3 rewrites chapter HTML on save (lib/paragraph_maker.rb in otwarchive):
// text or inline tags directly inside a div or blockquote get a new <p>, and
// block tags inside a <p> split it. Either would change the hidden view, so
// the output must give it nothing to do.
var AO3_BLOCKS = /^(p|div|blockquote|ul|ol|li|table|thead|tbody|tr|td|th|pre|h[1-6]|hr|dl|dt|dd|details|summary|center)$/;
var AO3_CONTAINERS = /^(div|blockquote|ul|ol|table|thead|tbody|tr|dl|dd|details)$/;

function ao3Rewrites(html) {
  var stack = ['#root'];
  var problems = [];
  var re = /<(\/?)([a-z0-9]+)\b[^>]*?(\/?)>|([^<]+)/gi;
  var m;
  while ((m = re.exec(html))) {
    var parent = stack[stack.length - 1];
    if (m[4] !== undefined) {
      if (m[4].trim() && (AO3_CONTAINERS.test(parent) || parent === '#root')) { problems.push('text in <' + parent + '>: ' + m[4].trim()); }
      if (/\n/.test(m[4]) && !(AO3_CONTAINERS.test(parent) || parent === '#root' || parent === 'pre')) { problems.push('newline inside <' + parent + '>'); }
      continue;
    }
    var tag = m[2].toLowerCase();
    if (m[1]) { stack.pop(); continue; }
    var block = AO3_BLOCKS.test(tag);
    if (!block && (AO3_CONTAINERS.test(parent) || parent === '#root')) { problems.push('<' + tag + '> directly in <' + parent + '>'); }
    if (block && stack.some(function (t) { return t === 'p' || !AO3_BLOCKS.test(t) && t !== '#root'; })) {
      problems.push('<' + tag + '> inside <' + stack.join('>') + '>');
    }
    if (!m[3] && tag !== 'br' && tag !== 'img' && tag !== 'hr') { stack.push(tag); }
  }
  return problems;
}

test('AO3 has nothing to rewrite in the chapter HTML', function () {
  var snap = classicSnapshot();
  snap.threads[0].replies[6].content = '[spoiler=Wild]Hidden[/spoiler]\n[code]x = 1[/code]\n[table][tr][td]a[/td][/tr][/table]\n[heading=2]Head[/heading]\n[center]mid[/center]\n[indent]in[/indent]\n[hr][/hr]\nend';
  assert.deepEqual(ao3Rewrites(ao3Html(snap, { bbToHtml: bbcodeToHtml })), []);
  assert.deepEqual(ao3Rewrites('<div>loose</div><p><div>x</div></p>'), ['text in <div>: loose', '<div> inside <#root>p>', 'text in <div>: x']);
});

// --- Editor formatting -----------------------------------------------------

test('XenForo palette colours each get their own AO3 class; others snap to the nearest', function () {
  EDITOR_COLORS.forEach(function (rgb) {
    var hex = '#' + rgb.map(function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('');
    assert.equal(ao3ColorClass('rgb(' + rgb.join(', ') + ')'), 'fm-c-' + hex.slice(1));
  });
  assert.equal(ao3ColorClass('#f00'), 'fm-c-ff0000');
  assert.equal(ao3ColorClass('#fe0101'), 'fm-c-ff0000');
  assert.equal(ao3ColorClass('Crimson'), ao3ColorClass('#dc143c'));
  assert.equal(ao3ColorClass('notacolour'), null);
  assert.deepEqual(parseColor('"#ABC"'), [170, 187, 204]);
  assert.equal(AO3_PALETTE.length, new Set(AO3_PALETTE).size);
});

test('fonts: the editor\'s eight map to AO3 classes, anything else is dropped', function () {
  assert.equal(EDITOR_FONTS.length, 8);
  assert.equal(ao3FontClass('Times New Roman'), 'fm-font-times-new-roman');
  assert.equal(ao3FontClass("'Courier New'"), 'fm-font-courier-new');
  assert.equal(ao3FontClass('Comic Sans MS'), null);
});

test('every AO3 colour and font class is in the work skin, and the skin stays under AO3\'s size limit', function () {
  var css = workSkinCss('midnight');
  AO3_PALETTE.forEach(function (hex) { assert.ok(css.includes('.fm-c-' + hex.slice(1) + ' { color: ' + hex + '; }'), hex); });
  EDITOR_FONTS.forEach(function (f) { assert.ok(css.includes(ao3FontClass(f.name) + ' {'), f.name); });
  assert.ok(css.length < 510000);
});

test('AO3 output keeps forum formatting: colour, font, size, fake links, real links', function () {
  var snap = snapshot(1);
  snap.threads[0].op.content = '[COLOR=rgb(226, 80, 65)][B]Red[/B][/COLOR] [FONT=Georgia]serif[/FONT] [SIZE=5]big[/SIZE] ' +
    '[URL=#]fake[/URL] [URL=https://example.com]real[/URL] [S]gone[/S] [SUP]up[/SUP]';
  var html = ao3Html(snap, { bbToHtml: bbcodeToHtml });
  assert.ok(html.includes('<span class="fm-c-e25041"><strong>Red</strong></span>'));
  assert.ok(html.includes('<span class="fm-font-georgia">serif</span>'));
  assert.ok(html.includes('<span class="fm-size-5">big</span>'));
  assert.ok(html.includes('<a class="fm-fakelink">fake</a>'));
  assert.ok(html.includes('<a href="https://example.com">real</a>'));
  assert.ok(html.includes('<s>gone</s> <sup>up</sup>'));
  assert.doesNotMatch(html, /style=/);
});

// --- Profile pictures --------------------------------------------------------

test('AO3 image links: what its work skins accept', function () {
  ['https://i.imgur.com/abc123.png', 'http://example.com/a/b-c_d.jpeg', 'https://cdn.example.co.uk/x.gif'].forEach(function (url) {
    assert.equal(ao3ImageUrl(url), url, url);
  });
  ['https://i.imgur.com/abc123.png?x=1', 'https://example.com/pic.webp', 'https://files.catbox.moe/a.png',
    'https://example.com/a.PNG', 'https://example.com/my pic.png', 'javascript:alert(1)', ''].forEach(function (url) {
    assert.equal(ao3ImageUrl(url), null, url);
  });
  assert.equal(customAvatarUrl({ avatarUrl: ' https://cdn.discordapp.com/a.png?ex=1 ' }), 'https://cdn.discordapp.com/a.png?ex=1');
  assert.equal(customAvatarUrl({ avatarUrl: 'not a link' }), null);
});

function withPicture(snap, url) {
  snap.threads[0].op.user = Object.assign({}, snap.threads[0].op.user, { avatarUrl: url });
  return snap;
}

test('Forum BBCode uses a member\'s own picture as their avatar', function () {
  ['sidebar', 'stacked'].forEach(function (layout) {
    var out = forumBBCode(withPicture(snapshot(0), 'https://i.imgur.com/abc123.png?x=1'), { layout: layout });
    assert.match(out, /\[IMG width="\d+px"\]https:\/\/i\.imgur\.com\/abc123\.png\?x=1\[\/IMG\]/, layout);
  });
});

test('AO3: a profile picture is only in the work skin, so hiding the style removes it', function () {
  var url = 'https://i.imgur.com/abc123.png';
  var plain = snapshot(1);
  var pictured = withPicture(snapshot(1), url);
  var html = ao3Html(pictured, { bbToHtml: bbcodeToHtml });
  var cls = ao3AvatarClass({ avatarUrl: url });
  assert.ok(html.includes('fm-avatar fm-av' + avatarIndex('Bagrat') + ' fm-avimg ' + cls + '"><span class="fm-g-ub"></span></span>'));
  assert.ok(!html.includes(url), 'the link is not in the chapter text');
  assert.equal(hiddenView(html), hiddenView(ao3Html(plain, { bbToHtml: bbcodeToHtml })));

  var css = workSkinCss('midnight', pictured);
  assert.ok(css.includes('.' + cls + ' {\n  background-image: url(' + url + ');\n}'));
  assert.ok(css.includes('.fm-avimg span {\n  display: none;\n}'));
  assert.ok(!workSkinCss('midnight', plain).includes('fm-avimg'), 'no pictures, no rules for them');
  // A link AO3 won't load stays out of the skin, and the letter shows.
  var refused = withPicture(snapshot(1), 'https://example.com/pic.webp');
  assert.ok(!workSkinCss('midnight', refused).includes('pic.webp'));
  assert.ok(!ao3Html(refused).includes('fm-avimg'));
  // css_parser: url(...) keeps its brackets in one declaration.
  (css.match(/\{[^}]*\}/g) || []).forEach(function (body) {
    body.slice(1, -1).split(';').forEach(function (decl) {
      var open = decl.indexOf('(');
      assert.ok(open === -1 || decl.indexOf(')', open) !== -1, decl);
    });
  });
});

test('a fake mention ([URL=#]@Name) looks like a link and goes nowhere, everywhere', function () {
  assert.equal(bbcodeToHtml('[URL=#]@Glory Girl[/URL] said', 'xf'), '<a class="bb-fakelink">@Glory Girl</a> said');
  var snap = snapshot(1);
  snap.threads[0].op.content = 'Ask [URL=#]@Tin_Mother[/URL].';
  var html = ao3Html(snap, { bbToHtml: bbcodeToHtml });
  assert.ok(html.includes('Ask <a class="fm-fakelink">@Tin_Mother</a>.'));
  assert.doesNotMatch(html, /href="#"/);
  // The forum outputs keep the BBCode as written.
  assert.ok(forumBBCode(snap).includes('[URL=#]@Tin_Mother[/URL]'));
});

// --- Fiction.live ----------------------------------------------------------

// What fiction.live keeps in a chapter (ty.sanitizeInner in its site script).
var FL_TAGS = ['abbr', 'col', 'details', 'input', 'small', 'sup', 'sub', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'u', 'blockquote', 'p', 'a', 'ul', 'ol',
  'nl', 'li', 'b', 'i', 'strong', 'em', 's', 'code', 'hr', 'br', 'div', 'table', 'thead', 'caption', 'tbody', 'tr', 'video', 'th', 'td', 'pre',
  'figure', 'figcaption', 'img', 'flui', 'fl-ui', 'span', 'tooltip', 'achievement', 'spoiler', 'speech-bubble', 'speech-bubble-content',
  'speech-bubble-name', 'flaudio', 'flvideo', 'legend', 'optgroup', 'select', 'strike', 'option', 'meter', 'datalist', 'progress', 'replace',
  'picture', 'source'];
var FL_ATTRS = ['href', 'name', 'class', 'content', 'value', 'options', 'id', 'style', 'colspan', 'rowspan', 'src', 'srcset', 'type', 'size'];

function fictionSnapshot() {
  var snap = snapshot(5, { postsPerPage: 3 });
  var t = snap.threads[0];
  t.endPage = 2;
  t.op.user = Object.assign({}, bagrat, { avatarUrl: 'https://cdn.example.com/a.png?x=1' });
  t.replies[0].content = '[COLOR=rgb(226, 80, 65)][B]Red[/B][/COLOR] [URL=#]@Tin_Mother[/URL]\n[QUOTE="Tin"]q[/QUOTE]\n' +
    '[SPOILER=Guess]Leviathan[/SPOILER] [ISPOILER]x[/ISPOILER]\n[CODE]a = 1[/CODE]\n[TABLE][TR][TH]h[/TH][/TR][TR][TD]c[/TD][/TR][/TABLE]';
  snap.threads.push(conversation(bagrat, [tin]));
  return snap;
}

test('fiction.live: only tags and attributes fiction.live keeps, everything styled inline', function () {
  [false, true].forEach(function (pageButtons) {
    var html = fictionLiveHtml(fictionSnapshot(), { theme: 'midnight', bbToHtml: bbcodeToHtml, pageButtons: pageButtons });
    (html.match(/<([a-z][a-z0-9-]*)/gi) || []).forEach(function (tag) {
      assert.ok(FL_TAGS.indexOf(tag.slice(1).toLowerCase()) >= 0, 'tag ' + tag);
    });
    (html.match(/\s([a-z-]+)="/gi) || []).forEach(function (attr) {
      assert.ok(FL_ATTRS.indexOf(attr.trim().slice(0, -2)) >= 0, 'attribute ' + attr);
    });
    assert.doesNotMatch(html, /<details|<summary/);
    // Every tag is well formed: a quote inside a style would end it early.
    (html.match(/<[a-z][^>]*>/gi) || []).forEach(function (tag) {
      assert.match(tag, /^<[a-z0-9-]+( [a-z-]+="[^"<>]*")*( \/)?>$/i);
    });
    assert.ok(html.includes('font-family: &quot;Segoe UI&quot;'));
    assert.ok(html.includes('<img src="https://cdn.example.com/a.png?x=1"'), 'any picture link works on fiction.live');
    assert.ok(html.includes('<span style="color: rgb(226, 80, 65)"><strong>Red</strong></span>'));
    assert.ok(html.includes('<spoiler style="display: block; padding: 0.5em 0.7em">Leviathan</spoiler>'));
    assert.ok(html.includes('Spoiler: Guess'));
    assert.ok(html.includes('>@Tin_Mother</a>'));
    assert.ok(html.includes('PRIVATE</strong></span><strong>About last night</strong>'));
    // fiction.live's editor (CKEditor 5) drops an element's whole style when
    // it has a one-sided border, and turns word-wrap into <code>.
    assert.doesNotMatch(html, /border-(left|right|top|bottom)|word-wrap/);
  });
});

test('fiction.live: without page buttons there is no scripting and no class at all', function () {
  var html = fictionLiveHtml(fictionSnapshot(), { bbToHtml: bbcodeToHtml });
  assert.doesNotMatch(html, /class="|\{(if|button|set)\b/);
  assert.equal((html.match(/>Page 2 of 2</g) || []).length, 1, 'a divider where page 2 starts');
  assert.equal((html.match(/Next ›/g) || []).length, 1);
  assert.equal((html.match(/‹ Prev/g) || []).length, 1);
});

test('fiction.live: page buttons wrap each page in {if} and switch with {button}', function () {
  var html = fictionLiveHtml(fictionSnapshot(), { bbToHtml: bbcodeToHtml, pageButtons: true });
  var code = (html.match(/<pre><code class="language-fiction\.live scripting">([^<]*)<\/code><\/pre>/g) || [])
    .map(function (block) { return block.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"'); });
  var variable = /\{if not (tmp[a-z0-9]+)\}\{set \1 1\}\{\/if\}/.exec(code[0]);
  assert.ok(variable, code[0]);
  var v = variable[1];
  assert.ok(code.indexOf('{if ' + v + ' == 1}') > 0 && code.indexOf('{if ' + v + ' == 2}') > 0);
  assert.equal(code.filter(function (c) { return c === '{/if}'; }).length, 2);
  assert.ok(code.some(function (c) { return c.indexOf('{button "2"}{set ' + v + ' 2}{refresh}{/button}') >= 0; }));
  assert.ok(code.some(function (c) { return c.indexOf('{button "‹ Prev"}{set ' + v + ' 1}{refresh}{/button}') >= 0; }));
  // A one-page thread doesn't need any.
  assert.doesNotMatch(fictionLiveHtml(snapshot(2), { bbToHtml: bbcodeToHtml, pageButtons: true }), /scripting/);
});

test('fiction.live: text beside a block gets its own <div>, so the editor adds no paragraph', function () {
  var snap = snapshot(0);
  var body = function (content) {
    snap.threads[0].op.content = content;
    return fictionLiveHtml(snap, { bbToHtml: bbcodeToHtml });
  };
  assert.ok(body('Before\n[LIST][*]one[/LIST]\nAfter').match(/<div>Before<\/div><ul .*<\/ul><div>After<\/div>/));
  assert.ok(body('Just [B]text[/B]\nhere').includes('>Just <strong>text</strong><br />here</div>'));
  var pictures = body('Look\n[IMG]https://example.com/a.jpg[/IMG]\n[IMG]https://example.com/b.jpg[/IMG]\nSee?');
  assert.equal((pictures.match(/\.jpg \(/g) || []).length, 2);
  assert.ok(pictures.includes('<div>See?</div>'));
  ['[B]a[QUOTE]b[/QUOTE]c[/B] d', 'x [COLOR=red]y\n[LIST][*]z[/LIST][/COLOR]', '[HR][/HR]end'].forEach(function (content) {
    var html = body(content);
    var stack = [];
    html.replace(/<(\/?)([a-z0-9-]+)[^>]*?(\/?)>/g, function (m, close, tag, self) {
      if (close) { assert.equal(stack.pop(), tag, content); } else if (!self) { stack.push(tag); }
      return m;
    });
    assert.equal(stack.length, 0);
  });
});

test('fiction.live: no line breaks between blocks (chapters show them, white-space: pre-wrap)', function () {
  [false, true].forEach(function (pageButtons) {
    var html = fictionLiveHtml(fictionSnapshot(), { bbToHtml: bbcodeToHtml, pageButtons: pageButtons });
    assert.doesNotMatch(html.replace(/<pre>[\s\S]*?<\/pre>/g, ''), /\n/);
  });
});

// --- The forum look ----------------------------------------------------------

// AO3's own check on a work skin, from lib/css_cleaner.rb in otwarchive. A
// value it refuses stops the whole skin from saving.
var AO3_SHORTHAND = /background|border|column|cue|flex|font|layer-background|layout-grid|list-style|margin|marker|outline|overflow|padding|page-break|pause|scrollbar|text|transform|transition/;
var AO3_PROPERTIES = ('align-items box-shadow box-sizing color content cursor display float height justify-content left letter-spacing ' +
  'line-height max-width min-height min-width order position top vertical-align white-space width word-wrap').split(' ');
var AO3_VALUE = (function () {
  var alpha = '[a-z\\-]+';
  var unit = '(?:-?\\.?\\d{1,3}\\.?\\d{0,3})\\s*(?:deg|cm|em|ex|in|mm|pc|pt|px|s|%)?\\s*,?\\s*';
  var color = '#[0-9a-f]{3,6}|' + alpha + '|rgba?\\(\\s*(?:' + unit + ')+\\s*\\)';
  var url = 'url\\(\\s*https?://\\w[\\w\\-.]+\\.(?:com|net|org|io|uk|co)/[\\w\\-./]*[\\w\\-]\\.(?:jpg|jpeg|png|gif)\\s*\\)';
  return new RegExp('^(?:(?:' + [url, color, unit, alpha].join('|') + '),?\\s*)+$');
}());

function ao3Value(value) { return AO3_VALUE.test(value.toLowerCase().trim()); }

function ao3Accepts(property, value) {
  if (!AO3_SHORTHAND.test(property) && AO3_PROPERTIES.indexOf(property) < 0) { return false; }
  if (property === 'content') { return /^"[^"]*"$/.test(value); }
  if (property === 'font-family') {
    return value.toLowerCase().split(',').every(function (f) { return /^('?[a-z0-9\- ]+'?|"?[a-z0-9\- ]+"?)$/.test(f.trim()); });
  }
  if (/\burl\b/i.test(value) && ['background', 'background-image'].indexOf(property) < 0) { return false; }
  if (property === 'position' && value === 'fixed') { return false; }
  var gradient = /^[a-z-]*gradient\((.*)\)$/.exec(value);
  if (gradient) { return AO3_SHORTHAND.test(property) && gradient[1].split(/[\s,]+/).every(ao3Value); }
  return AO3_SHORTHAND.test(property) && !/\(/.test(value) ? value.split(/[\s,]+/).every(ao3Value) : ao3Value(value);
}

test('AO3 accepts every declaration in every theme\'s work skin', function () {
  Object.keys(THEMES).forEach(function (name) {
    var css = workSkinCss(name, withPicture(snapshot(1), 'https://i.imgur.com/abc123.png'));
    var seen = 0;
    css.replace(/"[^"]*"/g, function (s) { return s.replace(/[{};]/g, '_'); }).replace(/\{([^}]*)\}/g, function (m, body) {
      body.split(';').map(function (d) { return d.trim(); }).filter(Boolean).forEach(function (decl) {
        var at = decl.indexOf(':');
        seen += 1;
        assert.ok(ao3Accepts(decl.slice(0, at).trim(), decl.slice(at + 1).trim()), name + ': ' + decl);
      });
      return m;
    });
    assert.ok(seen > 500);
  });
  // The check itself can fail.
  assert.ok(!ao3Accepts('grid-area', 'a'));
  assert.ok(!ao3Accepts('width', 'calc(100% - 2em)'));
  assert.ok(!ao3Accepts('background-image', 'url(https://example.com/a.svg)'));
});

test('the forum\'s pictures are all in public/forum, under the names the outputs use', function () {
  var names = {};
  Object.keys(THEMES).forEach(function (theme) {
    (workSkinCss(theme) + fictionLiveHtml(fictionSnapshot(), { theme: theme, bbToHtml: bbcodeToHtml })).split(FORUM_ASSETS).slice(1)
      .forEach(function (rest) { names[/^[\w.-]+/.exec(rest)[0]] = true; });
  });
  assert.ok(Object.keys(names).length >= 18, Object.keys(names).join());
  Object.keys(names).forEach(function (name) {
    assert.ok(existsSync(new URL('../../public/forum/v1/' + name, import.meta.url)), name);
  });
});

test('member stats: steady, before the thread\'s year, and what the writer types wins', function () {
  var stats = memberStats(tin, 2011);
  assert.deepEqual(stats, memberStats(tin, 2011));
  assert.match(stats.joined, /^[A-Z][a-z]{2} \d{1,2}, 200\d|2010$/);
  assert.match(stats.posts, /^[\d,]+$/);
  assert.match(stats.reputation, /^\+[\d,]+$/);
  assert.match(memberStats({ name: 'Troll', tags: [{ name: 'Banned' }] }, 2011).reputation, /^-/);
  assert.deepEqual(memberStats({ name: 'Castle', tags: [], joined: 'Mar 3, 2009', postCount: '412', reputation: '+9' }, 2011),
    { joined: 'Mar 3, 2009', posts: '412', reputation: '+9' });
  assert.equal(memberStats({ name: 'Castle', tags: [], postCount: 0 }, 2011).posts, '0');
});

test('thread views and replies: counted from the pages unless typed', function () {
  var one = threadStats(snapshot(4).threads[0], 10);
  assert.equal(one.replies, '4');
  var long = Object.assign(snapshot(4).threads[0], { endPage: 74 });
  var count = parseInt(threadStats(long, 10).replies, 10);
  assert.ok(count >= 730 && count < 740, String(count));
  var set = threadStats(Object.assign(long, { views: '84,291', replyCount: '1,847' }), 10);
  assert.deepEqual(set, { views: '84,291', replies: '1,847', viewCount: 84291 });
  assert.equal(compactCount(12431), '12.4k');
  assert.equal(compactCount(8000), '8k');
  assert.equal(compactCount(847), '847');
});

test('reactions: typed, automatic, or none', function () {
  assert.deepEqual(parseReactions('❤️ 12.4k 👀 3.1K, 🔥'), [
    { key: 'love', emoji: '❤️', count: '12.4k' }, { key: 'eyes', emoji: '👀', count: '3.1k' }, { key: 'fire', emoji: '🔥', count: '' }]);
  assert.deepEqual(parseReactions('❤12'), [{ key: 'love', emoji: '❤️', count: '12' }]);
  assert.deepEqual(parseReactions('🦖 4 hello'), []);
  assert.deepEqual(postReactions({ user: tin, content: 'x', reactions: 'none' }, 1, 5000), []);
  var auto = postReactions({ user: tin, content: 'x' }, 2, 5000);
  assert.equal(auto.length, 1);
  assert.equal(auto[0].key, 'like');
  var mixed = postReactions({ user: tin, content: 'x', reactions: '🔥 👀 ❤️ 7' }, 1, 50000);
  assert.deepEqual(mixed.map(function (r) { return r.key; }), ['fire', 'eyes', 'love']);
  assert.match(mixed[0].count, /^[\d.]+k$/);
  assert.equal(mixed[2].count, '7');
});

test('envelope and bell numbers: typed, automatic, or none', function () {
  var snap = snapshot(1);
  assert.match(headerBadges(snap).inbox, /^[1-5]$/);
  assert.equal(headerBadges(snap).alerts, '');
  snap.threads.push(conversation(bagrat, [tin]), conversation(bagrat, [tin]));
  assert.equal(headerBadges(snap).inbox, '2');
  snap.inboxCount = '14';
  snap.alertCount = '99+';
  var ao3 = ao3Html(snap, { bbToHtml: bbcodeToHtml });
  assert.ok(ao3.includes('<span class="fm-inbox"><span class="fm-badge">' + glyphs('14') + '</span></span>'));
  assert.ok(ao3.includes('<span class="fm-bell"><span class="fm-badge">' + glyphs('99+') + '</span></span>'));
  var fl = fictionLiveHtml(snap, { bbToHtml: bbcodeToHtml });
  assert.ok(fl.includes('<strong>14</strong>') && fl.includes('<strong>99+</strong>'));
  snap.inboxCount = snap.alertCount = '0';
  assert.doesNotMatch(ao3Html(snap, { bbToHtml: bbcodeToHtml }), /fm-badge/);
  assert.doesNotMatch(fictionLiveHtml(snap, { bbToHtml: bbcodeToHtml }), /#d8343f/);
});

test('a picture with a line to itself gets its file name in both outputs', function () {
  var img = '[IMG]https://example.com/a.jpg[/IMG]';
  var named = function (content) {
    var snap = snapshot(0);
    snap.threads[0].op.content = content;
    return [/fm-attach/.test(ao3Html(snap, { bbToHtml: bbcodeToHtml })), /a\.jpg \(/.test(fictionLiveHtml(snap, { bbToHtml: bbcodeToHtml }))];
  };
  [img, 'x\n' + img + '\ny', '[CENTER]' + img + '[/CENTER]', '[QUOTE]' + img + '[/QUOTE]',
    '[IMG width="300px"]https://example.com/a.jpg[/IMG]'].forEach(function (content) {
    assert.deepEqual(named(content), [true, true], content);
  });
  assert.deepEqual(named('[SPOILER]' + img + '[/SPOILER]'), [true, false], 'blocks break fiction.live spoilers');
  ['x ' + img + ' y', '[URL=https://example.com]' + img + '[/URL]'].forEach(function (content) {
    assert.deepEqual(named(content), [false, false], content);
  });
});

test('the details show in both outputs, and can be turned off', function () {
  var snap = snapshot(1, { forumTagline: 'Where Capes Talk' });
  snap.threads[0].views = '84,291';
  snap.threads[0].op.reactions = '❤️ 12.4k';
  snap.threads[0].op.content = 'Look:\nhttps://example.com\n[IMG]https://example.com/castle_3020.jpg[/IMG]';
  var fl = fictionLiveHtml(snap, { bbToHtml: bbcodeToHtml });
  var ao3 = ao3Html(snap, { bbToHtml: bbcodeToHtml });
  ['84,291 views', '1 replies', '❤️ 12.4k', 'Joined:', 'Reputation:', 'Where Capes Talk', 'castle_3020.jpg ('].forEach(function (text) {
    assert.ok(fl.includes(text), 'fiction.live: ' + text);
  });
  [glyphs('84,291'), 'fm-r-love">' + glyphs('12.4k'), glyphs('Where Capes Talk'), glyphs('castle_3020.jpg ('), 'fm-joined'].forEach(function (text) {
    assert.ok(ao3.includes(text), 'AO3: ' + text.slice(0, 60));
  });
  snap.forumExtras = 'hide';
  assert.doesNotMatch(fictionLiveHtml(snap, { bbToHtml: bbcodeToHtml }), /views|12\.4k|Joined:|castle_3020\.jpg \(/);
  assert.doesNotMatch(ao3Html(snap, { bbToHtml: bbcodeToHtml }), /fm-mi-eye|fm-react|fm-stats|fm-attach/);
});

test('no tagline unless one is typed', function () {
  var plain = ao3Html(snapshot(1), { bbToHtml: bbcodeToHtml });
  assert.doesNotMatch(plain, /fm-tagline/);
  assert.doesNotMatch(fictionLiveHtml(snapshot(1), { bbToHtml: bbcodeToHtml }), /Community Network/);
  // The one 0.10.0 saved in every interlude counts as none.
  assert.equal(ao3Html(snapshot(1, { forumTagline: 'The Brockton Bay Community Network' }), { bbToHtml: bbcodeToHtml }), plain);
  assert.match(ao3Html(snapshot(1, { forumTagline: 'Where Capes Talk' }), { bbToHtml: bbcodeToHtml }), /fm-tagline/);
});

test('the details never reach a reader who hides the creator\'s style', function () {
  var plain = classicSnapshot();
  var full = classicSnapshot();
  full.forumTagline = 'Anything';
  full.inboxCount = '14';
  full.alertCount = '7';
  full.threads[0].views = '99,999';
  full.threads[0].replyCount = '1,234';
  full.threads[0].op.reactions = '🔥 4k';
  full.threads[0].op.user = Object.assign({}, bagrat, { joined: 'Mar 3, 2009', postCount: '5', reputation: '+7' });
  full.threads[0].replies[1].content = plain.threads[0].replies[1].content = '[IMG]https://example.com/a.jpg[/IMG]\ntext';
  var view = function (snap) { return hiddenView(ao3Html(snap, { bbToHtml: bbcodeToHtml })); };
  assert.equal(view(full), view(plain));
  assert.equal(view(plain), classicReference(plain));
});
