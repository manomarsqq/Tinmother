import DS from 'ember-data';
import Ember from 'ember';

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
  outputSignature: Ember.computed('title', 'postsPerPage', 'forumName', 'user.outputSignature',
      'threads.@each.outputSignature', function() {
    var user = this.get('user');
    var threads = (this.get('threads') || []).map(function(thread) {
      return thread.get('outputSignature');
    });
    return [this.get('title'), this.get('postsPerPage'), this.get('forumName'),
      user ? user.get('outputSignature') : ''].concat(threads).join('|');
  })
});
