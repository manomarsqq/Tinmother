import DS from 'ember-data';
import Ember from 'ember';
import { forumYear, headerBadges, DEFAULT_TAGLINE } from '../utils/forum-format';

export default DS.Model.extend({
  title: DS.attr('string'),
  user: DS.belongsTo('user'),
  threads: DS.hasMany('thread',{embedded: 'always'}),
  postsPerPage: DS.attr('number'),

  // 'classic' (the original PHO BBCode), 'forum' (XenForo BBCode for
  // SpaceBattles/SV/QQ), 'ao3' (HTML + work skin) or 'fictionlive' (HTML
  // with inline styles for fiction.live).
  outputFormat: DS.attr('string', { defaultValue: 'classic' }),
  forumName: DS.attr('string', { defaultValue: 'Parahumans Online' }),
  forumTheme: DS.attr('string', { defaultValue: 'midnight' }),
  bbLayout: DS.attr('string', { defaultValue: 'sidebar' }),
  // 'initials', 'identicon', 'thumbs' (cartoon) or 'letter' (text only).
  avatarStyle: DS.attr('string', { defaultValue: 'initials' }),
  // Fiction.live: 'buttons' (one page at a time, with scripting page
  // buttons) or 'all' (every page, no scripting).
  fictionPages: DS.attr('string', { defaultValue: 'buttons' }),

  // AO3 and fiction.live: the line under the forum name, and whether to show
  // member stats, views and reactions ('show' or 'hide').
  forumTagline: DS.attr('string', { defaultValue: DEFAULT_TAGLINE }),
  forumExtras: DS.attr('string', { defaultValue: 'show' }),
  // The numbers on the envelope and the bell. Blank is automatic, 0 is none.
  inboxCount: DS.attr('string'),
  alertCount: DS.attr('string'),

  // What the envelope shows when its number is left blank.
  autoInbox: Ember.computed('user.name', 'threads.@each.kind', function() {
    return headerBadges({
      perspective: { name: this.get('user.name') },
      threads: (this.get('threads') || []).map(function(thread) { return { isPrivate: thread.get('kind') === 'pm' }; })
    }).inbox;
  }),

  looksLikeForum: Ember.computed('outputFormat', function() {
    return ['ao3', 'fictionlive'].indexOf(this.get('outputFormat')) >= 0;
  }),

  showsDetails: Ember.computed('looksLikeForum', 'forumExtras', function() {
    return this.get('looksLikeForum') && this.get('forumExtras') !== 'hide';
  }),

  // The year the automatic join dates come before.
  firstYear: Ember.computed('threads.@each.outputSignature', function() {
    return forumYear({ threads: (this.get('threads') || []).map(function(thread) {
      return {
        op: { date: thread.get('firstPost.postedOn') },
        replies: (thread.get('posts') || []).map(function(post) { return { date: post.get('postedOn') }; })
      };
    }) });
  }),

  isClassicFormat: Ember.computed('outputFormat', function() {
    var format = this.get('outputFormat');
    return !format || format === 'classic';
  }),

  // Everyone in this interlude: the interlude user, then whoever posts, in
  // order of appearance. For the editor's mention list.
  interludeUsers: Ember.computed('user', 'threads.@each.outputSignature', function() {
    var seen = {};
    var users = [];
    var add = function(user) {
      if (user && user.get('id') && !seen[user.get('id')]) {
        seen[user.get('id')] = true;
        users.push(user);
      }
    };
    add(this.get('user'));
    (this.get('threads') || []).forEach(function(thread) {
      add(thread.get('firstPost.user'));
      (thread.get('posts') || []).forEach(function(post) { add(post.get('user')); });
    });
    return users;
  }),

  // See user.outputSignature.
  outputSignature: Ember.computed('title', 'postsPerPage', 'forumName', 'forumTagline', 'forumExtras', 'inboxCount', 'alertCount', 'user.outputSignature',
      'threads.@each.outputSignature', function() {
    var user = this.get('user');
    var threads = (this.get('threads') || []).map(function(thread) {
      return thread.get('outputSignature');
    });
    return [this.get('title'), this.get('postsPerPage'), this.get('forumName'),
      this.get('forumTagline'), this.get('forumExtras'), this.get('inboxCount'), this.get('alertCount'),
      user ? user.get('outputSignature') : ''].concat(threads).join('|');
  })
});
