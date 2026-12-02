import Ember from 'ember';
import { bbcodeToHtml } from '../utils/bbcode';

// Post text as a forum shows it: BBCode rendered, line breaks kept. For the
// Classic PHO preview; the Classic output itself keeps the raw BBCode.
export default Ember.Handlebars.makeBoundHelper(function(text) {
  return new Ember.Handlebars.SafeString(text ? bbcodeToHtml(text, 'xf') : '');
});
