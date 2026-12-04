import Link from 'next/link'
import { RPMAIL_GUIDE } from '@/lib/help'
import { Mail } from '@/components/icons/solar'
import { TitleIcon } from '@/components/ui/title-icon'

// Technical Help > Using RPMail. Plain steps for staff, in the words the screens use. Open to everyone who signs in,
// like the rest of /help. Keep it in step with components/rpmail when a button or label changes.

type Part = { id: string; title: string; steps: React.ReactNode[]; note?: React.ReactNode }

const PARTS: Part[] = [
  { id: 'start', title: 'Turn it on and connect your email', steps: [
    <>Open <b>RPMail</b> in the menu and press <b>Turn on RPMail</b>.</>,
    <>Press <b>Sign in with Google</b> and pick your work Gmail. Google asks if RP Intelligence may read and send your mail: press <b>Allow</b>.</>,
    <>Your mail starts loading. A big mailbox takes a few minutes; you can use RPMail while it fills in.</>,
  ], note: <>Your mail stays in Gmail. RPMail only keeps a short list (who, subject, date) so it can sort it. Shared mailboxes, like a department inbox, are given to you by an owner.</> },
  { id: 'dash', title: 'The Dashboard', steps: [
    <><b>Dashboard</b> shows a box for each of your mailboxes, plus <b>My Plate</b>, <b>Your jobs</b> and <b>Needs you</b>.</>,
    <><b>Needs you</b> is mail from the last 30 days that asks you something and nobody has answered yet.</>,
    <>Right-click a mailbox box (or press its three dots) to open it, check for new mail, hide it, or move it earlier or later.</>,
    <>Too much from one mailbox in your lists? In <b>Settings</b>, untick it under <b>Mailboxes in my lists</b>. It stays there to open; it just stops counting toward your Needs you, Your jobs, My Plate mail and morning summary.</>,
  ] },
  { id: 'read', title: 'Read mail', steps: [
    <>Press a mailbox name on the left. The tabs across the top are <b>Inbox</b>, <b>Needs you</b>, <b>Sent</b>, <b>Drafts</b>, <b>Filed</b>, <b>Snoozed</b> and <b>All</b>.</>,
    <>Click a message and the whole conversation shows on the right of the list, oldest at the top. The newest messages are open; the rest are one line each. Press a line to open it. (On a phone, or a narrow window, it takes the place of the list; <b>Back to the list</b> goes back.)</>,
    <>Double-click a message to open it in its own box over the page as well. Drag the box by its top bar, pull its bottom-right corner to make it bigger, and press <b>X</b> or Esc to close it. Several can be open at once.</>,
    <>Opening a message marks the whole conversation read, as in Gmail. Press <b>Mark unread</b> to keep it bold. In a shared mailbox, read or unread shows the same for everyone.</>,
    <>Pictures from the internet (logos, newsletter pictures) are hidden until you press <b>Show pictures</b>, so a sender cannot tell when or where you opened their mail. Pictures attached to a message always show.</>,
    <>To always see one sender&rsquo;s pictures, press <b>Always show pictures from</b> that sender under their message. Their pictures show by themselves from then on, for you only, on mail Gmail (or Proton) confirmed as really from them; a fake using their address stays hidden. <b>Stop showing them</b> (under the message) or <b>Remove</b> in Settings, <b>Pictures in mail</b>, hides them again.</>,
    <>Under a reply, the mail it answered is folded away: press <b>Show the quoted mail</b> to see it.</>,
  ] },
  { id: 'window', title: 'RPMail in its own window', steps: [
    <>Press <b>RPMail</b> in the menu on the left. Mail opens in a window of its own, so it stays open while you use the rest of RP Intelligence.</>,
    <>Press <b>RPMail</b> again any time to bring that window back to the front. It does not load again, so your mail is where you left it.</>,
    <>In the mail window the menu on the left is your mail: <b>New message</b>, <b>Dashboard</b>, then each mailbox. Press the arrow beside a mailbox to see its folders, with how many are unread and how many there are.</>,
    <>On the dashboard, drag a block to move it, or press its <b>X</b> to close it. Closed blocks are listed under the blocks, to put back.</>,
  ], note: <>If nothing opens, your browser stopped the new window: allow pop-ups for rpintelligence.app and press RPMail again. On a phone RPMail opens in the page as before.</> },
  { id: 'search', title: 'Find an email', steps: [
    <>Type in <b>Search every mailbox</b> at the top and press Enter. Each mailbox is searched the same way Gmail searches it: the whole email, every folder, Sent and old mail too, so you get what Gmail would show you.</>,
    <>Each result says which mailbox it is in and where: <b>Inbox</b>, <b>Sent</b>, or its folder (for example <b>RPS / Claude Anthropic</b>). Press one to open it; <b>Back to the search</b> takes you back to the list.</>,
    <>To search one mailbox, open it and use the search box beside the filters. The box next to it says where to look: it starts on the folder you are in (Sent stays Sent), and you can pick <b>All folders</b>, <b>Inbox</b>, <b>Sent</b>, <b>Filed</b> or one of your folders instead. It searches the same way Gmail does. <b>Clear search</b> goes back.</>,
  ], note: <>The first search for something older can take a few seconds while RPMail brings those emails in; the list fills in as they arrive. Gmail&rsquo;s search words work too, for example <b>from:</b> or <b>has:attachment</b>.</> },
  { id: 'write', title: 'Write, reply and forward', steps: [
    <>Press <b>New message</b>, or <b>Reply</b>, <b>Reply all</b> or <b>Forward</b> on a message.</>,
    <>Type a name in <b>To</b>; RPMail offers people you have emailed. Pick a group to add everyone in it.</>,
    <>Use the bar over the message for <b>bold</b>, <i>italic</i>, underline, lists and links (or Ctrl / Cmd with B, I, U, K).</>,
    <>To put a picture in the text, paste it or press the picture button. To attach a file, press <b>Attach files</b> or drag it onto the box.</>,
    <>Press <b>Send</b>, check who it is going to, then <b>Yes, send</b>. For a few seconds a bar lets you <b>Undo</b>.</>,
  ], note: <>Mail never goes out by itself: only when you press Send (or Schedule) and confirm. Pricing can never go to or from a mailbox the crew reads; RPMail stops the send and tells you why.</> },
  { id: 'schedule', title: 'Send it later', steps: [
    <>Write the message, then press <b>Schedule</b> instead of Send.</>,
    <>Pick <b>Tomorrow morning</b>, <b>Tomorrow afternoon</b> or <b>Monday morning</b>, or pick any day and time and press <b>Use this time</b>.</>,
    <>Check who it is going to and when, then press <b>Yes, schedule it</b>. It waits in your Drafts and goes out within about a minute of that time, even with RPMail closed.</>,
    <>To change your mind, open the mailbox and press <b>Scheduled</b>: <b>Send now</b>, <b>Edit</b> (opens the draft) or <b>Stop it</b> (it stays in Drafts).</>,
  ], note: <>Just before it goes out, RPMail checks again that you can still send from that mailbox and that it carries no pricing to a crew mailbox. If anything stops it, it stays in Drafts and you get a notice, so it never goes out unchecked or twice.</> },
  { id: 'drafts', title: 'Drafts', steps: [
    <>Press <b>Save to Gmail Drafts</b> to keep a message for later. It is in Gmail Drafts, so you can finish it in Gmail too.</>,
    <>To finish it in RPMail, open the mailbox and press <b>Drafts</b>, then the draft. Send it, or save it again.</>,
    <>If you just close the box, what you typed is kept in this browser and comes back the next time you open the same message.</>,
  ] },
  { id: 'file', title: 'Archive, delete and undo', steps: [
    <><b>Archive</b> takes a conversation out of the inbox; it is still in <b>All</b>. <b>Delete</b> moves it to Gmail Trash, which keeps it 30 days.</>,
    <>Every move shows an <b>Undo</b> for a few seconds.</>,
    <>Tick the boxes beside several messages to archive, delete, mark read or label them all at once.</>,
    <><b>Done</b> takes a message off your own lists without changing anything in Gmail or for anyone else.</>,
  ] },
  { id: 'organize', title: 'Labels, snooze, rules and blocking', steps: [
    <><b>Label</b> on a message puts it under one of your Gmail labels. Drag a message onto a label to move it there.</>,
    <><b>Snooze</b> hides a conversation until the time you pick. <b>Remind me</b> tells you at that time if nobody has answered.</>,
    <><b>Make a rule</b> decides what happens to new mail from a sender (label it, archive it, mark it read, no notification). <b>Block sender</b> sends their mail straight to Trash.</>,
    <>All of these are under <b>Labels and rules</b> at the top of a mailbox, where you can change or remove them.</>,
  ] },
  { id: 'settings', title: 'Your settings', steps: [
    <>Press <b>Settings</b> at the top of RPMail.</>,
    <>Set the name people see on your mail, a signature for each mailbox (with formatting), which mailbox new mail starts from, and how long you have to undo a send.</>,
    <>For a signature with a logo and layout, copy it from Proton or Gmail settings and paste it in the box under <b>Designed signature</b>. It goes under every message from that mailbox; each message has a tick to leave it off.</>,
    <>Pick your time zone, the page RPMail opens on, compact lists, and address groups (a name for several people you email together).</>,
    <>Under <b>Mailboxes in my lists</b>, choose which mailboxes count toward your Needs you, Your jobs, the mail on your My Plate cards, and your morning summary.</>,
    <>Under <b>Pictures in mail</b>, see the senders whose pictures always show for you, remove one, or type in another address.</>,
  ] },
  { id: 'phone', title: 'Notifications and your phone', steps: [
    <>Press <b>Notifications</b> at the top of RPMail to get a notice when new mail arrives. Pick which mailboxes, what kind of mail, and quiet hours.</>,
    <>On an iPhone, notifications only work from the RP Intelligence icon on your Home Screen. See <Link className="underline" href="/help/home-screen">Add RP Intelligence to your Home Screen</Link>.</>,
    <>Press <b>Send a test notification</b> to check it reaches you.</>,
  ] },
  { id: 'trouble', title: 'When something is wrong', steps: [
    <>A yellow bar saying mail is not arriving: press <b>Sign in again</b> on that mailbox and sign in to Google.</>,
    <>&quot;Gmail is busy with this mailbox&quot;: wait a minute and try again.</>,
    <>&quot;Blocked: this mentions pricing&quot;: send it from your own email, or take the pricing out (check the quoted mail and the file names too).</>,
    <>A shared mailbox you should have is missing, or you can read but not send: ask an owner. They set this in Settings, RPMail.</>,
  ] },
]

export default function RpmailHelpPage() {
  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="rp-title"><TitleIcon icon={Mail} tone="info" />{RPMAIL_GUIDE.title}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{RPMAIL_GUIDE.summary}</p>
        </div>
        <Link href="/help" className="text-sm text-muted-foreground hover:text-foreground print:hidden">← Technical Help</Link>
      </div>
      <nav className="rp-card p-4 mb-5 print:hidden" aria-label="In this guide">
        <p className="rp-label mb-2">In this guide</p>
        <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 list-decimal pl-5">
          {PARTS.map(p => <li key={p.id}><a className="hover:underline" href={'#' + p.id}>{p.title}</a></li>)}
        </ol>
      </nav>
      <div className="space-y-4">
        {PARTS.map((p, n) => (
          <section key={p.id} id={p.id} className="rp-card p-5 scroll-mt-20 break-inside-avoid">
            <h2 className="font-semibold text-foreground mb-2">{n + 1}. {p.title}</h2>
            <ol className="list-decimal pl-5 space-y-1.5 text-sm text-foreground">{p.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            {p.note && <p className="mt-3 rounded-md bg-info-soft border border-info/30 px-3 py-2 text-sm text-foreground">{p.note}</p>}
          </section>
        ))}
      </div>
    </div>
  )
}
