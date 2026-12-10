# Tinmother Changelog

Tinmother was called Myrddin until 0.8.0; the older entries keep that name.

### Tinmother 0.10.4
- Pasting from Google Docs, Word or a web page keeps your paragraphs. Each
  paragraph gets a blank line after it, so it stays a paragraph in every
  output (the preview, Classic, Forum BBCode, AO3 and Fiction.live). Empty
  lines you typed between paragraphs aren't doubled, and Shift+Enter line
  breaks stay single.
- The paste also keeps bold, italics, underline, strikethrough, links, lists,
  headings and centred lines, as the same BBCode the toolbar writes. Colours,
  fonts and sizes are left out, so the text matches the rest of the thread.

### Tinmother 0.10.3
- The Forum BBCode reads better on phones. The Sidebar layout's member column
  is narrower (a smaller avatar, and icons in place of "Joined:", "Posts:" and
  "Reputation:"), so the post gets more room. Reactions stay with their counts,
  and page buttons no longer split in two when the pager wraps.
- If most of your readers are on phones, pick **Stacked**: the member goes in
  a bar above the post, and the post gets the full width.

### Tinmother 0.10.2
- The Forum BBCode output (SpaceBattles, Sufficient Velocity, Questionable
  Questing) looks like a real forum, checked against SpaceBattles' own preview:
  a banner and nav bar, a thread line with views and replies, a member column of
  the same width on every post with the avatar at the top, join dates, post
  counts and reputation, the date and post number over each post, reactions,
  and Reply / Quote / Report buttons with the forum's own icons.
- A post on these forums can hold at most 10 pictures. When there would be more,
  the avatars become coloured letters, so the post isn't turned away.
- A typed @Name no longer becomes a real mention that notifies someone with
  that name. Tinmother's own fake mention button was already safe.

### Tinmother 0.10.1
- Fix capital "S" showing as "_" in the AO3 forum look's header and avatars.
- The banner has no tagline unless you type one. The made-up "Brockton Bay
  Community Network" line is gone, from saved interludes too.
  Paste both the work skin and the chapter text again to get the fix.

### Tinmother 0.10.0
- The AO3 and Fiction.live outputs look like a real forum: a banner with the
  Brockton Bay skyline, a nav bar with an inbox badge, a search box, thread
  views and replies, a pager by the title, round avatars, join dates, post
  counts, reputation, reactions, Reply / Quote / Report buttons, and file names
  under pictures. All eight themes have their own skyline.
- Tinmother fills in the stats and reactions and keeps them the same every
  time. Type your own under a member, thread or post, or turn them all off with
  **Stats and Reactions**. There are settings for the **Tagline** and for the
  **Notifications** numbers on the envelope and the bell too.
- **On AO3, paste both the work skin and the chapter text again.** Chapters and
  skins from before this version don't mix with the new ones. With the
  creator's style hidden, the chapter is still exactly Classic PHO.
- The AO3 skin can draw accented letters and more punctuation.
- Fix the Fiction.live output losing its font, text size and border, and its
  lists losing their bullets.

### Tinmother 0.9.0
- New output format: **Fiction.live**. One paste into the chapter editor's
  Source view, with the forum look built in, real avatar images and the
  usual themes. **Thread Pages** chooses between page buttons (one page at a
  time, using fiction.live's scripting) and every page at once.
- Tested on fiction.live: both versions went through its editor and were
  stored with their styles intact.

### Tinmother 0.8.0
- Myrddin is now Tinmother, at https://manomarsqq.github.io/Tinmother/.
  Interludes saved in your browser carry over.

### Myrddin 0.7.1
- Fake mention button on the post toolbar: pick someone from the interlude or
  type a name. It looks like an @mention on the forum and on AO3, and
  notifies nobody.

### Myrddin 0.7.0
- Profile pictures: paste an image link under any member's tags. Forum BBCode
  uses it as the avatar. On AO3 the work skin draws it over the member's letter
  avatar, so it disappears when readers hide the creator's style and in AO3
  downloads. The app warns when AO3 won't accept a link.
- Post text now also saves a moment after you stop typing, not only when you
  click out of the box.
- Fix the AO3 preview sometimes missing an edit until the next one.

### Myrddin 0.6.0
- Formatting toolbar on every post, like the XenForo editor on SpaceBattles,
  Sufficient Velocity and Questionable Questing: bold, italic, underline,
  strikethrough, sub/superscript, text colour (the forum palette or a custom
  colour), font, size, links and fake links, images, YouTube videos,
  alignment, lists, indents, quotes, spoilers, inline spoilers, code, headings,
  tables, horizontal lines and remove formatting. Ctrl+B/I/U and undo work.
- Fake links (`[URL=#]`) look like links and go nowhere, on the forum, in the
  previews and on AO3.
- The Classic PHO preview shows post formatting the way the forum does instead
  of raw tags.
- AO3 output keeps text colours and fonts, as work skin classes. Copy the work
  skin into AO3 again.

### Myrddin 0.5.2
- AO3 Forum output with *Hide Creator's Style* on now matches Classic PHO line
  for line. AO3 was wrapping each line held in a `<div>` in its own paragraph,
  which spread the transcript out with gaps. The chapter HTML is now Classic's
  own markup (paragraphs and `<br />` line breaks), and replies are indented
  with a `<dd>` instead of a blockquote, which AO3 drew with a grey line.
- The forum look on AO3 is fixed too: the post number sits on the right
  instead of running into the date, and long usernames wrap inside the user
  column.
- Copy the new work skin into AO3 again, and paste the chapter text again.

### Myrddin 0.5.1
- Fix AO3 refusing to save the work skin ("There don't seem to be any rules
  for .fm-g-lp:before"). AO3's CSS parser reads a lone "(" as the start of a
  url(), so brackets and a few other characters in the skin are now written as
  CSS escapes. Copy the work skin again and save it.

### Myrddin 0.5.0
- Private message conversations: **Add Private Message** under the threads.
  A conversation has a subject, a first message and replies, each with its own
  sender and date. Classic PHO prints "♦ Private Message from …" (or "to …"
  when the interlude user wrote first) with one line per message. Forum BBCode
  and AO3 show it as an inbox conversation: subject, who started it, the
  participants, and the messages in one block with no pages.
- AO3 Forum output is now the Classic PHO transcript underneath. With *Hide
  Creator's Style* on, or in AO3's downloads, it reads exactly like Classic
  PHO; the work skin turns it into the forum. Paste the new work skin into AO3
  again. On AO3, avatars are always coloured letters, dates use the Classic
  format ("Apr 3rd 2011"), and the "Discussion in … started by …" line is gone.
- The AO3 preview has a **Hide creator's style** button.
- Classic PHO's "End of Page." list now includes the last page when you're on
  the page before it (it used to stop one short).

### Myrddin 0.4.0
- Forum BBCode reworked after a test post on a live XenForo forum: a shaded
  header bar on every post, image avatars, thread titles as `[HEADING]`, a
  rule between threads, plain usernames (red for staff, struck grey for
  banned), muted user titles and bigger page buttons.
- New Avatars setting: Initials, Identicon, Cartoon (DiceBear images) or Text.
- Four new themes: Blackened Green, Ocean, Violet and Crimson. The work skin
  and the forum preview now share one theme list.
- The forum preview now matches XenForo: full-width tables, centred header
  cells, vertically centred cells.
- Dark mode for the editor, with a toggle in the navbar.

### Myrddin 0.3.0
- New per-interlude **Output Format** setting: Classic PHO, Forum BBCode, AO3 Forum.
- Forum BBCode: XenForo 2 (SpaceBattles / SV / QQ) BBCode laid out as a forum
  thread, with table-based posts, avatars, user banners, post numbers, page
  navigation, and Sidebar or Stacked layout.
- AO3 Forum: chapter HTML plus a generated work skin (Midnight, Graphite, Ember
  and Daylight themes) that renders the interlude as a XenForo-style forum on
  AO3. It wraps to a mobile layout without media queries.
- BBCode in post bodies is rendered in the Forum and AO3 previews and in the
  AO3 output.
- Configurable forum name. Copy buttons for the output.
- Node unit tests for the formatters (`npm run test:formats`).
- `scripts/build-legacy.sh` builds the 2015 toolchain on modern machines, and a
  GitHub Actions workflow builds every push and deploys `master` to GitHub Pages.

### Mryddin 0.2.0
- Move the Output/Preview selector into the nav bar, so that they are more accessible.
- Add a select all button in the navbar to select everything in the output.
- Move the Preview panel toggle out of the collapse so that it's still visible on mobile devices.

### Myrddin 0.1.1
- Fixes a bug where clicking on the clear icon causes the search suggestion box
  to be removed.
- Implemented colored tags.

### Myrddin 0.1.0
- Contains 72 default users from Worm canon.
- Contains 20 default tags.
- Search users by user name and tags.
- Add/Remove new tags to users globally
- Output/Preview basic layout of the interlude.
- Automatically saves onto the local device as you edit.
- Support multiple threads.
- Reorder posts by drag and drop.
- Post date based on previous posts.
- Support multiple pages.
- End page constrained with the start page and the number of posts in the thread.
