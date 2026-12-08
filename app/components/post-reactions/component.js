import Ember from 'ember';
import { REACTIONS } from '../../utils/forum-format';

// The reactions under a post: emoji buttons that add to a text field.
export default Ember.Component.extend({
  classNames: ['post-reactions'],
  post: null,
  reactions: REACTIONS,

  actions: {
    add: function(reaction) {
      var post = this.get('post');
      var text = String(post.get('reactions') || '').trim();
      if (/^(none|no|-|0)$/i.test(text)) { text = ''; }
      if (text.indexOf(reaction.emoji) >= 0) { return; }
      post.set('reactions', (text ? text + ' ' : '') + reaction.emoji);
      post.save();
    },

    set: function(text) {
      this.get('post').set('reactions', text);
      this.get('post').save();
    }
  }
});
