import type { WrittenGuide } from './types'

// Technical Help > Time entries and payroll hours. Written from app/(app)/time, app/(app)/time/approvals,
// app/(app)/reports, app/(app)/reports/payroll and app/(app)/shop/employees. Keep it in step with those screens.

export const guide: WrittenGuide = {
  slug: 'time-payroll',
  title: 'Time entries and payroll hours',
  summary: 'Check the shifts, fix a missed or wrong clock-out, add a missed day, approve the pay week, and export the hours for payroll.',
  audience: 'Managers and the office',
  group: 'office',
  needs: { nav: ['/reports/payroll', '/time', '/reports'] },
  open: { href: '/reports/payroll', label: 'Open Payroll Hours' },
  parts: [
    { id: 'who', title: 'Where the pages are and who can open them', steps: [
      <><b>Time Entries</b> is in the menu under <b>Human Resources</b>. Anyone can open it. Owners, Managers, the Shop Manager, the Construction Manager and the Construction Superintendent see everyone&rsquo;s shifts. Everyone else sees only their own.</>,
      <><b>Fix &amp; Approve Time</b> opens from the button at the top right of <b>Time Entries</b>. It is for the same five roles: Owner, Manager, Shop Manager, Construction Manager and Construction Superintendent. Anyone else is sent back to the Dashboard.</>,
      <><b>Payroll Hours</b> is in the menu under <b>Human Resources</b>. Only Owners, Managers and the Shop Manager can open it. The page itself is titled <b>Payroll Report</b>.</>,
      <><b>Reports</b> is in the main menu. Techs, mechanics and shop technicians do not have it.</>,
      <>The shop employee pages open from the <b>Shop</b> page (<b>Maintenance</b>, then <b>Shop</b>). Owners, Managers and the Shop Manager can open anyone&rsquo;s page. Other people can only open their own.</>,
    ], note: <>The pay week runs Thursday through Wednesday. All times on these pages are Eastern time.</> },
    { id: 'entries', title: 'Time Entries: look over the shifts', steps: [
      <>Open <b>Time Entries</b>. A manager sees the last 30 days for everyone, newest first.</>,
      <>Use the chips to narrow the list: <b>All</b>, <b>Needs fixing</b>, <b>Waiting for approval</b> or <b>Approved</b>.</>,
      <>To see one person, pick the name in the box that says <b>Everyone</b> and press <b>Show</b>.</>,
      <>Read the <b>Clock Out</b> column: <b>On the clock</b> means the shift is still open, and <b>Never clocked out</b> in red means the clock stopped itself.</>,
      <>Read the <b>Status</b> column: <b>Needs fixing</b>, <b>Correction sent</b>, <b>Approved</b>, <b>Waiting</b> or <b>Open</b>. The small word <b>edited</b> means a manager changed the times.</>,
      <>Press <b>Fix</b> at the end of a row to open that shift on <b>Fix &amp; Approve Time</b>.</>,
    ], note: <>The button at the top right changes with what is waiting. It reads <b>3 to fix</b> or <b>5 to approve</b> with the real count, or <b>Fix &amp; Approve</b> when nothing is waiting. They all open the same page.</> },
    { id: 'missed', title: 'Fix a missed clock-out', steps: [
      <>Open <b>Fix &amp; Approve Time</b>. Look at <b>On the clock now</b> first. Anyone on the clock 12 hours or more is marked in red with <b>probably forgot</b>.</>,
      <>To close that shift now, press <b>Enter the clock-out</b> under the person, fill in the real times and a reason, and press <b>Save the fix</b>.</>,
      <>If nobody does, the clock stops itself at 18 hours. The shift moves to <b>Needs fixing</b> with a red <b>Never clocked out</b> tag, and it counts as 0 hours until it is fixed.</>,
      <>Under <b>Needs fixing</b>, press <b>Fix the time</b> on the shift.</>,
      <>Fill in <b>Day</b>, <b>Clock in</b>, <b>Clock out</b> and <b>Unpaid break (min)</b>. Type why in <b>Reason</b>. The reason is required and is kept with the shift.</>,
      <>Press <b>Save the fix</b>. The page says <b>Time fixed.</b> and the employee gets a notice that their time was corrected.</>,
    ], note: <>A clock-out earlier than the clock-in counts as past midnight. A fixed shift goes back to <b>Waiting for approval</b>, even if it was approved before.</> },
    { id: 'request', title: 'When an employee sends in a correction', steps: [
      <>An employee can press <b>My time is wrong</b> on their own shift and send in the times they really worked. You get a notice, and the shift shows under <b>Needs fixing</b> with a <b>Correction sent in</b> tag.</>,
      <>The blue box shows what they say: the day, the times, the break and their note.</>,
      <>Press <b>Use these times</b> to accept it. The shift is changed to their times.</>,
      <>Press <b>Leave it as it was</b> to turn it down. The page says <b>Request cleared. The entry was left as it was.</b></>,
      <>If neither is right, press <b>Enter different times</b>, type the correct ones with a reason, and press <b>Save the fix</b>.</>,
    ] },
    { id: 'wrongtime', title: 'Correct a shift that is not flagged', steps: [
      <>On <b>Fix &amp; Approve Time</b>, scroll to <b>Waiting for approval</b> and open the person&rsquo;s name.</>,
      <>Press <b>Fix</b> beside the shift. The <b>Fix the time</b> box opens with the times on file.</>,
      <>Change what is wrong, type the <b>Reason</b>, and press <b>Save the fix</b>.</>,
      <>After a fix, the line shows what the shift used to say (for example &quot;was 7:00 AM to 5:00 PM&quot;).</>,
    ], note: <>The <b>Fix</b> links on <b>Time Entries</b> and the <b>Fix</b> and <b>Edit</b> links on the Payroll Report open the same box. They only show on shifts that are clocked out and not approved yet.</> },
    { id: 'add', title: 'Add a day someone never clocked in for', steps: [
      <>On <b>Fix &amp; Approve Time</b>, press <b>Add a day someone never clocked in for</b>.</>,
      <>Pick the person under <b>Employee</b>.</>,
      <>Fill in <b>Day</b>, <b>Clock in</b>, <b>Clock out</b> and <b>Unpaid break (min)</b>, and say in <b>Reason</b> why it is added by hand.</>,
      <>Press <b>Add the time</b>. The page says how many hours were added and for whom. The shift then waits for approval, marked <b>added by hand</b>.</>,
    ], note: <>If the person already has time that overlaps that day, the page tells you to fix that entry instead.</> },
    { id: 'approve', title: 'Approve time', steps: [
      <>One shift at a time: on <b>Fix &amp; Approve Time</b>, open the person under <b>Waiting for approval</b> and press <b>Approve</b> beside each shift. The line for each person shows how many shifts and hours are waiting.</>,
      <>A whole pay week at once: open <b>Payroll Hours</b>, pick the week, and press <b>Approve All</b> at the top of <b>Hours by Employee</b>. The number on the button is how many shifts it will approve.</>,
      <><b>Approve All</b> approves every finished shift in the dates on screen. If you picked one employee, the dates still decide: it approves everyone&rsquo;s shifts in that range.</>,
    ], note: <>A shift that needs fixing, or one still on the clock, cannot be approved. Fix it first. There is no button to take an approval back, so check the hours before you approve.</> },
    { id: 'delete', title: 'Delete a double or mistaken entry', steps: [
      <>Only Owners and Managers see this. Open the shift&rsquo;s <b>Fix the time</b> box on <b>Fix &amp; Approve Time</b>.</>,
      <>At the bottom of the box, tick <b>This entry is a double or a mistake</b>.</>,
      <>Press <b>Delete entry</b>. The page says <b>Entry deleted.</b></>,
    ], note: <>An approved entry cannot be deleted. The delete is recorded with who did it.</> },
    { id: 'payroll', title: 'Payroll Hours: the pay week', steps: [
      <>Open <b>Payroll Hours</b>. It starts on <b>This Pay Week</b>. Press <b>Last Pay Week</b>, <b>This Month</b> or <b>Last Month</b>, or step a week at a time with <b>Week before</b> and <b>Week after</b>.</>,
      <>For other dates, fill in <b>From</b> and <b>Through</b>, pick an <b>Employee</b> or leave <b>Everyone</b>, and press <b>Show</b>.</>,
      <>If a red box says <b>Not ready for payroll yet</b>, it lists each shift that needs fixing and who is still on the clock. Press <b>Fix</b> beside a line, or <b>Fix them</b>, and clear them before you run payroll.</>,
      <>The four boxes show <b>Total Hours</b>, <b>Overtime (past 40 in a pay week)</b>, the number of shifts and people, and <b>Waiting for Approval</b>.</>,
      <><b>Hours by Employee</b> shows each day&rsquo;s hours, then <b>Regular</b>, <b>Overtime</b> and <b>Total</b>. A month shows the totals only. Press a name to see that person&rsquo;s shifts on <b>Time Entries</b>.</>,
      <><b>Every Shift</b> at the bottom lists each clock-in and clock-out with the break, hours, site and status.</>,
    ], note: <>Overtime is counted by pay week. If your dates start or stop in the middle of a pay week, overtime only counts the hours inside the dates. For payroll, use a whole pay week. Open shifts count as 0 hours.</> },
    { id: 'csv', title: 'Export the hours', steps: [
      <>On <b>Payroll Hours</b>, set the dates (and the employee, if you only want one).</>,
      <>Press <b>Export CSV</b> at the top right. A file downloads with the dates in its name. It opens in Excel.</>,
      <>The top of the file has one line per shift: employee, date, pay week ending, clock in, clock out, unpaid break, paid hours, site, approved or not, whether it needs fixing, where the time came from, and notes.</>,
      <>Under the word <b>SUMMARY</b> there is one line per person per pay week with regular, overtime and total hours.</>,
    ], note: <>The file has every shift in the dates, approved or not. Look at the <b>Approved</b> and <b>Needs Fixing</b> columns, or clear the red box first.</> },
    { id: 'people', title: 'The shop employee pages', steps: [
      <>Open <b>Maintenance</b>, then <b>Shop</b>. <b>Live Employee Status</b> shows who is clocked in, their current status, the ticket they are on, and their hours today.</>,
      <>Press a name to open that person&rsquo;s page.</>,
      <>The page shows hours for <b>Today</b> and the <b>Last 7 Days</b>, <b>Today&rsquo;s Time Entries</b>, their <b>Assigned Tickets</b>, their <b>Current Status</b> and <b>Employee Info</b>.</>,
      <>Press <b>Employees</b> at the top left for the <b>Shop Employees</b> list: every shop technician, shop manager, mechanic, service tech and construction tech with their clock status. Press a row to open that person.</>,
    ], note: <>These pages are for looking only. To change a shift, use <b>Fix &amp; Approve Time</b>.</> },
    { id: 'reports', title: 'The Reports page', steps: [
      <>Press <b>Reports</b> in the menu. It is a page of tiles that open other pages.</>,
      <><b>Payroll Hours</b> opens the Payroll Report (Owners, Managers and the Shop Manager only; anyone else lands on the Dashboard).</>,
      <><b>Time Entries</b> opens the shift list.</>,
      <><b>Maintenance</b>, <b>Assets</b> and <b>Repair Tickets</b> open those pages.</>,
    ] },
    { id: 'wrong', title: 'When something is wrong', steps: [
      <>&quot;Say why the time was changed. The reason is kept with the entry.&quot;: the <b>Reason</b> box is empty. Type one and save again.</>,
      <>&quot;The clock-out has to be after the clock-in.&quot; or &quot;That is more than 24 hours. Enter it as two days.&quot;: check the times. A shift cannot be longer than 24 hours.</>,
      <>&quot;The clock-in is in the future.&quot; or &quot;The clock-out is in the future.&quot;: check the <b>Day</b>.</>,
      <>&quot;The break is as long as the shift.&quot;: the <b>Unpaid break (min)</b> number is too big.</>,
      <>&quot;Tick the box to delete the entry.&quot;: tick <b>This entry is a double or a mistake</b> first.</>,
      <>You land on the Dashboard when you open <b>Payroll Hours</b> or <b>Fix &amp; Approve Time</b>: your role does not have that page. Ask an Owner or Manager.</>,
      <>A person is missing from the Payroll Report: they have no time in those dates. Check the dates, or add the day by hand.</>,
    ] },
  ],
}
