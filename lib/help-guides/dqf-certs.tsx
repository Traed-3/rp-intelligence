import type { WrittenGuide } from './types'

// Technical Help > DQF & Certs. Keep it in step with app/(app)/compliance, components/compliance and app/(app)/employees
// when a button or label changes.

export const guide: WrittenGuide = {
  slug: 'dqf-certs',
  title: 'DQF & Certs: driver files and certifications',
  summary: 'Keep driver files and certifications current: what is expired or due, adding documents and dates, the audit, new hires, forms and reminder emails.',
  audience: 'Office and HR',
  group: 'office',
  needs: { nav: ['/compliance'] },
  open: { href: '/compliance', label: 'Open DQF & Certs' },
  parts: [
    { id: 'open', title: 'Get to DQF & Certs', steps: [
      <>Press <b>Human Resources</b> in the menu to open its list, then press <b>DQF &amp; Certs</b>. On a phone, press the <b>DQF &amp; Certs</b> square on the home screen.</>,
      <>The page is titled <b>DQF &amp; Certifications</b>. The buttons at the top go to <b>DOT file audit</b>, <b>Forms &amp; new-hire packets</b>, <b>Matrix</b>, <b>Notices &amp; settings</b> and <b>Add employee</b>.</>,
      <>On the other pages, the link <b>DQF &amp; Certifications</b> at the top left brings you back here.</>,
    ] },
    { id: 'home', title: 'What the main page shows', steps: [
      <>Four boxes at the top: <b>DOT items expired</b>, <b>DOT items due</b> within the longest notice time, <b>Driver files incomplete</b> (out of all DOT drivers), and <b>Certifications expired</b>. Press <b>Driver files incomplete</b> to open the audit.</>,
      <>The red list, <b>DOT driver files</b>, is every driver item that is expired or coming due. These are the ones that must stay current.</>,
      <>The gray list, <b>Certifications</b>, is expired or expiring certifications, for reference.</>,
      <>Each line shows the employee, the item, the date it expires and a tag such as <b>Expired 12d ago</b> or <b>30d left</b>. Press a line to open that person&rsquo;s file.</>,
      <>Under the lists is everyone on the roster. The round buttons filter it: <b>Everyone</b>, <b>DOT drivers</b>, <b>Construction</b>, <b>Service</b>, <b>Mechanics</b>, <b>Parts</b>, <b>Office</b>, <b>Former employees</b>. To find one person, type in <b>Search name</b> and press Enter.</>,
      <>Each roster row shows <b>Driver file</b> (how many required items are done, for example 6/8), <b>Certifications</b>, <b>Next expiry</b> and <b>Standing</b>. Press the row to open the file.</>,
    ], note: <>A yellow bar saying automatic expiry emails are <b>off</b> means nobody is being emailed yet. See &quot;Reminder emails&quot; below.</> },
    { id: 'file', title: 'Open a driver\'s file', steps: [
      <>Press the person&rsquo;s row on the main page. The top shows their job, department, hire date, a <b>DOT driver</b> tag, email, phone and license.</>,
      <>For a DOT driver, the <b>DOT audit</b> box lists what is wrong with the file. Each line is tagged <b>Violation</b>, <b>Fix soon</b> or <b>Check</b> and says how to fix it. A green bar means the file is audit-ready.</>,
      <>The file is in sections: <b>Driver Qualification File</b>, <b>Certifications</b> and <b>Personnel File</b>. The top of each section counts what is expired, due soon and missing.</>,
      <>Each line is one item, with its expiry date and a tag: <b>Current</b>, <b>Due soon</b>, <b>Expired</b>, <b>On file</b>, <b>In progress</b> or <b>Missing</b>. A paper clip means a copy is stored.</>,
      <>At the bottom, <b>Earlier copies &amp; renewal history</b> keeps the old dates and old scans after an item is renewed. Press a file name there to open it.</>,
    ], note: <>The Driver Qualification File section only shows for someone marked as a DOT driver, or someone who already has driver paperwork on file.</> },
    { id: 'update', title: 'Add a document or a date', steps: [
      <>In the person&rsquo;s file, press the item. It opens with a short description of what the item is and how to get it.</>,
      <>Set <b>Status</b> (<b>Missing</b>, <b>In progress</b>, <b>On file</b> or <b>Not required</b>). Fill in <b>Issued</b> (some yearly driver items say <b>Completed</b>), <b>Expires</b>, <b>Card / cert #</b> and <b>Notes</b>.</>,
      <>You can leave <b>Expires</b> blank when its label shows a number of months. The app works the date out from the issued date and shows it beside the buttons.</>,
      <>Press <b>Save</b>. It says Saved. When you put in new dates over old ones it says Renewed, and the old dates go to the history at the bottom of the file.</>,
      <>To store the scan or photo, press <b>Upload card / document</b> and pick the file (a picture or a PDF). When one is already stored, the button says <b>Replace scan</b>, and the file name beside it opens the stored copy.</>,
      <>To add a certification the person does not have listed, go to the bottom of that section, pick it from the list and press <b>+ Add to file</b>. If it is not in the list, press <b>Not listed? Add a new certification type</b>.</>,
      <>Driver items show a <b>Blank form</b> line with the form to print for that item. An item that is not required has a <b>Remove</b> button to take it off the file.</>,
    ], note: <>On the item <b>Safety Performance History (prior employers)</b>, tick <b>No previous DOT employer</b> when the driver did not drive for a DOT-regulated employer in the 3 years before hire. That writes the note, marks the item on file and flags the driver. Then press <b>Print the note for the paper file</b>.</> },
    { id: 'matrix', title: 'The Matrix: everyone at a glance', steps: [
      <>Press <b>Matrix</b> on the main page.</>,
      <>Pick a tab: <b>Certifications</b>, <b>Driver files (DQF)</b> or <b>Personnel files</b>.</>,
      <>Each row is a person and each column is an item. A square shows the expiry date, a check mark when the item is on file with no date, or a dash when it is missing. A blank square means that person does not need that item.</>,
      <>The colors are explained at the top right: <b>Expired</b>, <b>Due soon</b>, <b>Current</b>, <b>On file</b>, <b>Missing</b>.</>,
      <>Press a name or a square to open that person&rsquo;s file.</>,
    ] },
    { id: 'audit', title: 'The DOT file audit', steps: [
      <>Press <b>DOT file audit</b> on the main page.</>,
      <>The boxes at the top show <b>Audit-ready files</b>, <b>Violations</b>, <b>To fix soon</b> and <b>Others to check</b>. <b>Biggest gaps across all drivers</b> lists what is missing or expired most often, so you know what to work on first.</>,
      <>Each driver has a card with their counts. Press the card to see every finding and how to fix it. Press <b>Expand all</b> to open every card at once, and <b>Collapse</b> to close them.</>,
      <>Press the driver&rsquo;s name on a card to go to their file and fix the item.</>,
      <>Two more lists can show under the drivers: people not marked as DOT drivers who have driver paperwork, and former drivers whose files must be kept for 3 years.</>,
      <>Press <b>Blank forms</b> for the forms page.</>,
    ], note: <>The audit is a working tool, not legal advice. The page says so at the bottom: the FMCSA regulations are the final word.</> },
    { id: 'newhire', title: 'Add a new employee', steps: [
      <>Press <b>Add employee</b> on the main page.</>,
      <>The box at the top has the packets to print for the new hire: <b>New Hire Packet (complete)</b> for everyone, and for a DOT driver either <b>Has driven before and has a DOT card</b> or <b>First-time driver, no DOT card yet</b>. There is also <b>Truck Log: Clocking In and Out</b> by itself.</>,
      <>Fill in <b>Full name</b> (required), <b>Work email (notices go here)</b>, <b>Phone</b>, <b>Department</b>, <b>Job title</b> and <b>Hire / start date</b>.</>,
      <>Tick <b>DOT driver</b> if the person will drive a DOT truck. The full driver file checklist is then added to their file by itself. Fill in the license number, state and class.</>,
      <>Leave <b>Email this person their own expiry reminders</b> ticked unless they should not get them.</>,
      <>Press <b>Add employee</b>. Certifications are added afterward from the person&rsquo;s file.</>,
    ], note: <>To change someone later, open their file and press <b>Edit employee details</b> at the bottom. When someone leaves, tick <b>Former employee</b> there and press <b>Save</b>: tracking and notices stop, and they move to the <b>Former employees</b> filter.</> },
    { id: 'forms', title: 'New hire packets and blank forms', steps: [
      <>Press <b>New Hire &amp; Forms</b> under <b>Human Resources</b> in the menu, or <b>Forms &amp; new-hire packets</b> on the main page.</>,
      <>At the top is <b>Company new-hire packet</b>: the whole packet for every new hire, then each piece of it by itself (handbook, drug testing policy, direct deposit, tax forms, I-9 and the guides).</>,
      <>Next is <b>New-hire driver packets</b>. Pick the one for a driver who has driven before and has a DOT card, or the one for a first-time driver. Each has an instruction sheet and every form that driver fills out.</>,
      <>Then <b>New-hire handouts</b> (the truck log guide), and the blank DOT forms one at a time: <b>At hire (once)</b>, <b>Kept current</b>, <b>Every 12 months</b>, <b>Company practice</b> and <b>Reference</b>.</>,
      <>Press a form&rsquo;s name to open it in a new tab and print it. Press <b>Download</b> to save it. Under each name it says who fills it out and how many pages it is.</>,
    ], note: <>There is no blank for the DOT medical card itself. That comes from the medical examiner.</> },
    { id: 'emails', title: 'Reminder emails', steps: [
      <>Press <b>Notices &amp; settings</b> on the main page. The first section is <b>Expiry notices</b>.</>,
      <>Tick <b>Send automatic expiry emails</b> to turn the emails on. The screen says the check runs every morning at 7am ET, and that nothing is emailed while this is off.</>,
      <>Set how many days ahead to warn in the two boxes of days before expiry, one for DQF and DOT cards and one for certifications. Type the days with commas, for example 60, 30, 14, 7.</>,
      <>Set how often to repeat the notice after something has expired, and tick <b>Email technicians, drivers &amp; staff their own reminders</b> if each person should get their own.</>,
      <>Type who in management gets the notices, one email per line: the <b>Management</b> box gets every notice, <b>DQF / DOT notices only</b> and <b>Certification notices only</b> get just their side. Tick the weekly roll-up and pick its day if you want one. Press <b>Save settings</b>.</>,
      <>Under <b>Preview &amp; test</b>, press <b>Preview what tomorrow&rsquo;s check would send</b> to see the list without sending anything, or type an address and press <b>Send a test email</b>. <b>Recently sent notices</b> at the bottom shows what went out and to whom.</>,
    ], note: <>Driver items are emailed. A certification is only emailed when <b>Send expiry emails</b> is ticked for that certification: under <b>Requirements &amp; certification types</b>, press its row, tick it and press <b>Save</b>. On the main page those show a small <b>emails on</b> tag.</> },
    { id: 'access', title: 'Who can use DQF & Certs', steps: [
      <>An Owner, Manager, Construction Manager, Construction Superintendent and Construction Admin have DQF &amp; Certs by their role.</>,
      <>Anyone else is added by name. Open <b>Notices &amp; settings</b> and find <b>Who else can use DQF &amp; Certs</b>.</>,
      <>Tick the person and press <b>Save access</b>. They get full DQF &amp; Certs access, and the rest of the app stays the same for them. Untick and save to take it away.</>,
      <>Only an Owner or a Manager can change this list. For everyone else the boxes are grayed out.</>,
    ], note: <>Service techs, construction techs, mechanics and shop employees can never open DQF &amp; Certs, even if they are ticked on the list.</> },
    { id: 'lookup', title: 'Employee Lookup', steps: [
      <>Press <b>Human Resources</b> in the menu, then <b>Employee Lookup</b>. It lists everyone with a login.</>,
      <>Type a name, job, phone number or email in the box. The list narrows as you type.</>,
      <>Each person shows their job, phone, email and whether they are <b>Clocked in</b> or <b>Clocked out</b>. Press the phone number to call or the email to write.</>,
      <>An Owner, Manager or Shop Manager also sees an <b>Hours</b> link that goes to that person&rsquo;s time. An Owner or Manager also sees former employees, grayed out at the bottom.</>,
    ], note: <>Employee Lookup is open to the office and manager roles. Techs, mechanics and shop employees do not have it. It is a phone list only: driver files are in DQF &amp; Certs.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <>You are sent to the dashboard when you open DQF &amp; Certs: you do not have access. Ask an Owner or Manager to tick you under <b>Who else can use DQF &amp; Certs</b>.</>,
      <>&quot;Name is required&quot;: fill in <b>Full name</b> before saving an employee.</>,
      <>&quot;Enter at least one notice day for each side (e.g. 60, 30, 14, 7)&quot;: both boxes of days before expiry need at least one number.</>,
      <>&quot;A requirement with that name already exists&quot;: that certification type is already in the list. Use the one that is there.</>,
      <>Nobody is getting emails: check for the yellow bar on the main page. If it is there, tick <b>Send automatic expiry emails</b> and press <b>Save settings</b>. Also check the person has a work email and their file does not say <b>(reminders off)</b> beside it.</>,
      <>An item says On file but the audit still lists it: the audit wants a stored copy. Open the item and press <b>Upload card / document</b>.</>,
      <>A driver item is missing from someone&rsquo;s file: open <b>Edit employee details</b> and make sure <b>DOT driver</b> is ticked.</>,
    ] },
  ],
}
