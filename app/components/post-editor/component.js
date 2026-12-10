import Ember from 'ember';
import { EDITOR_COLORS, EDITOR_FONTS } from '../../utils/forum-format';
import { pasteText } from '../../utils/paste-html';

// A BBCode toolbar like XenForo's (SpaceBattles, Sufficient Velocity,
// Questionable Questing): each button wraps the selection in the BBCode those
// forums use, so the Classic and Forum outputs can go straight onto a forum
// and the AO3 output can turn it into HTML.
var TOOL_GROUPS = [
  [
    { key: 'b', icon: 'bold', title: 'Bold (Ctrl+B)' },
    { key: 'i', icon: 'italic', title: 'Italic (Ctrl+I)' },
    { key: 'u', icon: 'underline', title: 'Underline (Ctrl+U)' },
    { key: 's', icon: 'strikethrough', title: 'Strikethrough' }
  ],
  [
    { key: 'color', icon: 'tint', title: 'Text colour', panel: true },
    { key: 'font', icon: 'font', title: 'Font', panel: true },
    { key: 'size', icon: 'text-height', title: 'Text size', panel: true }
  ],
  [
    { key: 'link', icon: 'link', title: 'Link, or a fake link', panel: true },
    { key: 'mention', icon: 'at', title: 'Mention (fake: looks like one, notifies nobody)', panel: true },
    { key: 'img', icon: 'picture-o', title: 'Image', panel: true },
    { key: 'media', icon: 'youtube-play', title: 'YouTube video', panel: true }
  ],
  [
    { key: 'align', icon: 'align-left', title: 'Alignment', panel: true },
    { key: 'list', icon: 'list-ul', title: 'Bulleted list' },
    { key: 'olist', icon: 'list-ol', title: 'Numbered list' },
    { key: 'indent', icon: 'indent', title: 'Indent' }
  ],
  [
    { key: 'quote', icon: 'quote-right', title: 'Quote', panel: true },
    { key: 'spoiler', icon: 'eye-slash', title: 'Spoiler', panel: true },
    { key: 'ispoiler', icon: 'eye', title: 'Inline spoiler' },
    { key: 'code', icon: 'code', title: 'Code block' },
    { key: 'icode', icon: 'terminal', title: 'Inline code' }
  ],
  [
    { key: 'heading', icon: 'header', title: 'Heading', panel: true },
    { key: 'table', icon: 'table', title: 'Table' },
    { key: 'hr', icon: 'minus', title: 'Horizontal line' },
    { key: 'sub', icon: 'subscript', title: 'Subscript' },
    { key: 'sup', icon: 'superscript', title: 'Superscript' }
  ],
  [
    { key: 'clear', icon: 'eraser', title: 'Remove formatting from the selection' }
  ]
];

// Tools that only wrap the selection.
var WRAPS = {
  b: ['[B]', '[/B]'], i: ['[I]', '[/I]'], u: ['[U]', '[/U]'], s: ['[S]', '[/S]'],
  sub: ['[SUB]', '[/SUB]'], sup: ['[SUP]', '[/SUP]'], indent: ['[INDENT]', '[/INDENT]'],
  ispoiler: ['[ISPOILER]', '[/ISPOILER]'], code: ['[CODE]', '[/CODE]'], icode: ['[ICODE]', '[/ICODE]']
};

var SIZES = [
  { level: 1, label: 'Tiny', px: 10 }, { level: 2, label: 'Small', px: 12 }, { level: 3, label: 'Normal', px: 15 },
  { level: 4, label: 'Large', px: 18 }, { level: 5, label: 'Larger', px: 22 }, { level: 6, label: 'Huge', px: 26 },
  { level: 7, label: 'Massive', px: 32 }
];

var FORMATTING = /\[\/?(b|i|u|s|strike|sub|sup|color|font|size|url|email|center|left|right|justify|indent|ispoiler|icode|heading|user)(=[^\]]*)?\]/gi;

// Option values go inside [TAG="..."], so they can't hold a quote or a "]".
function optionValue(text) {
  return String(text || '').replace(/["\]\[]/g, '').trim();
}

export function youtubeId(text) {
  text = String(text || '').trim();
  var m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/.exec(text);
  if (m) { return m[1]; }
  return /^[\w-]{11}$/.test(text) ? text : null;
}

export default Ember.Component.extend({
  classNames: ['post-editor'],
  postContent: null,
  panel: null,
  toolGroups: TOOL_GROUPS,
  // Fixed values from this file, so safe to bind as styles.
  fonts: EDITOR_FONTS.map(function (f) {
    return { name: f.name, style: Ember.String.htmlSafe('font-family: ' + f.stack) };
  }),
  sizes: SIZES.map(function (s) {
    return { level: s.level, label: s.label, style: Ember.String.htmlSafe('font-size: ' + s.px + 'px') };
  }),
  colors: EDITOR_COLORS.map(function (rgb) {
    var css = 'rgb(' + rgb.join(', ') + ')';
    return { css: css, style: Ember.String.htmlSafe('background-color: ' + css) };
  }),

  // Saves a moment after typing stops, as well as when the box loses focus,
  // so closing the tab mid-sentence doesn't lose the last edits.
  autosave: Ember.observer('postContent', function () {
    Ember.run.debounce(this, this.saveContent, 700);
  }),

  saveContent: function () {
    if (this.get('isDestroyed') || this.get('isDestroying') || !this.get('post')) { return; }
    if (this.get('post.content') !== this.get('postContent') || this.get('post.isDirty')) {
      this.sendAction('onChange', this.get('post'), this.get('postContent'));
    }
  },
  customColor: '#e25041',

  // Panel fields.
  linkText: '',
  linkUrl: '',
  linkFake: false,
  imageUrl: '',
  mediaUrl: '',
  mediaError: false,
  quoteAuthor: '',
  spoilerTitle: '',
  mentionName: '',

  // The people in this interlude, for one-click mentions (in the order they
  // appear; anyone else can be typed in).
  members: null,
  memberNames: Ember.computed('members.@each.name', function () {
    var seen = {};
    return (this.get('members') || []).map(function (user) { return user.get('name'); })
      .filter(function (name) {
        if (!name || seen[name]) { return false; }
        seen[name] = true;
        return true;
      });
  }),

  textarea: function () {
    return this.$('textarea')[0];
  },

  // The selection is kept while a panel is open, since clicking into the
  // panel takes focus from the text box.
  selection: function () {
    var saved = this.get('savedSelection');
    var ta = this.textarea();
    return saved || [ta.selectionStart, ta.selectionEnd];
  },

  selectedText: function () {
    var sel = this.selection();
    return this.textarea().value.slice(sel[0], sel[1]);
  },

  // Replaces the selection with `text` and selects [selStart, selEnd] inside
  // it. Goes through execCommand where it can, so Ctrl+Z still works.
  replaceSelection: function (text, selStart, selEnd) {
    var ta = this.textarea();
    var sel = this.selection();
    ta.focus();
    ta.setSelectionRange(sel[0], sel[1]);
    var ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch (e) {
      ok = false;
    }
    if (!ok || ta.value.slice(sel[0], sel[0] + text.length) !== text) {
      ta.value = ta.value.slice(0, sel[0]) + text + ta.value.slice(sel[1]);
    }
    var start = sel[0] + (selStart === undefined ? text.length : selStart);
    var end = sel[0] + (selEnd === undefined ? (selStart === undefined ? text.length : selStart) : selEnd);
    ta.setSelectionRange(start, end);
    this.set('savedSelection', null);
    this.set('panel', null);
    this.set('postContent', ta.value);
    this.sendAction('onChange', this.get('post'), ta.value);
  },

  // Wraps the selection; with nothing selected, puts the cursor between.
  wrap: function (open, close) {
    var inner = this.selectedText();
    this.replaceSelection(open + inner + close, open.length, open.length + inner.length);
  },

  list: function (ordered) {
    var lines = this.selectedText().split(/\r?\n/).filter(function (line) { return line.trim() !== ''; });
    var open = ordered ? '[LIST=1]\n' : '[LIST]\n';
    if (!lines.length) {
      this.replaceSelection(open + '[*]\n[/LIST]', open.length + 3);
      return;
    }
    this.replaceSelection(open + lines.map(function (line) { return '[*]' + line; }).join('\n') + '\n[/LIST]');
  },

  // Text pasted from Google Docs, Word or a web page keeps its paragraphs,
  // bold, italics and links: the clipboard's rich text is turned into BBCode.
  // Anything else pastes as usual.
  didInsertElement: function () {
    this._super.apply(this, arguments);
    var self = this;
    this._onPaste = function (e) {
      var data = e.clipboardData;
      if (!data || !data.getData) { return; }
      var text = pasteText(data.getData('text/html'), data.getData('text/plain'));
      if (text === null) { return; }
      e.preventDefault();
      Ember.run(function () {
        self.set('savedSelection', null);
        self.replaceSelection(text);
      });
    };
    this.textarea().addEventListener('paste', this._onPaste);
  },

  willDestroyElement: function () {
    var ta = this.textarea();
    if (ta && this._onPaste) { ta.removeEventListener('paste', this._onPaste); }
    this._super.apply(this, arguments);
  },

  keyDown: function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.target.tagName !== 'TEXTAREA') { return; }
    var key = String.fromCharCode(e.which).toLowerCase();
    if (key === 'b' || key === 'i' || key === 'u') {
      e.preventDefault();
      this.set('savedSelection', null);
      this.wrap(WRAPS[key][0], WRAPS[key][1]);
    }
  },

  actions: {
    setPostContent: function () {
      this.sendAction('onChange', this.get('post'), this.get('postContent'));
    },

    tool: function (tool) {
      var key = tool.key;
      if (tool.panel) {
        if (this.get('panel') === key) {
          this.set('panel', null);
          this.set('savedSelection', null);
          return;
        }
        var ta = this.textarea();
        this.set('savedSelection', [ta.selectionStart, ta.selectionEnd]);
        if (key === 'mention') {
          this.set('mentionName', optionValue(ta.value.slice(ta.selectionStart, ta.selectionEnd)).replace(/^@+/, ''));
        }
        if (key === 'link') {
          var text = ta.value.slice(ta.selectionStart, ta.selectionEnd);
          var looksLikeUrl = /^(https?:\/\/|www\.)\S+$/i.test(text.trim());
          this.setProperties({ linkText: looksLikeUrl ? '' : text, linkUrl: looksLikeUrl ? text.trim() : '', linkFake: false });
        }
        this.setProperties({ mediaError: false, panel: key });
        return;
      }
      this.set('savedSelection', null);
      if (WRAPS[key]) {
        this.wrap(WRAPS[key][0], WRAPS[key][1]);
      } else if (key === 'list' || key === 'olist') {
        this.list(key === 'olist');
      } else if (key === 'table') {
        this.replaceSelection('[TABLE]\n[TR]\n[TH]Heading[/TH]\n[TH]Heading[/TH]\n[/TR]\n[TR]\n[TD]' +
          (this.selectedText() || 'Cell') + '[/TD]\n[TD]Cell[/TD]\n[/TR]\n[/TABLE]');
      } else if (key === 'hr') {
        this.replaceSelection(this.selectedText() + '\n[HR][/HR]\n');
      } else if (key === 'clear') {
        var plain = this.selectedText().replace(FORMATTING, '');
        this.replaceSelection(plain, 0, plain.length);
      }
    },

    closePanel: function () {
      this.set('panel', null);
      this.set('savedSelection', null);
      this.textarea().focus();
    },

    insertColor: function (css) {
      this.wrap('[COLOR=' + css + ']', '[/COLOR]');
    },

    insertCustomColor: function () {
      var color = this.get('customColor');
      if (/^#[0-9a-f]{6}$/i.test(color || '')) {
        this.wrap('[COLOR=' + color + ']', '[/COLOR]');
      }
    },

    insertFont: function (name) {
      this.wrap('[FONT=' + name + ']', '[/FONT]');
    },

    insertSize: function (level) {
      this.wrap('[SIZE=' + level + ']', '[/SIZE]');
    },

    insertAlign: function (side) {
      this.wrap('[' + side + ']', '[/' + side + ']');
    },

    insertHeading: function (level) {
      this.wrap('[HEADING=' + level + ']', '[/HEADING]');
    },

    insertLink: function () {
      var text = this.get('linkText');
      // XenForo turns [URL=#] into a link to the top of the page, so on the
      // forum it looks and acts like a link that goes nowhere.
      var url = this.get('linkFake') ? '#' : String(this.get('linkUrl') || '').trim();
      if (!url) { return; }
      if (!text) {
        this.replaceSelection('[URL]' + url + '[/URL]');
        return;
      }
      var open = '[URL=' + (/[\s\]]/.test(url) ? '"' + url.replace(/"/g, '') + '"' : url) + ']';
      this.replaceSelection(open + text + '[/URL]', open.length, open.length + text.length);
    },

    // A real mention ([USER=id], or a typed @Name, which XenForo links when you
    // post) notifies whoever has that name on the forum. Inside a link tag
    // XenForo leaves it alone, and [URL=#] goes nowhere, so this looks like a
    // mention and notifies nobody.
    insertMention: function (name) {
      name = optionValue(typeof name === 'string' ? name : this.get('mentionName')).replace(/^@+/, '').replace(/\s+/g, ' ');
      if (!name) { return; }
      this.replaceSelection('[URL=#]@' + name + '[/URL]');
      this.set('mentionName', '');
    },

    insertImage: function () {
      var url = String(this.get('imageUrl') || '').trim();
      if (url) {
        this.replaceSelection('[IMG]' + url + '[/IMG]');
        this.set('imageUrl', '');
      }
    },

    insertMedia: function () {
      var id = youtubeId(this.get('mediaUrl'));
      if (!id) {
        this.set('mediaError', true);
        return;
      }
      this.replaceSelection('[MEDIA=youtube]' + id + '[/MEDIA]');
      this.setProperties({ mediaUrl: '', mediaError: false });
    },

    insertQuote: function () {
      var author = optionValue(this.get('quoteAuthor'));
      this.wrap(author ? '[QUOTE="' + author + '"]' : '[QUOTE]', '[/QUOTE]');
    },

    insertSpoiler: function () {
      var title = optionValue(this.get('spoilerTitle'));
      this.wrap(title ? '[SPOILER="' + title + '"]' : '[SPOILER]', '[/SPOILER]');
    }
  }
});
