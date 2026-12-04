# RPMail product checklist

Running list for building hosted RPMail (inside RP Intelligence) to the standard of a mail program a company would
pay for. Source of the list: `~/rps-inbox/PRODUCT-BUILD-PROMPT.md` (Trae, 2026-11-20).

**It is not for sale (Trae, 2026-11-23: "Im not selling it - I just wanted it made like I was so it was solid and had
all the bells and whistles - this is just an internal mail program").** Everything that exists only to sell it to
other companies is marked **Not needed** below. Do not build sign-up, plans, Stripe, a public page or customer legal pages.

Marks: **Done** = built and on the live site. **Partly** = some of it works, the note says what is missing.
**Missing** = not built. **Waiting on Trae** = cannot move without a decision, money, or a sign-in only he has.
**Not needed** = only mattered for selling it; dropped on Trae's word (2026-11-23). **Set aside** = not worth it for
an internal program as things stand; the note says what would bring it back.

Last audit: 2026-11-20, against `main` at `aa49e8f` (PR #173). Live database at that time: 0 people with RPMail
on, 0 mailboxes connected, 1 company. A real-mailbox pass was done later the same day (see "Tested on a real mailbox" below); items it did not reach are listed there.

## Build order

| Stage | What ships | State |
|---|---|---|
| 1 | Dashboard and list basics: right-click menu on mailbox boxes, hide / put back / reorder boxes, Done list with restore, star, select many, keyboard shortcuts + help sheet, print | shipped 2026-11-20, tried on real mail |
| 2 | Writing mail: attach files (button, drag-drop, paste picture), drafts saved automatically, undo send, From picker on every message, address book fill-in, templates | shipped 2026-11-20, tried on real mail. Formatting, address groups and schedule send moved to later stages |
| 3 | Organizing: labels (create, rename, delete, move), block sender, empty Trash, snooze / remind me, rules, date and sender filters, download all as zip | shipped 2026-11-23, checked by automated tests only (no test mailbox at the time). Parked for Trae: empty Trash and out-of-office, which both need a wider Google permission |
| 4 | Mail keeps syncing with nobody watching (scheduled sync, catch-up, alert when a mailbox fails over an hour) + browser / phone / text notifications with quiet hours | shipped 2026-11-20. Push proven on Trae's iPhone 2026-11-23 (test notification seen); a real new-mail notification has not been seen yet; text messages wait on Trae (paid service); schedule send not built |
| 5 | One Settings area (profile, mailboxes, signatures, notifications, rules, appearance, defaults) and company admin (read / send / delete per person, blocked-content rule, activity log with export) | shipped 2026-11-23. The owner page was looked at on the live site; the rest by automated tests only. Writing with formatting (bold, italic, underline, lists, links) added the same day: the message box was tried in a browser on a stand-alone page, the send path by automated tests; not yet sent through a real mailbox |
| 6 | Automated tests + a check that runs before anything goes live; "one company cannot see another" proven by tests | shipped 2026-11-20 (done ahead of stages 3 to 5, because there was no test mailbox). 50 tests |
| 7 | Selling it: companies as separate customers, sign-up, trial, Stripe plans and seats, billing page, plan limits, public page, owner view | **Not needed** (Trae, 2026-11-23: internal only). A short how-to for staff is kept on the list under "What is left" |
| 8 | More providers: Microsoft 365 / Outlook, then any mailbox by IMAP + SMTP | **Proton done** (2026-11-24): Work Proton and Personal Proton come through a helper on the Mac Studio (Proton Bridge): reading, mark read, star, archive, Spam, Trash with Undo, labels, drafts and send. Outlook stays set aside: every staff mailbox is Gmail |
| 9 | Trust: two-step sign-in, session list, export my data, delete my account, error tracking, uptime checks, tested restore, Google verification package | **Mostly not needed** for an internal program (see "Trust, safety and reliability"). Kept: two-step sign-in is worth a look, since staff mail now sits behind the RP Intelligence password |

## What is left (internal program, 2026-11-23)

Nothing here needs money. In rough order of how much a person would notice:

1. A pass on real mail for stages 3 and 5, formatting and the conversation view (needs a mailbox connected; ask Trae before reconnecting the test one). Until then the screens can be looked at with made-up mail: `node scripts/rpmail-tryout/build.mjs`.
7. Out-of-office: needs one more Google permission, so each person presses Sign in again once. Empty Trash stays set aside (it needs full-mailbox permission, and Gmail empties Trash itself after 30 days).
9. Two-step sign-in for RP Intelligence (the whole site, not only RPMail).

Mail window (2026-11-25, Trae: "a separate window open for mail so it does not have to keep loading", "look more like this screenshot"):
the RPMail menu entry opens /mail in a window of its own (named "rpmail"; pressing it again only brings that window forward,
so it never reloads). In that window the navy menu holds New message, Dashboard and every mailbox with its folder tree
(Inbox, Needs you, the labels / Proton folders with unread / total, Sent, Drafts, Scheduled, Snoozed, Filed, All mail).
Dashboard blocks are laid out like Trae's own RPMail (status dot, read-only tag, Unread / Need you / In inbox, Newest ·
synced) and every block, mailbox or not, can be dragged to a new place or closed. Same graph paper and colors as the app,
light and dark. Looked at on the try-out page; the live window was opened in Chrome after it went out.

Done from this list: conversation view, pictures inside the text, signatures and templates that keep their formatting, the rough edges, reopening Gmail drafts, the staff how-to (2026-11-23). Schedule send (2026-11-24, Trae: "Yes, build it"). Still plain: a picture (a logo) in a signature.

Proton (2026-11-24): reads since the morning; changes and sending added the same day. What only works while the Mac Studio is on
and Proton Bridge is open: all of it. Not built for Proton: renaming or deleting a Proton *folder* from RPMail (labels can be), and
searching a Proton mailbox uses Proton's own whole-message search through Bridge (several words are looked for as one phrase). A sent draft and the old copy of a re-saved draft go to
Proton's Trash (RPMail never deletes for good).

## Accounts and sign-in

| Item | State | Note |
|---|---|---|
| Connect a mailbox from the screen | Done | "Sign in with Google" per mailbox. |
| Disconnect from the screen | Done | "Sign out" on the mailbox and in its right-click menu. Own mailbox: the person. Shared mailbox: an owner. |
| Reconnect | Done | "Sign in again" on the mailbox header and in the right-click menu. |
| Right-click menu on each dashboard box (Open, Check for new mail, Sign out, Sign in, Sign in again, Hide) | Done | Also on the mailbox names at the left, and a three-dot button on each box for phones. Plus Move earlier / Move later. |
| More than one mailbox per person | Partly | One own mailbox + any number of shared ones. A second personal mailbox is not possible yet. |
| "Which address am I sending from" picker | Done | On every new message, reply and forward. A reply sent from a different mailbox than the one the mail is in still threads for the other side. |
| Gmail and Google Workspace | Partly | Gmail works. A Workspace address (not @gmail.com) is refused by the address check. |
| Microsoft 365 / Outlook | Set aside | Every staff mailbox is Gmail. |
| Any mailbox by IMAP + SMTP with an app password | Set aside | Same. It would also mean storing mailbox passwords. |
| Clear message when a sign-in expires, with a one-click fix | Partly | A yellow bar on the mailbox says mail is not arriving, with a Sign in again button. Not yet seen against a really expired Google sign-in. |
| Shared mailboxes: who can read | Done | Ticked per person by an owner. Tech and shop logins only get mailboxes marked "the crew reads this". |
| Shared mailboxes: who can send, who can delete | Done | Per person, per shared mailbox (see Company admin). |
| Visible record of who did what | Done | The activity log (see Company admin). |

## Everyday email

| Item | State | Note |
|---|---|---|
| Conversation view | Done | The reader shows the whole conversation stacked, oldest first. The message that was picked is open, along with up to three others still unread; the rest are one line each (who, when, first words) and open when pressed. Long conversations show the newest eight with "Show N earlier messages"; "Open all" opens everything. Reply, Reply all, Forward and Print are on each message; Archive, Delete, Label, Snooze and the rest act on the whole conversation. Under a reply, the mail it was answering is folded away ("Show the quoted mail"). The conversation is read live from Gmail, so mail older than 90 days is in it. Tried in a browser with made-up mail; not on a real mailbox. |
| Search across all mail | Done | **Search every mailbox** (top of the page and the mail window, press /): every mailbox at once; each result names its mailbox and where it is (Inbox, Sent or its folder). Since 2026-11-30 both search boxes use each mailbox's own search (Gmail, or Proton through the Mac helper), up to 500 messages per mailbox, so the results are the ones Gmail gives; found mail RPMail did not hold yet is brought in over a few rounds while the list fills in. A mailbox that does not answer is named and falls back to what RPMail has saved. The box inside a mailbox searches the whole of that mailbox and switches to All; the folder chips and filters then narrow what Gmail found (2026-11-25 after the Proton/RPS Anthropic email; 2026-11-30 after "stafford" and "40037" found nothing while Gmail found plenty). |
| Filter: unread, attachment | Done | |
| Filter: sender, date, label / folder | Missing | Stage 3. |
| Write with formatting (bold, lists, links) | Done | A bar over the message box: bold, italic, underline, bulleted list, numbered list, link, remove formatting (Ctrl or Cmd + B / I / U / K too). A formatted message goes out with an HTML copy and a plain copy; one with no formatting goes as plain text as before. Pasting from Word, Docs or a web page keeps bold, italic, lists and links and drops everything else. Signatures and templates keep their formatting too (written with the same bar; a picture cannot go in either). The quoted original under a reply is its words only. Not built: font, size, colour. |
| Attach files by button | Done | Up to 15 files, 20 MB in all. They wait in private storage under the person's own id and are deleted on Send or Save. |
| Drag-and-drop files, paste images | Done | Files dragged onto the message box are attached. A pasted picture, or one chosen with the Picture button, goes inside the text where the cursor is (PNG, JPEG, GIF, WebP; a large photo is scaled down to 1600 across first; up to 20 in one message, counted toward the 20 MB). Any other pasted file is attached. |
| Drafts saved automatically | Partly | What is typed (and what is attached) is kept in that browser and comes back when the same message is opened again. It does not follow the person to another device, but a draft saved to Gmail Drafts (from RPMail or from Gmail) can be reopened from the Drafts tab of the mailbox, finished, and sent or saved again in place. |
| Undo send | Done | After the confirm step a bar counts down with Undo and Send now. The person picks none / 5 / 10 / 20 / 30 seconds. The tab must stay open for those seconds (the browser warns if it is closed). |
| Schedule send | Done | Schedule in the message box: Tomorrow morning / afternoon, Monday morning, or any day and time, then a confirm with the time in it. Every send check runs then; the message waits in Drafts in that mailbox (its words and files stay in the mailbox, not in RP Intelligence) and the every-minute job sends it, after checking again: the person still has RPMail and the mailbox, may send from it, the draft is still there, and the pricing and blocked-content rules pass on what is in it now. Scheduled tab per mailbox: Send now, Edit, Stop it; a scheduled draft says so in Drafts. Never sent twice: a send that started and was not heard from is marked not sent ("look in Sent"). Mac Studio off (Proton) or Gmail busy: tried each minute for two hours, then not sent and the person told (bell, phone, email). Automated tests only; not yet seen going out on a real mailbox. |
| Reply, reply all | Done | |
| Forward with attachments | Done | Up to 20 MB. |
| Address book fill-in as you type, from mail history | Done | To and Cc offer people from the person's own mailboxes; people they have written to come first. |
| Address book groups | Done | Settings, Address groups. Typing a group's name in To or Cc offers it; picking it adds everyone in it. Each person's own. |
| Signature per mailbox | Done | Per person per mailbox. Plain text. |
| Canned replies / templates | Done | Save as template, Insert a template, Manage templates, in the message box. Each person's own. |
| Out-of-office replies | Parked | Needs Trae's say-so. RPMail must never send mail by itself, so this has to be Gmail's own vacation responder, and switching that on from RPMail needs one more Google permission on the sign-in screen. |
| Labels / folders: create, rename, delete, move, drag mail in | Done | Gmail's own labels, so they show in Gmail too. Label button in a message (tick on or off, Move here, New label), a Labels row over the list (click to filter, drag a conversation onto one to move it), Add label / Move to for a selection, and Labels and blocked for rename and delete. On a shared mailbox only an owner renames or deletes. Automated tests only: not yet seen on a real mailbox. |
| Archive, Spam, Delete to Trash, with Undo | Done | |
| Block sender | Done | Block sender button in a message and in the right-click menu, and a Blocked senders list with Unblock. New mail from a blocked sender goes straight to Gmail's Trash (kept 30 days). On a shared mailbox only an owner can block. Automated tests only. |
| Empty Trash | Parked | Needs Trae's say-so. The Google permission RPMail asks for cannot delete anything for good, on purpose; emptying Trash would need Google's widest mail permission and its hardest review. Gmail empties Trash by itself after 30 days. |
| Rules (from X goes to Y, auto-label, auto-archive, never-notify) | Done | Labels and rules, then Rules for new mail: match who it is from, who it is to, or words in the subject; then label it, skip the inbox, mark it read, star it, never notify, or send it to Trash. Make a rule in a message starts one for that sender. Rules act on mail as it arrives (within about 5 minutes), never on mail already here. Owner-only on a shared mailbox. Automated tests only. |
| Snooze and remind-me | Done | Snooze takes a conversation off the person's own Inbox and Needs you until a time they pick, then it comes back with a notification. Remind me hides nothing and tells them at the time, but only if nobody has replied. Each is the person's own: Gmail and other people's lists do not change. Snoozed filter, right-click, and the z key. Automated tests only. |
| Pin and star | Partly | Star: done (it is Gmail's own star, plus a Starred filter). Pin: not built. |
| Mark read / unread | Done | |
| Select many and act on all | Done | Tick boxes in each mailbox list: archive, delete, mark read / unread, Done; 40 at a time, with Undo for archive and delete. |
| Print a message | Done | Print button in the message, or press p. |
| Download attachments | Done | |
| Preview PDFs and images | Partly | They open in a new tab; no preview inside the page. |
| Download all as a zip | Done | Shows when a message has two or more attachments. Packed in the browser from the same files the person can already open. Automated tests only. Untested worry: a single attachment over about 4 MB may not open on the live site (hosting limit on one response); check when a test mailbox is back. |
| Keyboard shortcuts with a help sheet | Done | Press ? or the Shortcuts button. |
| Right-click menus everywhere | Partly | Messages (open, reply, forward, Done, My Plate, read, star, archive, spam, delete) and mailboxes. Not yet on attachments, My Plate rows or labels. |
| Unread is bold everywhere | Done | Lists, dashboard boxes, sidebar, summary, reader subject. |

## What makes RPMail different

| Item | State | Note |
|---|---|---|
| Dashboard with a box per mailbox | Done | |
| Boxes can be closed, put back and reordered | Partly | Mailbox boxes: yes (right-click: Hide, Move earlier / later; closed boxes listed at the bottom with "put back"). The My Plate / Your jobs / Needs you / Daily summary boxes cannot be closed or moved yet, and there is no drag to reorder. |
| Needs You list | Done | |
| Daily Summary | Done | Made by the scheduled check shortly after 6 AM Eastern, whether or not RPMail is open. |
| Done buttons with Undo | Done | |
| See and restore Done items | Done | "Done" section on the dashboard: Show what I marked Done, Put back. |
| "Your jobs" incl. waiting-on-a-reply even if someone else opened it | Done | |
| My Plate beside the mail, Add to My Plate, mark done | Done | |
| Site, job, PO numbers as tags | Partly | Site and PO: yes. Work order numbers: not picked out. |
| Notifications: browser, phone push, text | Partly | Browser and phone push: built on RP Intelligence's existing push, sent by the 5-minute check. Proven on Trae's iPhone on 2026-11-23 with the test button; a real new-mail notification has not been seen yet. The Notifications box has a Send a test notification button and a Nothing appeared? troubleshooter. Text messages: waiting on Trae (needs a paid texting service). |
| Notification settings, quiet hours, per-mailbox on/off | Done | Notifications button in RPMail: on/off, what sets one off (asks for something / any person / everything), quiet hours (Eastern only for now), which mailboxes, and switching push on for this device. Off by default. |

## Settings a customer expects

| Item | State | Note |
|---|---|---|
| One Settings area for a normal user | Done | Settings button at the top of RPMail (`/rpmail/settings`): name on outgoing mail, mailboxes with a signature each and the default one to send from, time to undo a send, start page, list density, time zone, notifications, address groups, and turning RPMail off. Automated tests cover what is saved; the page itself has not been seen with a mailbox. |
| Profile, appearance (light / dark / text size / density), default send address, undo-send delay, time zone, start page | Partly | Done: name on mail, list density, default send address, undo delay, time zone (seven US zones; used for quiet hours, date filters, the date in quoted replies and the 6 AM summary), start page. Light and dark are RP Intelligence's own switch. Not built: a text-size setting (the browser's zoom does it). |
| Everything that can be turned on can be turned off from the screen | Done | RPMail itself, each mailbox sign-in, notifications, rules (each has an On switch), blocked senders, snoozes and reminders, company rules. |

## Company admin

| Item | State | Note |
|---|---|---|
| Invite, remove people, set roles | Done | RP Intelligence's own Users page (not RPMail-specific). |
| Turn RPMail on / off per person | Done | |
| Assign shared mailboxes | Done | |
| Company-wide "blocked content" rule | Done | Settings, RPMail, Blocked content. The pricing rule stays built in and cannot be switched off. An owner adds rules of their own: a name, words or phrases, and whether it covers mailboxes the crew reads or all mail sent from RPMail. Checked against the subject, the message, quoted mail and attachment names. A refused send is written to the activity log. |
| Activity log (sign-ins, sends, deletes, access changes) with export | Done | Settings, RPMail, Activity: mailbox sign-ins and sign-outs, sends, drafts, deletes, blocked sends, access changes, RPMail on or off, rule and label changes. Filter by kind and person; Download as a spreadsheet (CSV). Subject lines and addresses only, never message text. Kept about 13 months. Signing in to RP Intelligence itself is not in it (that is the site's own sign-in, not RPMail's). |
| What each person may do in a shared mailbox (read / send / delete) | Done | Settings, RPMail, People: each shared mailbox is No access, Read only, Read and send, or Read, send, delete, per person. Enforced on the server and the buttons a person may not use are hidden. An owner, and a person in their own mailbox, always have everything. |

## Selling it as a subscription

**Not needed: RPMail is an internal program (Trae, 2026-11-23).** Kept here so nobody builds it by mistake.

| Item | State | Note |
|---|---|---|
| Companies as separate customers, proven by tests | Done (as far as it matters) | The tests still prove one person cannot reach another's mailbox and one company cannot reach another's. Sign-up for a second company is not needed. |
| Sign-up, free trial, plans per person, seats, cancel, receipts, failed payments, billing page (Stripe) | Not needed | |
| Plan limits with friendly messages | Not needed | |
| Public product page with prices, sign-up | Not needed | |
| Terms of service | Not needed | |
| Privacy policy | Done | The page at /privacy is written for our own staff use, which is what this is. |
| Help center with how-to guides | Done | Technical Help > Using RPMail (`/help/rpmail`), ten short parts in the words the screens use; also a Help button at the top of RPMail. |
| First-run walkthrough | Partly | There is a "Turn on RPMail" screen and a connect screen; no guided tour after that. The staff guide covers it. |
| Owner view: customers, plans, revenue, mailboxes, errors | Not needed | Settings, RPMail already shows people, mailboxes and the activity log. |

## Trust, safety and reliability

| Item | State | Note |
|---|---|---|
| Sign-in tokens stored encrypted, never logged | Done | Supabase Vault; only the server can read them; errors never print them. |
| Optional two-step sign-in | Missing | Worth doing for the whole site: staff mail sits behind the RP Intelligence password. On the "What is left" list. |
| Session list with "sign out everywhere" | Set aside | An owner can already disable a person in Settings, Users, which signs them out. |
| Export all my data | Not needed | The mail stays in Gmail; RPMail keeps only a short list. The activity log already downloads as a spreadsheet. |
| Delete my account, and deletion really removes it | Done (as far as it matters) | Turning RPMail off removes the Google sign-in; an owner removing a shared mailbox removes its list too. |
| Google verification and yearly security review | Not needed | Only for an app offered to the public. What does matter for staff use: Google's sign-in screen for the `rps-inbox` project must be set to "In production", or every mailbox is signed out after 7 days. Only Trae can see or change that in Google Cloud. |
| Mail keeps syncing without anyone watching | Done | Supabase's scheduler calls `/api/rpmail/cron` every 5 minutes; the mailbox that has waited longest goes first. A first load also continues there with the page closed. |
| Retries and respect for Google's limits | Done | Waits and retries when Google says slow down; loads in chunks. |
| Catch up after an outage | Done | The scheduled check picks up from Gmail's bookmark; if the bookmark is too old it reloads the mailbox. |
| Alert to Trae when a mailbox has failed for over an hour | Done | Owners get an email, a bell notification and a push, once a day at most per mailbox, and it stops when the mailbox recovers. Covered by a test; not yet seen on a really broken mailbox. |
| Error tracking, uptime checks | Set aside | Paid services. Owners already get an alert when a mailbox has failed for over an hour, and Vercel keeps the error log. |
| Database backups and a tested restore | Partly | Supabase Pro takes daily backups. A restore has not been tested for RPMail. |
| Works on a phone, installable | Partly | RP Intelligence is installable and the RPMail page folds to one column. Not checked on a real phone with real mail. |
| Automated tests + a check before going live | Partly | 50 tests (`npm test`) against a stand-in Gmail and a stand-in database: access rules, loading, reading, filing with Undo, sending, the pricing rule. They run on every pull request (GitHub "Tests") and inside the Vercel build, so a failing test stops a deploy. Not covered: the screens themselves (no browser tests), and the stand-ins are not the real Gmail or the real database. |

## Tested on a real mailbox (2026-11-20)

Test mailbox: dodson3.trae@gmail.com, added as the shared mailbox "RPMail Test" on Trae's login (hosted RPMail is on for
Trae; his page links to his local RPMail). Trae did the Google sign-in. Clicked through in his Chrome. Test mail was only
ever sent from that address to itself.

Worked live: Google sign-in and connect; first load (1,145 messages); dashboard counts, Needs you, Daily summary; list with
unread in bold; open a message (HTML, internet pictures hidden, not marked read); star; archive, delete and Undo for both;
right-click menu on a message; mailbox menu (three dots), Hide and put back; Done, the Done list and Put back; compose;
attach a file; kept draft restored after a reload with its attachment; confirm step; undo countdown; send; reply (threads
into one conversation); forward (carries the attachment); open an attachment; select two and Mark read; Search all of
Gmail; keyboard shortcuts and the help sheet.

Found and fixed the same day (PRs #178 to #181): loading in bursts made Gmail refuse a message being opened or sent
(now paced, and the message says "Gmail is busy"); load requests ran past the 60 second limit and the page stopped after
one failure (shorter requests, retries); no "Sending..." note after the undo countdown; newsletters Gmail files under
Promotions / Social / Forums showed in Needs you; naming a template used a browser pop-up.

Still not tested:
- Phone width (the browser tool could not shrink the window), and a real phone.
- The print dialog itself (the Print button was not pressed, to avoid a system dialog).
- Reply all with several people, and replying from a different mailbox (only one mailbox is connected).
- Address fill-in with real contacts (the test mailbox is nearly all newsletters, which it skips on purpose).
- Sign out / Sign in again on a connected mailbox, an expired Google sign-in, Move earlier / later (needs two mailboxes).
- Two people in the same shared mailbox at once; a tech login being refused a pricing mailbox (covered by the automated tests only).
- Spam, Add to My Plate from a message, signature editing, drag-and-drop and pasting a picture.

Known rough edges from the pass (not fixed yet):
- First load ran at about 3 to 4 messages a second. Stage 4 now reads newsletters by their headers only and fetches the full message just for mail from people or with attachments; the new speed has to be measured on the test mailbox.
- (Improved 2026-11-23) Opening a message: its parts are now fetched together, and the list line shows at once while the rest arrives. Not re-measured on real mail.
- Mail goes out under the person's RP Intelligence name ("Trae Dodson - Admin"). Needs a "name on outgoing mail" setting. Stage 5.
- (Fixed 2026-11-23) Needs you covers the last 30 days, plus anything that came back from a snooze or reminder.
- (Fixed 2026-11-23) Confirmations are on-page boxes (components/rpmail/ask.tsx), not browser pop-ups.
- (Fixed 2026-11-23) A reply now shows in the open conversation as soon as it is sent.

## Stage log

- 2026-12-04: opening a message now marks its conversation read (Trae: "when I select or double click on an email in my inbox it never marks it read"); `autoRead` in rpmail-app.tsx, one `mark` request per conversation, list unbolds at once. One click shows it on the right of the list whenever the mailbox box is 520 px wide or more (`@container` + `@min-[520px]:` instead of the window-wide `lg:`; in px because the app's 17 px text made `@2xl` = 714 px and kept 1000 and 1200 px windows stacked, found on the live check; 520 px = the narrowest box the old `lg:` rule split, so no window is worse off). Double-click (or right-click, Open in its own box) opens it in a floating box (`PopBox`: drag by the top bar, resize from the corner, up to 6, Esc closes the top one); every button in a box acts like the reader's. Pure helpers `hasUnread`, `asRead`, `popSpot` in lib/rpmail/thread-view.ts. The local RPMail (~/rps-inbox) still never marks read on open.
- 2026-11-23: real-mail check on dodson3.trae@gmail.com (Trae approved; reconnected, then removed and his page put back). Seen working on real Gmail: first load (now about 13 messages a second), conversation view with the quoted mail folded, a newsletter with pictures hidden, labels (make, apply, take off), snooze and stop snoozing, the Settings page with a formatted signature, a formatted draft with a pasted picture saved to Gmail Drafts, the Drafts tab, and reopening that draft with its bold, picture and signature. Two bugs found and fixed in PR #203: the first load used up Google's allowance (a message opened meanwhile hung, and refused messages were skipped for good: 7 of 1,169 were lost on this load), and a reopened draft lost its pictures. Not checked: actually sending (no mail to anyone), notifications, a phone.
- 2026-11-23: staff how-to on branch `feat/rpmail-help`: `/help/rpmail` (`RPMAIL_GUIDE` in lib/help.ts, tile on Technical Help, Help button in RPMail's top bar). Every button name in it was checked against the screens. Keep it in step when a label changes.
- 2026-11-23: reopening Gmail drafts on branch `feat/rpmail-drafts`: `lib/rpmail/drafts.ts` (`draftList`, `draftOpen`, `draftCarry`), GET actions `drafts` and `draft_open`, `sendMail` takes `draft_id` + `keep` (PUT drafts/{id}, then drafts/send, so Gmail keeps no second copy; reply headers, conversation and kept files carried; goes out only from the draft's own mailbox), Drafts tab in each mailbox, compose mode `draft`. No database change. 217 RPMail tests. Tried in a browser on the try-out page; NOT on real Gmail.
- 2026-11-23: rough edges on branch `feat/rpmail-rough-edges`: Needs you limited to 30 days (migration `rpmail_needs_age.sql`, applied; a conversation back from a snooze or reminder still counts), `readMessage` fetches the message, sites, Done and snoozes together and the inline pictures all at once, the list line shows while a message opens, and every browser `confirm()` pop-up in RPMail (6) is an on-page box (`useAsk`). 207 RPMail tests. Tried in a browser on the try-out page; open speed NOT re-measured on real mail.
- 2026-11-23: slow-input fix, in the same pull request as the formatted signatures. The automatic security review flagged one pattern in the new signature code; checking the rest turned up three more of the same kind, two of them already live: a message full of odd spaces tied up the sender's request (2.5 seconds for 40,000, minutes at the size limit; live since the formatting change earlier the same day), and received mail made of thousands of unclosed tags took a minute to open and could stall the background check for that mailbox (there since stage 1). All are now single passes that read each character once (`trimLineEnds`, `trimEmptyLines` in rich.ts; `dropBlocks` and a rewritten `htmlToText` in parse.ts; `sanitizeHtml` in mail-ops.ts; limits on the reader's own patterns in thread-view.ts). `tests/rpmail/slow-input.test.ts` feeds each one worst-case input and checks the new versions take out exactly what the old ones did. 204 RPMail tests.
- 2026-11-23: formatted signatures and templates on branch `feat/rpmail-rich-signatures`: migration `rpmail_rich_text.sql` (nullable `html` on `rpmail_signatures` and `rpmail_templates`; applied), `keptWording` in rich.ts (cleans, takes pictures out, plain wording from the cleaned copy, `html` null when nothing is formatted), `getSignature` returns `{ text, html }`, `BoxInfo.signature_html`, `draft_prep.signature_html`, `signature` and `template_save` take `html`, `withoutEnding` cuts the signature off a message saved as a template, the signature editor (compose window and Settings page) is the formatting box without the Picture button. The try-out page shows the Settings page at `#settings`. 168 RPMail tests. Tried in a browser on the try-out page (first look at the Settings page in any browser); NOT on a real mailbox.
- 2026-11-23: pictures inside the text on branch `feat/rpmail-pictures`: `cleanRich` keeps one kind of `<img>` only, the person's own waiting upload shown from `/api/rpmail/attach_view?path=` (new GET action `attach_view`: own folder only, raster pictures only, kind read from the bytes); `takePictures` reads them for sending; `sendMail` points each at a `cid:` and `buildRaw` wraps the HTML and its pictures in multipart/related; picture names are read by the pricing rule like attachment names; `rich-editor.tsx` has a Picture button and puts pasted pictures in the text; `compose.tsx` `fitPicture` scales big ones down. The try-out page understands pictures. No database change. 156 tests. Tried in a browser on the try-out page; NOT on a real mailbox, so how Gmail and Outlook show the pictures is unseen.
- 2026-11-23: conversation view on branch `feat/rpmail-conversation`: `readMessage` returns the rest of the conversation live from Gmail (`restOfThread`: one `threads.get` with headers only, asked once, falling back to the short list; drafts, Trash and Spam left out; nothing stored), `lib/rpmail/thread-view.ts` (how the stack is laid out, quoted-mail folding, frame height worked out from the words because the locked frame cannot report its own), `Reader` + `MessageCard` in rpmail-app.tsx, a reply shows in the open conversation as soon as it is sent, replies written in RPMail mark their quoted part the way Gmail does (`gmail_quote`), on a phone the filters step aside while a conversation is open, the Settings button in the top bar is the same size as its neighbours. New developer tool `scripts/rpmail-tryout` (the real page on made-up mail, for looking at screens with no mailbox connected). No database change. 139 tests. Tried in a browser on the try-out page at desktop and phone width; NOT on a real mailbox.
- 2026-11-23: writing with formatting on branch `feat/rpmail-formatting`: `lib/rpmail/rich.ts` (`cleanRich` rebuilds typed or pasted HTML from scratch into b / i / u / ul / ol / li / a / div / br and makes the plain copy in the same pass; `safeHref` allows only http, https and mailto), `components/rpmail/rich-editor.tsx` (the message box and its bar), `buildRaw` sends multipart/alternative when there is an HTML copy, `sendMail` takes `html` and makes the plain text from the cleaned HTML (never from the page), so the pricing and blocked-content rules read exactly what goes out, link addresses included. No database change. 124 tests. Found while trying it in a browser and fixed: the page re-drawing wiped the box as you typed, and a link landed at the top of the message instead of on the selected words. NOT sent through a real mailbox (there is none connected).
- 2026-11-23: stage 5 part two (a person's own Settings) on branch `feat/rpmail-stage5b`: `lib/rpmail/prefs.ts` (settings moved out of extras.ts; new `sender_name`, `default_from`, `start`, `density`, `tz`, `groups`; `dayStartIn`, `inQuietHours` and `hourIn` take a time zone), `app/(app)/rpmail/settings` + `components/rpmail/rpmail-settings.tsx`, the Settings button, compact lists, address groups in the To and Cc boxes. No database change. 103 tests.
- 2026-11-23: stage 5 part one (company admin) on branch `feat/rpmail-stage5a`: `rpmail_access.can_send` / `can_delete` (read by `mailboxFor` / `myMailboxes`, helpers `maySend` / `mayDelete`, `admin_grant` takes `level`), `lib/rpmail/activity.ts` (`logActivity`, `admin_activity`, `admin_activity_export`, clean-up in the scheduled check), `lib/rpmail/company.ts` (`rpmail_company`, `admin_content_save`, `contentGuard` after the pricing guard in `sendMail`). Migration `rpmail_admin.sql` applied. 99 tests.
- 2026-11-23: stage 3 part two on branch `feat/rpmail-stage3b`: `lib/rpmail/arrival.ts` (blocked senders, then rules, applied once to mail that is new to the index), rules in organize.ts (`rules`, `rule_save`, `rule_delete`), `lib/rpmail/snooze.ts` (`snooze`), `wakeSnoozes` in the scheduled check, the Snoozed list, migration `rpmail_organize2.sql` (tables `rpmail_snoozes` and `rpmail_rules`, `rpmail_messages.quiet`, `rpmail_needs` leaves out what the person snoozed; applied). 88 tests. NOT checked on a real mailbox.
- 2026-11-23: stage 3 part one on branch `feat/rpmail-stage3a`: `lib/rpmail/organize.ts` (labels, blocked senders), `lib/rpmail/zip.ts`, list filters `label` / `from` / `after` / `before` (days counted in Eastern time), blocked mail trashed during the incremental check (`applyBlocks` in sync.ts), bulk action `label`, migration `rpmail_organize.sql` (table `rpmail_blocks`, `rpmail_moves.label_id`, functions `rpmail_label_set` / `rpmail_label_drop`; applied). The stand-in Gmail now has labels, reports new mail through history, and can trash one message. 80 tests. NOT checked on a real mailbox: there is none since Trae had the test mailbox removed on 2026-11-23.
- 2026-11-23: push is proven on Trae's iPhone (a test notification arrived after he deleted and re-added the Home Screen icon). PR #188: Technical Help > Add RP Intelligence to your Home Screen. At Trae's request the test mailbox (dodson3.trae@gmail.com) was removed and the built-in RPMail switched off on his login, so his RPMail page is the link to his own RPMail again. Ask before reconnecting a test mailbox.
- 2026-11-23: notification self-check. Trae's iPhone is confirmed as the registered device (test pressed on the phone said "Sent to this device"). The device's own handler (`public/sw.js`) now writes down, on the device only, when a notification reached it and whether it could show it (time and outcome, no words from the message); the Notifications box reads that after a test and says "received and handed to the phone", "received but not allowed to show" or "never arrived", and shows "Last notification this device received". New "Send one in 15 seconds" button for testing with the phone locked (`notify_test` accepts `delay: 15` only). `tests/rpmail/sw.test.ts` runs the real sw.js against a stand-in device. 66 tests.
- 2026-11-23: push follow-up. VAPID keys added to Vercel production (generated on the Mac Studio, piped in, never shown) and the site redeployed. PR #183 (the scheduled check spends leftover time on mailboxes still doing their first load). PR #185: Send a test notification button (`notify_test`, own devices only) and push addresses limited to the real push services (`isPushEndpoint` in lib/push.ts, checked on register and on send). Then: notifications go out at high urgency with a one-day life (an iPhone may hold normal-urgency ones to save power), the service worker's icon path fixed (`/icon-192-v2.png`; the old `/icons/...` path never existed), the test says whether the device in your hand is registered and re-registers it if the site had lost it, forgets devices the push service reports gone, and a Nothing appeared? list with a "Show one straight from this device" button. 61 tests. Trae's first "nothing came" was because no test email had reached the test mailbox; the second (test button, Apple accepted, nothing on screen) is still open.
- 2026-11-20: stage 4 on branch `feat/rpmail-stage4`: `lib/rpmail/background.ts` (scheduled check, failing alert, new-mail push, 6 AM summary, outbox clean-up), `/api/rpmail/cron` (Vault token `rps_sync_token`, added to proxy.ts public paths), migration `rpmail_background.sql` (columns failing_since / fail_alerted_at / notify_mark, `rpmail_outbox_stale`, pg_cron job `rpmail-sync` every 5 min), metadata-first loading, `notify` in `rpmail_prefs`, Notifications sheet. 59 tests.
- 2026-11-20: real-mailbox pass with dodson3.trae@gmail.com; fixes in PRs #178 (Gmail pacing, Busy message, retrying loader), #179 (log Gmail refusals: status and reason only), #180 (Gmail categories count as newsletters, on-page template naming).
- 2026-11-20: tests (stage 6) on branch `feat/rpmail-tests`: vitest, `tests/rpmail/{fakes,setup}.ts` (stand-in database + stand-in Gmail), `access.test.ts`, `mail.test.ts`, `pure.test.ts`; `.github/workflows/tests.yml`; package.json `vercel-build` runs the tests before `next build`. The tests found no bug in stages 1 and 2.
- 2026-11-20: stage 2 built on branch `feat/rpmail-stage2`: `lib/rpmail/compose-ops.ts`, table `rpmail_templates` and private bucket `rpmail-outbox` (both applied), compose box rewritten, undo-send bar in rpmail-app.tsx, `undo_secs` in `rpmail_prefs`. Known loose end: a file attached and then abandoned (tab closed without Discard) stays in the bucket until the stage 4 clean-up job exists. Checked by type-check, lint and a production build only.
- 2026-11-20: audit written. Stage 1 built on branch `feat/rpmail-product`: new table `rpmail_prefs` (applied), `lib/rpmail/extras.ts`, new API actions prefs / star / bulk / done_list. Checked by type-check, lint, role-access check and a production build. NOT checked in a browser with mail in it: nobody has RPMail turned on yet and there is no test mailbox.
