import Ember from 'ember';

// One small optional field on a record (a member's post count, a thread's
// views). Blank means automatic, and the placeholder shows the automatic
// value. Saved on blur or Enter.
export default Ember.Component.extend({
  classNames: ['detail-input'],
  record: null,
  field: '',
  label: '',
  auto: '',
  value: '',

  syncFromRecord: Ember.on('init', Ember.observer('record', 'field', function() {
    this.set('value', this.get('record.' + this.get('field')) || '');
  })),

  // The same member can be open in several places.
  watchRecord: Ember.on('didInsertElement', function() {
    this.addObserver('record.' + this.get('field'), this, this.syncFromRecord);
  }),

  unwatchRecord: Ember.on('willDestroyElement', function() {
    this.removeObserver('record.' + this.get('field'), this, this.syncFromRecord);
  }),

  actions: {
    save: function() {
      var value = String(this.get('value') || '').trim();
      var record = this.get('record');
      var field = this.get('field');
      if (record && value !== (record.get(field) || '')) {
        record.set(field, value);
        record.save();
      }
    }
  }
});
