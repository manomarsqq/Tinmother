import Ember from 'ember';
import { customAvatarUrl, ao3ImageUrl } from '../../utils/forum-format';

// A member's profile picture link, under their tags. Saved on blur or Enter.
export default Ember.Component.extend({
  classNames: ['user-avatar-input'],
  user: null,
  value: '',

  syncFromUser: Ember.on('init', Ember.observer('user', 'user.avatarUrl', function() {
    this.set('value', this.get('user.avatarUrl') || '');
  })),

  previewUrl: Ember.computed('value', function() {
    return customAvatarUrl({ avatarUrl: this.get('value') });
  }),

  // Something typed that isn't a web address at all.
  invalid: Ember.computed('value', function() {
    var value = String(this.get('value') || '').trim();
    return value !== '' && !customAvatarUrl({ avatarUrl: value });
  }),

  // A working address AO3's work skins won't load.
  notForAo3: Ember.computed('value', 'previewUrl', function() {
    return !!this.get('previewUrl') && !ao3ImageUrl(this.get('value'));
  }),

  actions: {
    save: function() {
      var value = String(this.get('value') || '').trim();
      if (value !== (this.get('user.avatarUrl') || '')) {
        this.sendAction('setAvatar', this.get('user'), value);
      }
    },

    clear: function() {
      this.set('value', '');
      this.send('save');
    }
  }
});
