// Tests for turning pasted rich text into post BBCode. Run with: node --test tests/node
import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToBBCode, pasteText } from '../../app/utils/paste-html.js';

var SPAN = 'font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-variant:normal;vertical-align:baseline;white-space:pre;white-space:pre-wrap;';
function gspan(text, extra) {
  return '<span style="' + SPAN + 'font-weight:400;font-style:normal;text-decoration:none;' + (extra || '') + '">' + text + '</span>';
}
function gp(inner, align) {
  return '<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;' + (align ? 'text-align:' + align + ';' : '') + '">' + inner + '</p>';
}
function gdoc(body) {
  return '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1234abcd-7fff-1234-5678-9abcdef01234">' + body + '</b>';
}

test('Google Docs paragraphs get a blank line between them', function () {
  var html = gdoc(gp(gspan('First paragraph.')) + gp(gspan('Second paragraph.')) + gp(gspan('Third.')));
  assert.equal(htmlToBBCode(html), 'First paragraph.\n\nSecond paragraph.\n\nThird.');
  // Its plain text has single line breaks, so the paste is converted.
  assert.equal(pasteText(html, 'First paragraph.\nSecond paragraph.\nThird.'), 'First paragraph.\n\nSecond paragraph.\n\nThird.');
});

test('blank lines typed in the doc are not doubled', function () {
  var html = gdoc(gp(gspan('One.')) + '<br>' + gp(gspan('Two.')) + '<br><br>' + gp(gspan('Three, after a bigger gap.')));
  assert.equal(htmlToBBCode(html), 'One.\n\nTwo.\n\n\nThree, after a bigger gap.');
});

test('Shift+Enter stays a single line break', function () {
  var html = gdoc(gp(gspan('Line one') + '<br>' + gspan('Line two')));
  assert.equal(htmlToBBCode(html), 'Line one\nLine two');
});

test('bold, italic, underline, strikethrough and links come across', function () {
  var html = gdoc(gp(
    gspan('Plain, ') + gspan('bold', 'font-weight:700;') + gspan(', ') + gspan('italic', 'font-style:italic;') +
    gspan(', ') + gspan('both', 'font-weight:700;font-style:italic;') + gspan(', ') +
    gspan('under', 'text-decoration:underline;-webkit-text-decoration-skip:none;') + gspan(', ') +
    gspan('gone', 'text-decoration:line-through;') + gspan(' and ') +
    '<a href="https://example.com/x" style="text-decoration:none;">' + gspan('a link', 'text-decoration:underline;color:#1155cc;') + '</a>' +
    gspan(' and ') + '<a href="https://example.com/">' + gspan('https://example.com/', 'text-decoration:underline;') + '</a>'
  ));
  assert.equal(htmlToBBCode(html),
    'Plain, [B]bold[/B], [I]italic[/I], [B][I]both[/I][/B], [U]under[/U], [S]gone[/S] and ' +
    '[URL=https://example.com/x]a link[/URL] and [URL]https://example.com/[/URL]');
});

test('the Google Docs wrapper <b> is not bold, and spaces stay outside tags', function () {
  var html = gdoc(gp(gspan('He said ') + gspan('no ', 'font-weight:700;') + gspan('twice.')));
  assert.equal(htmlToBBCode(html), 'He said [B]no[/B] twice.');
});

test('centred text, headings and lists', function () {
  var li = function (text) {
    return '<li dir="ltr" style="list-style-type:disc;" aria-level="1"><p dir="ltr" role="presentation" style="margin:0">' + gspan(text) + '</p></li>';
  };
  var html = gdoc(
    '<h1 dir="ltr" style="margin-top:20pt">' + gspan('Chapter One', 'font-size:20pt;') + '</h1>' +
    gp(gspan('* * *'), 'center') +
    '<ul style="margin:0">' + li('Apples') + li('Pears') + '</ul>' +
    gp(gspan('After the list.'))
  );
  assert.equal(htmlToBBCode(html),
    '[HEADING=1]Chapter One[/HEADING]\n\n[CENTER]* * *[/CENTER]\n\n[LIST]\n[*]Apples\n[*]Pears\n[/LIST]\n\nAfter the list.');
});

test('Word paragraphs, with its empty paragraphs and markup', function () {
  var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style><!-- p.MsoNormal {margin:0} --></style></head><body>' +
    '<!--StartFragment--><p class=MsoNormal>Taylor sat\r\ndown. <b>Hard.</b><o:p></o:p></p>' +
    '<p class=MsoNormal><o:p>&nbsp;</o:p></p>' +
    '<p class=MsoNormal><i>Lisa</i> didn&#8217;t.<o:p></o:p></p><!--EndFragment--></body></html>';
  assert.equal(htmlToBBCode(html), 'Taylor sat down. [B]Hard.[/B]\n\nLisa didn\u2019t.'.replace('Lisa', '[I]Lisa[/I]'));
});

test('lines from a code editor stay single lines', function () {
  var html = '<div style="white-space: pre;"><div><span>line one</span></div><div><span>line two</span></div></div>';
  assert.equal(htmlToBBCode(html), 'line one\nline two');
  assert.equal(pasteText(html, 'line one\nline two'), null);
});

test('a paste whose HTML adds nothing is left to the browser', function () {
  assert.equal(pasteText('<span>just words</span>', 'just words'), null);
  assert.equal(pasteText('', 'just words'), null);
  assert.equal(pasteText(null, 'x'), null);
  assert.equal(pasteText('<img src="x.png">', ''), null);
});

test('BBCode-looking text and entities survive', function () {
  assert.equal(htmlToBBCode('<p>Use [b]tags[/b] &amp; &lt;html&gt;</p>'), 'Use [b]tags[/b] & <html>');
});
