import DS from 'ember-data';
import Ember from 'ember';

export default DS.Model.extend({
  name: DS.attr('string'),
  docs: DS.hasMany('document'),
  posts: DS.hasMany('post'),
  threads: DS.hasMany('headpost'),
  tags: DS.hasMany('tag'),
  // A link to the member's own profile picture (optional).
  avatarUrl: DS.attr('string'),
  // Shown beside their posts on AO3 and fiction.live. Blank is automatic.
  joined: DS.attr('string'),
  postCount: DS.attr('string'),
  reputation: DS.attr('string'),

  // Changes whenever anything that shows up in the forum/AO3 output changes.
  // Used by the interlude-output component to know when to regenerate.
  outputSignature: Ember.computed('name', 'avatarUrl', 'joined', 'postCount', 'reputation', 'tags.@each.name', function() {
    var tags = (this.get('tags') || []).map(function(tag) {
      return tag.get('id') + ':' + tag.get('name');
    });
    return [this.get('id'), this.get('name'), this.get('avatarUrl') || '', this.get('joined'),
      this.get('postCount'), this.get('reputation')].concat(tags).join('|');
  })
});
