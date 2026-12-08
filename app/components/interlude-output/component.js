import Ember from 'ember';
import moment from 'moment';
import { bbcodeToHtml } from '../../utils/bbcode';
import { forumBBCode, ao3Html, workSkinCss, xfPreviewCss, fictionLiveHtml, DEFAULT_THEME, THEMES } from '../../utils/forum-format';

var PREVIEW_STYLE_ID = 'ao3-work-skin-preview';

function toArray(list) {
  if (!list) { return []; }
  return list.toArray ? list.toArray() : list;
}

function plainUser(user) {
  if (!user || !user.get('id')) { return null; }
  return {
    id: user.get('id'),
    name: user.get('name'),
    avatarUrl: user.get('avatarUrl') || '',
    joined: user.get('joined'),
    postCount: user.get('postCount'),
    reputation: user.get('reputation'),
    tags: toArray(user.get('tags')).map(function(tag) {
      return { id: tag.get('id'), name: tag.get('name') };
    })
  };
}

function forumDate(value) {
  if (!value) { return ''; }
  var date = moment(value, 'MM/DD/YYYY');
  return date.isValid() ? date.format('MMM D, YYYY') : value;
}

// The date as Classic PHO prints it, which the AO3 output uses.
function classicDate(value) {
  if (!value) { return ''; }
  var date = moment(value, 'MM/DD/YYYY');
  return date.isValid() ? date.format('MMM Do YYYY') : value;
}

function plainPost(post) {
  if (!post) { return { user: null, date: '', classicDate: '', content: '' }; }
  return {
    user: plainUser(post.get('user')),
    date: forumDate(post.get('postedOn')),
    classicDate: classicDate(post.get('postedOn')),
    content: post.get('content') || '',
    reactions: post.get('reactions')
  };
}

// AO3 prefixes every work skin selector with #workskin; do the same so the
// preview behaves like the archive.
export function scopeCss(css, scope) {
  return css.replace(/(^|\})(\s*)([^{}]+)\{/g, function(match, close, space, selectors) {
    var scoped = selectors.split(',').map(function(sel) {
      return scope + ' ' + sel.trim();
    }).join(', ');
    return close + space + scoped + ' {';
  });
}

export default Ember.Component.extend({
  classNames: ['interlude-output'],
  doc: null,
  showOutput: true,
  copied: null,
  // Preview the AO3 output the way readers with "Hide Creator's Style" see it.
  hideSkin: false,

  format: Ember.computed.alias('doc.outputFormat'),
  isAo3: Ember.computed.equal('doc.outputFormat', 'ao3'),
  isFictionLive: Ember.computed.equal('doc.outputFormat', 'fictionlive'),
  pageButtons: Ember.computed('doc.fictionPages', function() {
    return this.get('doc.fictionPages') !== 'all';
  }),

  theme: Ember.computed('doc.forumTheme', function() {
    var theme = this.get('doc.forumTheme');
    return THEMES[theme] ? theme : DEFAULT_THEME;
  }),

  snapshot: Ember.computed('doc.outputSignature', function() {
    var doc = this.get('doc');
    if (!doc) { return null; }
    // Ember 1.x only starts watching a computed property's dependencies once
    // it has been read, so read the signature here or edits never show up.
    this.get('doc.outputSignature');
    return {
      title: doc.get('title'),
      forumName: doc.get('forumName'),
      forumTagline: doc.get('forumTagline'),
      forumExtras: doc.get('forumExtras'),
      inboxCount: doc.get('inboxCount'),
      alertCount: doc.get('alertCount'),
      postsPerPage: doc.get('postsPerPage'),
      perspective: plainUser(doc.get('user')),
      threads: toArray(doc.get('threads')).map(function(thread) {
        return {
          name: thread.get('name'),
          location: thread.get('location'),
          isPrivate: thread.get('kind') === 'pm',
          startPage: thread.get('startPage'),
          endPage: thread.get('endPage'),
          views: thread.get('views'),
          replyCount: thread.get('replyCount'),
          op: plainPost(thread.get('firstPost')),
          replies: toArray(thread.get('posts')).map(plainPost)
        };
      })
    };
  }),

  outputText: Ember.computed('snapshot', 'format', 'doc.bbLayout', 'doc.avatarStyle', 'theme', 'pageButtons', function() {
    var snapshot = this.get('snapshot');
    if (!snapshot) { return ''; }
    var avatars = this.get('doc.avatarStyle');
    if (this.get('format') === 'fictionlive') {
      return fictionLiveHtml(snapshot, { theme: this.get('theme'), avatars: avatars, bbToHtml: bbcodeToHtml,
        pageButtons: this.get('pageButtons') });
    }
    if (this.get('format') === 'ao3') {
      return ao3Html(snapshot, { bbToHtml: bbcodeToHtml, avatars: avatars });
    }
    return forumBBCode(snapshot, { layout: this.get('doc.bbLayout'), avatars: avatars });
  }),

  previewHtml: Ember.computed('outputText', 'format', 'snapshot', 'theme', function() {
    var text = this.get('outputText');
    // Page buttons only run on fiction.live, so the preview shows every page.
    if (this.get('format') === 'fictionlive') {
      return Ember.String.htmlSafe(fictionLiveHtml(this.get('snapshot'), { theme: this.get('theme'),
        avatars: this.get('doc.avatarStyle'), bbToHtml: bbcodeToHtml }));
    }
    var html = this.get('format') === 'ao3' ? text : bbcodeToHtml(text, 'xf');
    return Ember.String.htmlSafe(html);
  }),

  // Includes this interlude's profile pictures, so it changes when they do.
  workSkin: Ember.computed('theme', 'snapshot', function() {
    return workSkinCss(this.get('theme'), this.get('snapshot'));
  }),

  // Both previews' theme colours: the AO3 work skin (scoped the way AO3 scopes
  // it) and the XenForo preview palette.
  previewCss: Ember.computed('workSkin', 'theme', 'hideSkin', function() {
    var skin = this.get('hideSkin') ? '' : scopeCss(this.get('workSkin'), '.ao3-preview #workskin') + '\n';
    return skin + xfPreviewCss(this.get('theme'));
  }),

  // Scheduled rather than run straight from the observer: the skin depends on
  // the snapshot, and reading that while Ember is still passing an edit along
  // the models' signatures can cache an out-of-date one.
  updatePreviewSkin: Ember.on('didInsertElement', Ember.observer('previewCss', function() {
    Ember.run.scheduleOnce('afterRender', this, this.writePreviewSkin);
  })),

  writePreviewSkin: function() {
    if (this.get('isDestroyed') || this.get('isDestroying')) { return; }
    var style = document.getElementById(PREVIEW_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = PREVIEW_STYLE_ID;
      document.getElementsByTagName('head')[0].appendChild(style);
    }
    style.textContent = this.get('previewCss');
  },

  removePreviewSkin: Ember.on('willDestroyElement', function() {
    var style = document.getElementById(PREVIEW_STYLE_ID);
    if (style) {
      style.parentNode.removeChild(style);
    }
  }),

  selectElement: function(id) {
    var el = document.getElementById(id);
    if (!el || !window.getSelection) { return false; }
    var range = document.createRange();
    range.selectNodeContents(el);
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  },

  actions: {
    toggleSkin: function() {
      this.toggleProperty('hideSkin');
    },

    copyText: function(id) {
      if (!this.selectElement(id)) { return; }
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      if (ok) {
        this.set('copied', id);
        Ember.run.later(this, function() {
          if (!this.get('isDestroyed') && this.get('copied') === id) {
            this.set('copied', null);
          }
        }, 1500);
      }
    }
  },

  copiedSkin: Ember.computed.equal('copied', 'interludeWorkSkin'),
  copiedText: Ember.computed.equal('copied', 'interludeTextContent')
});
