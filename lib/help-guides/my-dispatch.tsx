import type { WrittenGuide } from './types'

// Technical Help > My Dispatch and the Daily Update. Written from app/(app)/my/dispatch/page.tsx, the dispatch strip on
// app/(app)/mobile/page.tsx, lib/crew-dispatch.ts + lib/crew-dispatch-send.ts (the alert and the email),
// app/(app)/mobile/daily-update/page.tsx, components/construction/daily-update-form.tsx and addDailyUpdate in
// app/(app)/construction/actions.ts. Keep it in step with those screens.

export const guide: WrittenGuide = {
  slug: 'my-dispatch',
  title: 'My Dispatch and the Daily Update',
  summary: 'Where you are going tomorrow, what time to be at the shop and what to bring, then how to send the office your daily update at the end of the day.',
  audience: 'Construction crews',
  group: 'field',
  needs: { path: '/my' },
  open: { href: '/my/dispatch', label: 'Open My Dispatch' },
  parts: [
    { id: 'alert', title: 'The alert and the email you get', steps: [
      <>When the office dispatches your crew, you get three things: a line under the bell (<b>Notifications</b>), an alert on your phone if you turned notifications on, and an email.</>,
      <>The title reads like this: <b>Dispatch Friday, 12/4/26: 33244 at 6:00</b>. That is the day, the site, and the time to be at the shop.</>,
      <>Under it: <b>Be at the shop at</b> the time, <b>Lead:</b> the lead&rsquo;s name, and the instructions.</>,
      <>The email has the whole card: <b>Date</b>, <b>Site</b>, <b>Address</b>, <b>Shop spot time</b>, <b>Foreman / Lead</b>, <b>Team</b>, <b>Truck / Trailer / Equipment</b>, <b>Tools / Parts / Supplies</b>, <b>Instructions</b> and <b>Goals for the day</b>.</>,
      <>Press the alert, the line under the bell, or <b>View in RP Intelligence</b> in the email. All three open <b>My Dispatch</b>.</>,
    ], note: <>The lead and everyone on the team get the same alert and email. If the office changes your card and dispatches it again, you get a new one. Go by the newest.</> },
    { id: 'open', title: 'Open My Dispatch', steps: [
      <>On your phone, open <b>Home</b>. When you have a dispatch, a strip near the top says <b>Today&rsquo;s dispatch</b> (or <b>Dispatch</b> and the day, if it is for a later day) with the site and <b>shop at</b> the time.</>,
      <>Press that strip. <b>My Dispatch</b> opens.</>,
      <>No strip on Home? Then nothing has been dispatched to you yet. You can still open the page from the alert, the bell or the email.</>,
    ], note: <>There is no menu entry for My Dispatch. The strip on Home, the bell and the email are the ways in. Anyone who signs in can open it, and it only ever shows your own dispatches.</> },
    { id: 'read', title: 'Read your dispatch', steps: [
      <>Each day you are dispatched for has its own box, with the day across the top. Today&rsquo;s box has a green <b>Today</b> tag.</>,
      <>The big line is the site number and <b>shop at</b> the time. That time is when to be at the shop, not at the site.</>,
      <>Under it is the site address. Press the address to open it in Maps for directions.</>,
      <><b>Lead</b> is who runs the crew that day. <b>Team</b> is everyone else going.</>,
      <><b>Trucks / equipment</b> is what to take. <b>Tools / supplies</b> is what to load before you leave the shop.</>,
      <><b>Instructions</b> is what the office wants done and how. <b>Goals</b> is what should be finished by the end of the day.</>,
      <>If there is a <b>Reminder</b> line, it tells the lead to complete the Tool Box Talk Sheet and the Site Sign In / Sign Out Sheet through the day.</>,
    ], note: <>A line only shows when the office filled it in. No <b>Tools / supplies</b> line means nothing was listed, not that you need nothing: ask the lead if you are unsure.</> },
    { id: 'days', title: 'Today, the days ahead, and changes', steps: [
      <>The page lists today first, then the days ahead, soonest first. Days that have passed drop off.</>,
      <>You only see a day after the office has dispatched it. A day they are still working on does not show.</>,
      <>The page always shows what the office last saved for a dispatched day. Look at it again in the morning before you leave, in case something changed overnight.</>,
      <>There is nothing to press to accept or answer a dispatch. If something is wrong (wrong site, you are off that day), call the office or your lead.</>,
    ] },
    { id: 'update', title: 'Daily Update: open it and pick the job', steps: [
      <>At the end of the day, open <b>Home</b> on your phone and press the <b>Daily Update</b> square.</>,
      <>In <b>Job</b>, press <b>Pick a job…</b> and choose the job you worked on. Jobs are listed by site number, with the start of the scope after it.</>,
      <><b>Date</b> is already set to today. Change it only if you are sending an update for another day.</>,
    ], note: <>The <b>Daily Update</b> square shows for a Construction Tech and for the construction office (Owner, Manager, Construction Manager, Construction Superintendent, Construction Administrator). The list only has jobs that are Scheduled, In-Progress, Return Needed or On Hold.</> },
    { id: 'fill', title: 'Daily Update: what to fill in', steps: [
      <><b>Ticket / PO image</b>: press it and take a picture of the paper ticket or PO, or pick one you already took. A PDF works too.</>,
      <><b>Job photos</b>: press it and pick the pictures from the job. You can pick several at once.</>,
      <><b>Work performed</b>: type what the crew did today, in plain words.</>,
      <><b>Techs on the job</b>: type a name in <b>Tech name</b>, initials in <b>Init.</b> and hours in <b>Hrs</b>. Press <b>Add tech</b> for each other person on the crew. The X at the end of a row takes that row off.</>,
      <>Check <b>Man-hours</b> at the top right of the tech list. It adds up everyone&rsquo;s hours as you type.</>,
      <><b>Notes (optional)</b>: anything else the office should know, like a part that is still needed or a reason to come back.</>,
    ], note: <>A tech row only counts when it has a name. Hours typed on a row with no name are not sent. You need at least the work performed or one tech before it will save.</> },
    { id: 'send', title: 'Daily Update: send it', steps: [
      <>Press <b>Save daily update</b>. The button says <b>Saving…</b> while the pictures go up. Stay on the page until it finishes.</>,
      <>When it is in, the screen says <b>Daily update sent</b> with the job and the time.</>,
      <>Press <b>File another</b> if you worked a second job today, or <b>Done</b> to go back to Home.</>,
      <>The office sees it on the job under <b>Daily Updates</b>, with the ticket, the photos, the techs and the hours.</>,
    ], note: <>You cannot change or delete an update from your phone after it is sent. If you sent something wrong, tell the office and they can remove it.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <><b>Nothing has been dispatched to you for today or the days ahead.</b> The office has not dispatched you yet, or you are not on a crew card. Ask the office.</>,
      <>You got the email but My Dispatch is empty: the card may have you under a different email than the one you sign in with. Tell the office so they can pick you from their list of people.</>,
      <>No <b>Daily Update</b> square, or the page says <b>Daily updates are for the construction crews. Ask the office to turn it on for you.</b> Your login is not set as a construction tech. Ask the office.</>,
      <><b>No active jobs right now.</b> or your job is not in the list: the job has not been moved to Scheduled or In-Progress yet. Ask the office to schedule it. The same goes for <b>That job is not active. Ask the office to schedule it.</b></>,
      <><b>Pick a job first.</b> Choose the job at the top. <b>Add a work description or at least one tech.</b> Type what was done, or add a tech with a name.</>,
      <><b>Ticket upload failed</b> or <b>Photo upload failed</b>: the written part of your update was already saved. Do not send the whole thing again. Get to better signal and tell the office which pictures are missing.</>,
    ] },
  ],
}
