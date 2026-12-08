import DS from 'ember-data';
import Ember from 'ember';

export default DS.Model.extend({
  user: DS.belongsTo('user'),
  thread: DS.belongsTo('thread'),
  postedOn: DS.attr('string'),
  content: DS.attr('string'),
  // "❤️ 12.4k 👀 3.1k". Blank is automatic, 'none' is none.
  reactions: DS.attr('string'),
  isHead: DS.attr('boolean'),

  // See user.outputSignature.
  outputSignature: Ember.computed('content', 'postedOn', 'reactions', 'user.outputSignature', function() {
    var user = this.get('user');
    return [this.get('content'), this.get('postedOn'), this.get('reactions'), user ? user.get('outputSignature') : ''].join('|');
  })
});
