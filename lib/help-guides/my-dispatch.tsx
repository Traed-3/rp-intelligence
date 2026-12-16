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
    { id: 'update', title: 'Daily Project Update: open it and pick the job', steps: [
      <>At the end of the day, open <b>Forms</b> and press <b>Daily Project Update</b>. The <b>Daily Update</b> square on your phone&rsquo;s Home opens the same form.</>,
      <>Under <b>1. The job</b>, press <b>Pick a job…</b> and choose the job you worked on. Jobs are listed by site number, with the start of the scope after it.</>,
      <><b>Date worked</b> is already set to today. Change it only if you are sending an update for another day.</>,
      <><b>What this update is (optional)</b>: a few words that go in the email subject, like <b>day 3</b> or <b>RUL drop tube</b>.</>,
    ], note: <>The form is for a Construction Tech and for the construction office (Owner, Manager, Construction Manager, Construction Superintendent, Construction Administrator). The list only has jobs that are Scheduled, In-Progress, Return Needed or On Hold.</> },
    { id: 'fill', title: 'Daily Project Update: what to fill in', steps: [
      <><b>What was done</b>: type what the crew did today, in plain words. One line per thing works well.</>,
      <><b>Return trip needed?</b> Press <b>No, done for now</b> or <b>Yes, return needed</b>. With Yes, type what the return trip is for and the parts or material needed in the box under it.</>,
      <><b>3. Crew and hours on site</b>: your name is already on the first row. Type the hours in <b>Hrs</b>. Press <b>Add crew member</b> for each other person. The X at the end of a row takes that row off.</>,
      <>Check <b>Man-hours</b> at the top right of the crew list. It adds up everyone&rsquo;s hours as you type.</>,
      <><b>Job photos</b>: press it and pick the pictures from the job. You can pick several at once, up to 12. The X on a picture&rsquo;s name takes it off.</>,
      <><b>Picture of today&rsquo;s ticket (optional)</b>: take a picture of the paper ticket, or pick one you already took.</>,
      <><b>Notes for the office (optional)</b>: anything else the office should know.</>,
    ], note: <>A crew row only counts when it has a name. You need the job, what was done and an answer to Return trip needed before it will save.</> },
    { id: 'send', title: 'Daily Project Update: save and email it', steps: [
      <>Under <b>5. Email the update</b>, <b>Email this update when I save it</b> is already ticked and <b>Email to</b> already holds the Construction Department mailbox. To send it to someone else in the company too, type their address after a comma. It only goes to company email.</>,
      <><b>Subject</b> under the box shows how the email will be titled: the site number, the word update, and what you typed in <b>What this update is</b>.</>,
      <>Press <b>Save and email update</b>. The button says <b>Saving the update…</b>, then <b>Uploading photo 1 of 6…</b>, then <b>Emailing the update…</b>. Stay on the page until it finishes.</>,
      <>When it is in, the screen says <b>Daily update saved</b> and who it was emailed to. The photos and the ticket go with the email.</>,
      <>Press <b>File another</b> if you worked a second job today, or <b>Done</b> to go back to Forms.</>,
      <>The office sees it on the job under <b>Daily Updates</b>, with the ticket, the photos, the crew and the hours. Your own are listed under <b>My updates</b> at the bottom of the form.</>,
    ], note: <>You cannot change or delete an update after it is saved. If you sent something wrong, tell the office and they can remove it. You do not need to email the same update yourself as well.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <><b>Nothing has been dispatched to you for today or the days ahead.</b> The office has not dispatched you yet, or you are not on a crew card. Ask the office.</>,
      <>You got the email but My Dispatch is empty: the card may have you under a different email than the one you sign in with. Tell the office so they can pick you from their list of people.</>,
      <>No <b>Daily Update</b> square, or the page says <b>Daily project updates are for the construction crews. Ask the office to turn it on for you.</b> Your login is not set as a construction tech. Ask the office.</>,
      <><b>No active jobs right now.</b> or your job is not in the list: the job has not been moved to Scheduled or In-Progress yet. Ask the office to schedule it. The same goes for <b>That job is not active. Ask the office to schedule it.</b></>,
      <><b>Pick the job.</b> Tap the Job box at the top and choose the job by its site and WO #. <b>Type what was done today.</b> Fill in What was done. <b>Answer &ldquo;Return trip needed?&rdquo;</b> Press No or Yes.</>,
      <><b>Photo 2 did not upload</b> or <b>The ticket did not upload</b>: the written part of your update was already saved. Do not send the whole thing again. Get to better signal and tell the office which pictures are missing.</>,
      <><b>The email did not go.</b> The update is still saved on the job. Check the address in the box and press <b>Send the email again</b>.</>,
    ] },
  ],
}
