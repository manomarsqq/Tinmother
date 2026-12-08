import Ember from 'ember';
import { threadStats } from '../../utils/forum-format';

// A thread's views and replies, for the outputs that look like a forum.
export default Ember.Component.extend({
  classNames: ['detail-row'],
  thread: null,
  postsPerPage: 10,

  auto: Ember.computed('thread.{name,startPage,endPage,replyCount}', 'thread.posts.[]', 'postsPerPage', function() {
    var thread = this.get('thread');
    var plain = {
      name: thread.get('name'),
      startPage: thread.get('startPage'),
      endPage: thread.get('endPage'),
      replies: (thread.get('posts') || []).map(function() { return {}; })
    };
    var replies = threadStats(plain, this.get('postsPerPage')).replies;
    plain.replyCount = thread.get('replyCount');
    return { views: threadStats(plain, this.get('postsPerPage')).views, replies: replies };
  })
});
