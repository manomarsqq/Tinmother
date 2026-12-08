# Tinmother

A PHO interlude generating wizard written with Ember.js!

[Check it out!](https://manomarsqq.github.io/Tinmother/)

Tinmother is a fork of [Myrddin](https://github.com/ujamer/myrddin) by ujamer, which it
was called until version 0.8.0.

###Features:
- Contains 72 default users from Worm canon.
- Contains 20 default tags.
- Search users by user name and tags.
- Add/Remove new tags to users globally
- Output/Preview basic layout of the interlude.
- Automatically saves onto the local device as you edit.
- Support multiple threads.
- Private message conversations (**Add Private Message**). They sit in the
  same list as threads, so they come out in the order you add them: a
  "♦ Private Message from …" block in Classic PHO and in AO3 with the skin
  hidden, an inbox conversation in Forum BBCode and styled AO3.
- Reorder posts by drag and drop.
- Post date based on previous posts.
- Support multiple pages.
- End page constrained with the start page and the number of posts in the thread.
- Colorize unique tags.
- Select the output text with one click for easy copying.
- Dark mode for the editor: the moon/sun button in the navbar. It follows your
  system setting until you pick one.
- Three output formats per interlude (see below): Classic PHO BBCode, Forum
  BBCode for SpaceBattles / Sufficient Velocity / Questionable Questing, and an
  AO3 forum layout (HTML + work skin).

###Output formats
Pick one under **Output Format** in the interlude's settings panel.

**Classic PHO.** The original plain BBCode layout.

**Forum BBCode (SB / SV / QQ).** XenForo 2 BBCode that lays the thread out like
a real forum. It uses only tags XenForo 2.2+ ships with (`TABLE`, `HEADING`,
`HR`, `IMG`, `SIZE`, `COLOR`, `ICODE`, `SPOILER`, `CENTER`, `LEFT`, `RIGHT`),
checked with a test post on a live XenForo forum:
- A forum header box with the welcome notice, and the "You are viewing" list
  folded into a spoiler.
- Breadcrumbs, the thread title as a real heading, and "Discussion in '…'
  started by …". Threads are separated by a rule.
- Page navigation with the page numbers as `[ICODE]` buttons.
- One table per page, so every post on that page lines up. Each post gets a
  shaded header bar.
  - *Sidebar*: the bar shows the date and post number. The avatar, username,
    Original Poster badge and user titles sit in a left column.
  - *Stacked*: the bar shows the avatar, username and titles, with the date and
    post number above the post. XenForo centres table cells vertically, so the
    sidebar column floats on long posts. Stacked avoids that and reads better
    on phones.
- Avatars: *Initials* (a coloured letter square like XenForo's defaults),
  *Identicon* or *Cartoon*. These are images from [DiceBear](https://www.dicebear.com/)
  and the same for a username every time. *Text* uses a big coloured letter
  and loads nothing.
- Usernames use the forum's normal colour, except staff (red) and banned users
  (grey, struck through). User titles are muted; Moderator, Verified and Banned
  titles keep their colours.

Switch the forum's post editor to BB code mode (the `[ ]` button) before
pasting. BBCode can't change the forum's own colours, so the theme setting only
changes the in-app preview. The preview is an approximation.

**AO3 Forum.** Makes the chapter look like a XenForo forum on AO3:
1. Copy the **work skin** into AO3 › Dashboard › Skins › My Work Skins › Create
   Work Skin. You only need one per theme.
2. On the work's edit page, choose that skin under *Associations › Select Work
   Skin*.
3. Switch the chapter text box to **HTML** and paste the **chapter text**.

You get a banner with a skyline, a nav bar, breadcrumbs, page navigation,
avatars, member stats, reactions, staff/verified/banned banners, quotes,
spoilers, lists and code blocks (see *Forum details* below).
There are eight themes: Midnight, Graphite, Blackened Green, Ocean, Violet,
Crimson, Ember and Daylight. Each post has a narrow user column on the left,
on phones too (AO3 skins can't use media queries or grid).

With *Hide Creator's Style* turned on, and in AO3's downloads (which leave work
skins out), the chapter is Classic PHO. The chapter HTML is Classic's own
markup (the same paragraphs, `<br />` line breaks, bold and underline), and the
work skin rebuilds the forum from it:
- AO3 rewrites chapter HTML when you save it: text sitting straight in a
  `<div>` gets its own paragraph, which adds gaps Classic doesn't have. So
  every line is inside a `<p>` and AO3 has nothing to change.
- Classic-only text ("Posted On", "►", the brackets around user titles,
  "End of Page.") and its line breaks sit in `fm-x` spans and `fm-br` breaks
  that the skin hides.
- Classic indents the replies; on AO3 each reply is a `<dd>`, the one indent
  AO3 gives without a line beside it. It indents 3em (about 45px) where the
  Classic preview indents 30px, and that's the only visible difference.
- Forum-only text comes from the skin's `::before` rules, so it isn't there
  without the skin. AO3 only allows a fixed quoted string in `content`, so
  per-user text (avatar letters, post numbers, the forum name in the logo) is
  spelled out with empty spans, one class per character. One skin works for
  every interlude.
- AO3 avatars are always coloured letters. Image avatars would show up with
  the skin hidden, and AO3 skins can't load DiceBear's URLs.
- Private messages leave out per-message dates and user titles, which Classic
  doesn't print for them either.

The preview's **Hide creator's style** button shows what those readers see.

**Fiction.live.** HTML for a fiction.live chapter: in the chapter editor,
switch to **Source** view and paste it. The forum look is written into each
element's own style, so there's no skin to set up, and avatars and profile
pictures load as normal images. Under **Thread Pages**:
- **Page buttons** shows one page of a long thread at a time, with page
  buttons made from fiction.live's scripting ("Kascode"). Turn on Scripting in
  the story's settings. As the author you always see the raw `{…}` code;
  readers see the buttons, so check it in a private window.
- **All pages** shows every page one after another and needs no scripting.

Fiction.live's editor rewrites pasted styles, so the output avoids what it
breaks: lines down one side of a box are inset box-shadows (a one-sided border
makes it drop the whole style), text wrapping uses `overflow-wrap` (it turns
`word-wrap` into code), and spoilers use fiction.live's own `<spoiler>`
(it drops `<summary>`).

### Forum details
The AO3 and Fiction.live outputs show join dates, post counts, reputation, views,
replies and reactions. Anything left blank is worked out from the member's or
thread's name, so it's the same every time and in every chapter. Type your own
under a member, thread or post. Reactions are emoji with optional numbers
(`❤️ 12.4k 👀 3.1k`); an emoji without a number gets one, and `none` shows none.
**Stats and Reactions › Hide** turns all of it off.

**Notifications** sets the red numbers on the envelope and the bell. Left blank,
the envelope counts the interlude's private message conversations (or gets a
small number if there are none) and the bell has no number. `0` removes one.

The banner, emblem and icons are in `public/forum/v1/`, drawn by
`scripts/make-forum-art.py`. Work skins and chapters link to them on this
site, so **never rename or delete a published file there**; put new versions in
`v2/`. `Brocfile.js` keeps the build from adding fingerprints to their names.

### Profile pictures

Under each member's tags there's a **profile picture link**. Paste a link to an
image and that member uses it as their avatar:
- **Forum BBCode** shows it in place of the generated avatar. Any image link
  works.
- **AO3** draws it from the work skin, over the member's coloured letter. When a
  reader hides the creator's style, and in every AO3 download, there's no work
  skin, so the picture disappears and the letter shows. The link itself is
  never in the chapter text. AO3 only loads skin images from plain links
  ending in `.jpg`, `.jpeg`, `.png` or `.gif`, with nothing after them (no
  `?…`), on an ordinary domain. The app says when a link won't work on AO3.
  Since the skin carries the pictures, give each work with pictures its own
  skin, and paste it again after changing one.

### Formatting posts

Every post box has a toolbar like the editor on SpaceBattles, Sufficient
Velocity and Questionable Questing (XenForo). It writes the same BBCode those
forums use, so you can also type the tags yourself:
- Bold, italic, underline, strikethrough, subscript, superscript (Ctrl+B,
  Ctrl+I and Ctrl+U work too, and Ctrl+Z undoes a button)
- Text colour from the forum editor's palette, or any custom colour
- Font (the forum editor's eight) and text size 1–7
- Links, and **fake links**: they look like links and go nowhere
  (`[URL=#]`, which XenForo turns into a link to the top of the page)
- **Fake mentions**: pick someone from the interlude or type any name. It
  writes `[URL=#]@Name[/URL]`, which looks like an @mention but notifies
  nobody. A real mention, or a plain `@Name` (XenForo links that when you
  post), would notify a real member with that name.
- Images, YouTube videos, alignment, bulleted and numbered lists, indents
- Quotes with a name, spoilers with a title, inline spoilers, code blocks,
  inline code, headings, tables and horizontal lines
- Remove formatting from the selection

Classic PHO and Forum BBCode keep the BBCode as typed, and their previews show
it the way the forum does. The AO3 output turns it into HTML. AO3 drops inline
styles, so colours and fonts become work skin classes: every palette colour has
its own, and any other colour uses the nearest of 216 more. With *Hide
Creator's Style* on, AO3 can't show colours or fonts at all, so that text shows
in the normal colour and font there.

###TODOs:
- BUGFIXES.
- Add a back to the top button on all posts to go to the head post.
- Add a link on the Responding user to scroll the output/preview to that post.
- Add a BBcode parser on the post content body in the Classic preview section
  (the Forum and AO3 formats already have one).
- Add a basic editor in the post content editor without impacting performance.
- Add Auto-resizing on the post content box.
- Make the post contents collapsible to make drag and drop more useful.
- Fix Current post date after reordering.
- Fix Later posts' dates after changing it in an earlier post.
- Support private messages.
- Performance tuning.
- Manage tags by documents.
- Add users and tags management page?
- Add acceptance and unit tests.
- Import/Export from gdrive/file so that edits on one device can be accessed from another. (Maaaaybe?)

###Building and deploying (2026)
The app is built with ember-cli 0.2.x, which doesn't run on modern Node.
`scripts/build-legacy.sh` handles that. It installs the 2016 package tree with
a modern npm, swaps in 2015 releases of the plugins that broke later, restores
the nested layout two addons expect, pins jQuery to 1.11.3 for Ember 1.12, and
then builds with Node 4.

**Automatic:** `.github/workflows/deploy.yml` runs the formatter tests and the
build on every push and pull request. A push to `master` also publishes `dist/`
to the `gh-pages` branch. For the site to go live, turn on GitHub Pages once
under *Settings › Pages* with the source set to *Deploy from a branch*,
`gh-pages`, `/ (root)`.

**By hand** (Linux, macOS or Git Bash on Windows), with a modern Node on `PATH`
and a portable [Node 4.9.1](https://nodejs.org/dist/v4.9.1/):

    NODE4=/path/to/node-v4.9.1/bin/node bash scripts/build-legacy.sh production

Use `development` instead of `production` for an unminified build. The output
goes to `dist/`.

The forum/AO3 formatters (`app/utils/`) don't depend on Ember. You can test
them on any modern Node with `npm run test:formats`.
