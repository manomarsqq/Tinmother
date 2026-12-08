import Ember from 'ember';
import { memberStats } from '../../utils/forum-format';

// Joined, posts and reputation, for the outputs that look like a forum.
export default Ember.Component.extend({
  classNames: ['detail-row'],
  user: null,
  year: null,

  auto: Ember.computed('user.name', 'user.tags.@each.name', 'year', function() {
    return memberStats({
      name: this.get('user.name'),
      tags: (this.get('user.tags') || []).map(function(tag) { return { name: tag.get('name') }; })
    }, this.get('year'));
  })
});
