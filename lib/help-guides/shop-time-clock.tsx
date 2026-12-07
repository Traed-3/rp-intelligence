import type { WrittenGuide } from './types'

// Technical Help > Shop and the time clock. Written from app/(app)/shop, app/(app)/mobile, app/(app)/tickets/[id]
// and app/(app)/time. Keep it in step with those screens when a button or label changes.

export const guide: WrittenGuide = {
  slug: 'shop-time-clock',
  title: 'Shop and the time clock',
  summary: 'Clock in and out, set your status, work a repair ticket with the labor timer, log shop time, report a problem with a vehicle, and fix a missed clock-out.',
  audience: 'Shop employees and mechanics',
  group: 'field',
  needs: { path: '/shop' },
  open: { href: '/shop', label: 'Open Shop' },
  parts: [
    { id: 'find', title: 'Where the shop screens are', steps: [
      <>On a phone, press <b>Home</b> on the bottom bar. The big green <b>Clock In</b> button is near the top, under <b>My Plate</b>. It turns red and reads <b>Clock Out</b> while you are on the clock.</>,
      <>Shop Technicians, Mechanics and the Shop Manager also get these squares on the phone home screen: <b>My Tasks</b>, <b>Report Issue</b>, <b>Set Status</b>, <b>Log Shop Time</b> and <b>Repair Tickets</b>. Their bottom bar has <b>Tickets</b> and <b>Shop</b> too.</>,
      <>On a computer, press <b>Maintenance</b> in the menu, then the <b>Shop</b> tile. The <b>Clock In / Out</b> button is at the top right of the Shop page.</>,
      <>The Shop page shows <b>Live Employee Status</b> (who is in, what they are on, and their hours today) and <b>Active Tickets</b>.</>,
      <>There is also a small <b>Clock In</b> or <b>Clock Out</b> button at the top of <b>My Plate</b>. It opens the same clock.</>,
    ], note: <>The <b>Clock In</b> button is on the phone home screen for everyone who signs in. The <b>Live Employee Status</b> list on the Shop page shows Shop Technicians, the Shop Manager, Mechanics, Service Techs and Construction Techs. Crew hours come from the truck log, not from this button.</> },
    { id: 'clock', title: 'Clock in and clock out', steps: [
      <>Press <b>Clock In</b> on the home screen (or <b>Clock In / Out</b> on the Shop page). The clock page opens with your name and the time.</>,
      <>Under <b>Clock into</b>, leave it on <b>Shop / no job</b> for shop work. If you are going to a job, pick it from the list. For a service call you can type the store number in <b>Or store # (service call)</b> instead.</>,
      <>Press the big green <b>Clock In</b> button. A green box shows <b>Clocked In For</b> with a running timer, and <b>Total today</b> shows under it. Your status is set to <b>At Shop</b>.</>,
      <>To change the job while you are on the clock, pick a different one under <b>Working on</b> and press <b>Switch to this job</b>.</>,
      <>At the end of your shift, open the clock again and press the big red <b>Clock Out</b> button.</>,
    ], note: <>Clocking out also stops any ticket timer you left running. You do not have to clock out of the ticket first.</> },
    { id: 'status', title: 'Set your status', steps: [
      <>Press <b>Set Status</b> (a square on the phone home screen, or a button at the bottom of the clock page).</>,
      <>Press what you are doing: <b>At Shop</b>, <b>Working on Ticket</b>, <b>Waiting on Parts</b>, <b>Parts Run</b>, <b>Cleaning Shop</b>, <b>Helping Employee</b>, <b>General Maintenance</b>, <b>Break</b>, <b>Lunch</b>, <b>Meeting</b>, <b>Off Site</b> or <b>Other</b>.</>,
      <>If you pick <b>Working on Ticket</b>, choose the ticket under <b>Which ticket?</b>. The list is the tickets assigned to you.</>,
      <>Type a few words in <b>Note (optional)</b> if it helps, then press <b>Save Status</b>. The button reads <b>Status Updated</b> when it is saved.</>,
    ], note: <>You have to be clocked in. If you are not, the page says &quot;You are not clocked in. Clock in first to set your status.&quot; and the buttons are greyed out. Your status is what the office sees on the Shop page.</> },
    { id: 'tasks', title: 'My Tasks: the tickets assigned to you', steps: [
      <>Press <b>My Tasks</b>. The number on the square is how many open tickets are assigned to you.</>,
      <>Each card shows the ticket number, how urgent it is, the title, the unit, and where the ticket stands.</>,
      <>Press <b>Clock In</b> on a card to start your timer on that ticket. The ticket moves to <b>In Progress</b>, your status becomes <b>Working on Ticket</b>, and the card gets a green outline with &quot;You are clocked in to this ticket&quot;.</>,
      <>Press <b>Clock Out</b> on the card when you stop. The timer stops and the ticket moves to <b>Paused</b>.</>,
      <>Press the ticket title to open the whole ticket.</>,
    ], note: <>The <b>Clock In</b> button on a card only shows after you have clocked in for your shift. Clocking in to a second ticket stops your timer on the first one, so you are only ever timed on one ticket.</> },
    { id: 'ticket', title: 'Work a repair ticket with the labor timer', steps: [
      <>Open the ticket from <b>My Tasks</b> or <b>Repair Tickets</b>. Scroll to the <b>Labor Time</b> box.</>,
      <>Press <b>Clock In to Ticket</b>. A green box shows <b>Clocked In to Ticket</b> with a running timer.</>,
      <>Press <b>Pause Timer</b> to stop for now. The timer stops and the ticket moves to <b>Paused</b>.</>,
      <>Press <b>Clock Out from Ticket</b> when you are done with it for now. The timer stops and the ticket keeps the status it had.</>,
      <>The table under the buttons lists every stretch of work: <b>Employee</b>, <b>Start</b>, <b>End</b> and <b>Duration</b>. <b>Total</b> at the top is all the hours on the ticket.</>,
      <>The buttons at the top of the ticket move it along: <b>Start Work</b>, <b>Pause</b>, <b>Waiting on Parts</b>, <b>Parts Arrived</b>, <b>Resume</b> and <b>Mark Complete</b>. Which ones show depends on where the ticket stands.</>,
      <>To add a photo of the finished work, press <b>Add Completion Photo</b> under <b>Photos &amp; Attachments</b>, then <b>Attach to Ticket</b>. A ticket takes up to 4. To leave a note, type under <b>Comments</b> and press <b>Post Comment</b>.</>,
    ], note: <><b>Start Work</b> at the top only changes where the ticket stands. It does not start your timer. Use <b>Clock In to Ticket</b> so your hours land on the ticket.</> },
    { id: 'general', title: 'Log shop time that is not on a ticket', steps: [
      <>Press <b>Log Shop Time</b> on the phone home screen, or <b>Log Time</b> at the bottom of the clock page.</>,
      <>Pick the <b>Type</b>: <b>General Shop Work</b>, <b>Mowing</b>, <b>General Maintenance</b>, <b>Dispenser Purging</b>, <b>Special Assignment</b>, <b>Break</b>, <b>Lunch</b> or <b>Other</b>. Mowing and General Maintenance are listed once for 225 and once for 861.</>,
      <>Type how long it took in <b>Duration (minutes)</b>. One entry can be up to 480 minutes.</>,
      <>Add a few words in <b>Description (optional)</b> and press <b>Log Time</b>. The entry shows under <b>Recent Entries</b>.</>,
      <>Forgot to run the timer on a ticket? Pick <b>Open Ticket</b> as the type, choose the ticket under <b>Select Ticket</b>, and enter the minutes. They are added to that ticket&rsquo;s labor hours.</>,
    ], note: <>You have to be clocked in to log time. The time is saved as ending now, so log it when you finish the work.</> },
    { id: 'issue', title: 'Report a problem with a vehicle or equipment', steps: [
      <>Press <b>Report Issue</b> on the phone home screen.</>,
      <>Type a short line in <b>What&rsquo;s the issue?</b>. This is the only box you must fill in.</>,
      <>Pick the unit under <b>Which vehicle or equipment?</b>, or leave it on <b>No specific vehicle</b>.</>,
      <>Under <b>How urgent is it?</b> press <b>Normal</b>, <b>High</b>, <b>Critical</b> or <b>Safety</b>. Use <b>Safety</b> when nobody should use the vehicle.</>,
      <>Add what you noticed in <b>Details (optional)</b>, and answer <b>Is it safe to use?</b>. Pick <b>No, DO NOT USE</b> if it is not.</>,
      <>Press <b>Submit Report</b>. A repair ticket is made and opens on your screen.</>,
    ] },
    { id: 'mileage', title: 'Log mileage or hours on a unit', steps: [
      <>Press <b>Maintenance</b>, then <b>Assets</b>, and open the vehicle or machine.</>,
      <>Press <b>Add Mileage</b> at the top of its page. On a machine that runs on an hour meter the button reads <b>Add Hours</b>.</>,
      <>Type the number off the odometer or hour meter in the <b>Reading</b> box.</>,
      <>Check the <b>Date</b>, add a line in <b>Notes (optional)</b> if you want, and press <b>Submit Mileage</b> (or <b>Submit Hours</b>).</>,
    ], note: <>The unit&rsquo;s current reading only moves up. A reading lower than the one on file is saved in the history but does not change the current number.</> },
    { id: 'reminder', title: 'Set your own clock-out reminder', steps: [
      <>Open the clock page and press the line under the clock that starts with <b>Clock-out reminder</b>. It says <b>off</b> until you set one.</>,
      <>Tick <b>Remind me if I am still clocked in at</b> and pick the time.</>,
      <>Tick the days you want it, then press <b>Save</b>. The page says <b>Saved.</b></>,
      <>To turn it off, untick the box and press <b>Save</b>.</>,
    ], note: <>If you are still clocked in at that time you get a phone notification and an email, then again every hour until you clock out.</> },
    { id: 'forgot', title: 'If you forget to clock out', steps: [
      <>After 12 hours on the clock you get a notification: <b>Did you forget to clock out?</b> It comes back every 2 hours. Press it and clock out.</>,
      <>At 18 hours the clock stops itself. You get <b>You were clocked out automatically</b>, and the hours for that shift are on hold until the real time is entered.</>,
      <>To send in the real time, open the clock page and press <b>My time entries: check a shift or send in a correction</b>.</>,
      <>Find the shift. It shows <b>Never clocked out</b> and <b>Needs fixing</b>. Press <b>My time is wrong</b> under it.</>,
      <>Fill in <b>Day</b>, <b>Clock in</b>, <b>Clock out</b> and <b>Unpaid break (min)</b>, and say what happened in <b>What happened</b>. Then press <b>Send to my manager</b>.</>,
      <>The shift now shows <b>Correction sent</b>. Your hours change once a manager approves it. Press <b>Change what I sent in</b> if you need to send different times.</>,
    ], note: <><b>My time is wrong</b> works on any of your own shifts from the last 30 days that is clocked out and not yet approved, not only a missed clock-out. Clocking out 18 hours or more after you clocked in is treated the same as a missed clock-out.</> },
    { id: 'wrong', title: 'When something is wrong', steps: [
      <>No <b>Clock In</b> button on a ticket, or the boxes on <b>Log Shop Time</b> are greyed out: you are not clocked in for your shift. Clock in first.</>,
      <>&quot;No tickets assigned to you.&quot; on <b>My Tasks</b>: nothing is assigned to you yet. Ask the Shop Manager to assign the ticket.</>,
      <>&quot;Possible duplicate of...&quot; when you report an issue: a ticket with that title is already open. Open that ticket and add a comment. If your problem really is different, reword the title and send it again.</>,
      <>&quot;That entry is already approved. Ask your manager to change it.&quot;: an approved shift can only be changed by a manager.</>,
      <>&quot;You are still clocked in on that entry. Clock out first.&quot;: clock out, then send the correction.</>,
      <>No reminder on your phone: notifications have to be switched on for that phone. You still get the email.</>,
    ] },
  ],
}
