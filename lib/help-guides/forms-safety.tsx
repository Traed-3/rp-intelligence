import type { WrittenGuide } from './types'

// Technical Help > Safety and vehicle forms. Written from app/(app)/forms/{pre-trip,jsa,accident,job-ticket} (page.tsx,
// [id]/page.tsx, actions.ts), components/forms/{pretrip-form,jsa-form,accident-form,job-ticket-form,form-bits}.tsx,
// components/svc/signature-pad.tsx and lib/{pretrip,jsa,accident,job-tickets}.ts. Keep it in step with those screens.

export const guide: WrittenGuide = {
  slug: 'forms-safety',
  title: 'Safety and vehicle forms: Pre-Trip, JSA, Accident Report, Job Ticket',
  summary: 'The daily truck walk-around, the Job Safety Analysis the crew signs, the accident report, and the job ticket a manager signs. Start one, save it, sign it, finish it and get the PDF.',
  audience: 'Construction techs and service techs',
  group: 'field',
  needs: { nav: ['/forms'] },
  open: { href: '/forms', label: 'Open Forms' },
  parts: [
    { id: 'open', title: 'Get to Forms', steps: [
      <>On a phone, press the big <b>Forms</b> button on the home screen, or <b>Forms</b> on the bar at the bottom. On a computer, press <b>Forms</b> in the menu.</>,
      <>Press the tile for the form you need: <b>Pre-Trip Inspection</b>, <b>JSA: Job Safety Analysis</b>, <b>Accident Report</b> or <b>Job Ticket</b>.</>,
      <>Each tile opens a list. The top of the page starts a new one. Under it are the ones already started, each with a tag such as <b>draft</b> or <b>done</b>. Press a line to open it again.</>,
      <>Techs see the forms they started themselves. The construction office sees everyone&rsquo;s.</>,
    ], note: <>Forms is for service techs, construction techs and the construction office. Mechanics and shop employees do not have it.</> },

    { id: 'pretrip', title: 'Pre-Trip Inspection: fill it in', steps: [
      <>Press the <b>Pre-Trip Inspection</b> tile, then <b>New vehicle inspection</b> or <b>New trailer inspection</b>.</>,
      <>Type the <b>Vehicle number</b> or <b>Trailer number</b>. The box offers the company&rsquo;s unit numbers as you type. A trailer also has an <b>Equipment</b> box for what is on it.</>,
      <>Go down the <b>Checklist</b>. On every line tap <b>OK</b>, <b>Remark</b> or <b>N/A</b>. Tap the same button again to take the mark off.</>,
      <>The bar over the checklist counts how many lines are marked. When only good lines are left, press <b>Mark the rest OK</b>.</>,
      <>If you marked any line <b>Remark</b>, say what is wrong in the <b>Remarks</b> box.</>,
      <>Check the <b>Date</b> and <b>Checked by</b> at the bottom.</>,
    ] },

    { id: 'pretripdone', title: 'Pre-Trip Inspection: save, sign and finish', steps: [
      <>Press <b>Save</b> to keep it as a draft. You can leave and come back to it from the list.</>,
      <>Signing is optional on this form. To sign, draw in the <b>Signature (optional)</b> box with your finger and press <b>Save signature (optional)</b>.</>,
      <>Press <b>Finish inspection</b>. If a yellow box says <b>Saved. Fill these in to finish:</b>, do what it lists and press it again.</>,
      <>The finished screen has <b>Open / print PDF</b> and <b>Download PDF</b>. To send it to someone, type their address under <b>Email the PDF to (comma-separated)</b> and press <b>Email PDF</b>.</>,
      <>Made a mistake? Press <b>Reopen to change</b>, fix it, and finish again.</>,
    ], note: <>To finish, it needs the number, the date, who checked it, a mark on every line, and Remarks when any line is marked Remark. Repairs should be made before the vehicle is used.</> },

    { id: 'jsa', title: 'JSA: start today’s and pick the work', steps: [
      <>Do one JSA for each site each day, before work starts. Press the <b>JSA: Job Safety Analysis</b> tile.</>,
      <>In <b>Find the site: store number, street, city or brand</b>, start typing and tap the site in the list. Then press <b>Start today&rsquo;s JSA</b>.</>,
      <>In the <b>Job</b> block, check the site, the <b>Date</b> and <b>Prepared by (crew lead)</b>.</>,
      <>Under <b>Today&rsquo;s work: pick every sheet that applies</b>, tap each kind of work the crew is doing. A picked sheet turns dark with a check mark. Tap it again to take it off.</>,
      <>The picked sheets show under <b>Tasks, hazards and controls: go over these with the crew</b>. Press <b>Show</b> on a sheet to read its tasks, hazards and controls out loud.</>,
      <>For something the sheets do not cover, such as traffic through the lot or overhead lines, press <b>+ Add a hazard</b> and fill in <b>Task</b>, <b>Hazard</b> and <b>Control</b>.</>,
      <>Look at <b>Required today</b> for the PPE, training and chemicals, then press <b>Save</b>.</>,
    ], note: <>Press <b>Save</b> after you change the sheets and before anyone signs, so the crew signs what is on the screen.</> },

    { id: 'jsasign', title: 'JSA: the crew signs, then finish', steps: [
      <>Scroll to <b>Crew sign-in</b>. Hand the phone to the first person.</>,
      <>They type their name under <b>Next person: print your name, then sign</b>. Names of employees come up as they type.</>,
      <>They sign in the box with a finger and press <b>Save signature</b>. Their name, the time and the signature go on the list, and the box clears for the next person.</>,
      <>Wrong name or a bad signature? Press <b>Remove</b> beside that person and have them sign again.</>,
      <>When everyone has signed, press <b>Finish JSA</b>.</>,
      <>The finished screen has <b>Open / print PDF</b>, <b>Download PDF</b> and the <b>Email PDF</b> box. It only goes to the addresses you type.</>,
    ], note: <>To finish, a JSA needs the site, who prepared it, at least one sheet or site-specific hazard, and at least one signature. Before finishing, <b>Preview / print PDF</b> at the top prints the sheet with blank lines to sign by hand.</> },

    { id: 'jsanext', title: 'JSA: late arrivals and the next day', steps: [
      <>Someone showed up after you finished? Open the JSA and press <b>Reopen to change</b>.</>,
      <>Have them type their name and sign under <b>Crew sign-in</b>, then press <b>Finish JSA</b> again.</>,
      <>Same job tomorrow? Open the finished JSA and press <b>Same job, new day</b>. It copies the site, the sheets, the site-specific hazards and the notes onto a new JSA with today&rsquo;s date.</>,
      <>Nobody is signed on the copy. Go over it with the crew again and have everyone sign.</>,
    ] },

    { id: 'accident', title: 'Accident Report: fill it in', steps: [
      <>Call management first. Then fill the report out the same day, as soon as it is safe to.</>,
      <>Press the <b>Accident Report</b> tile, then <b>New accident report</b>.</>,
      <>Fill in each section: <b>Employee and vehicle</b>, <b>Reported to management</b>, <b>What happened</b>, <b>Injuries</b>, <b>Other vehicle</b>, <b>Other property</b>, <b>Police</b> and <b>Witnesses</b>.</>,
      <>Some questions are <b>Yes</b> / <b>No</b> buttons, such as <b>Was another vehicle involved?</b> Tapping <b>Yes</b> opens more questions under it.</>,
      <>If no company vehicle was involved, type N/A in <b>Truck / equipment number</b>.</>,
      <>Press <b>Save</b> any time. The report stays a draft in the list until you submit it.</>,
    ], note: <>Changing a <b>Yes</b> to <b>No</b> clears what you typed under it. Do not admit fault or talk about the accident with anyone except the police, management and our insurance company.</> },

    { id: 'accidentdone', title: 'Accident Report: photos, signature and submit', steps: [
      <>In the photos box, press <b>Take photo</b> to use the camera, or <b>From roll</b> to pick pictures you already took.</>,
      <>Get every vehicle from all four sides, close-ups of the damage, the other driver&rsquo;s license plate and insurance card, and the scene. A report holds up to 24 photos. The trash can on a picture deletes it.</>,
      <>Sign in the <b>Employee signature</b> box and press <b>Save employee signature</b>. <b>Re-sign</b> lets you sign again.</>,
      <>Scroll back up to the buttons under the questions and press <b>Submit report</b>. A yellow box that says <b>Saved. Fill these in to submit:</b> lists anything still missing.</>,
      <>Submitting emails the PDF to the office by itself. The screen then says who it was emailed to and when.</>,
      <>To send it to someone else, such as the insurance agent, type the address under <b>Send the PDF again, or to someone else (comma-separated)</b> and press <b>Email PDF</b>.</>,
    ], note: <>Once it is submitted, a tech cannot change it. Ask the office: the construction office can press <b>Reopen to change</b>, and submitting again emails the updated report.</> },

    { id: 'ticket', title: 'Job Ticket: fill it in', steps: [
      <>Press the <b>Job Ticket</b> tile, then <b>New job ticket</b>.</>,
      <>Check the <b>Date</b> and <b>Tech</b>.</>,
      <>In <b>Pull from a project or work order</b>, type the site number, job number, work order number, street or customer, and tap the right line. It fills in <b>Job / site #</b>, <b>Work order #</b>, <b>Customer</b> and <b>Location</b>. <b>Change</b> lets you pick a different one.</>,
      <>Nothing matches? Type those four boxes yourself.</>,
      <>Write what was done in <b>Work performed</b>.</>,
      <>Under <b>Crew and hours</b>, put each person&rsquo;s name and hours. Press <b>Add crew member</b> for the next person. The total man-hours show on the right.</>,
      <>List what you used in <b>Materials used</b>, then press <b>Save draft</b>.</>,
    ] },

    { id: 'ticketsign', title: 'Job Ticket: sign it and send it to the manager', steps: [
      <>Sign in the <b>Tech signature</b> box under the ticket and press <b>Save tech signature</b>. <b>Re-sign</b> lets you sign again while it is still a draft.</>,
      <>Press <b>Send for manager signature</b>. The ticket locks and its tag changes to <b>Needs manager signature</b>.</>,
      <>If the manager is with you, hand them the phone. In the <b>Manager signature</b> box they type their <b>Name</b> and title, sign, and press <b>Save manager signature</b>.</>,
      <>If the manager is not there, you are done for now. They sign it from their own phone or computer.</>,
      <>Once it is signed the tag says <b>Signed</b>, and the ticket shows <b>Open / print PDF</b>, <b>Download PDF</b> and the <b>Email PDF</b> box.</>,
    ], note: <>It cannot go to the manager until it has the job or site, the work performed, the tech&rsquo;s name and the tech&rsquo;s signature. <b>Reopen to change</b> at the bottom turns it back into a draft. On a signed ticket that clears the manager&rsquo;s signature, so they have to sign again.</> },

    { id: 'manager', title: 'Job Ticket: for the manager who signs', steps: [
      <>Owners, managers, construction managers, construction admins and shop managers can sign as the manager from their own login.</>,
      <>Open <b>Forms</b> and press the <b>Job Ticket</b> tile. Tickets from the techs wait at the top under <b>Waiting on your signature</b>.</>,
      <>Press a ticket and read it. <b>Preview PDF</b> at the top shows how it will print.</>,
      <>Sign in the <b>Manager signature</b> box and press <b>Save manager signature</b>. On your own login your name goes on by itself.</>,
      <>Something is wrong on the ticket? Do not sign. Press <b>Reopen to change</b> at the bottom, or tell the tech to. It goes back to a draft to be fixed and sent again.</>,
    ] },

    { id: 'trouble', title: 'When something is wrong', steps: [
      <>You left in the middle: nothing saved is lost. Open <b>Forms</b>, press the same tile, and press the line tagged <b>draft</b>. Anything typed after your last <b>Save</b> is not kept, so press <b>Save</b> before you put the phone away.</>,
      <>&quot;Sign in the box first.&quot;: you pressed the save signature button with nothing drawn. Sign with your finger, then press it again. <b>Clear</b> wipes the box.</>,
      <>&quot;Type your name above first.&quot; on a JSA: the person signing has to type their name before they press <b>Save signature</b>. If it says they already signed, their name is on the list.</>,
      <>&quot;The tech has to sign and send the ticket first.&quot;: the job ticket is still a draft. The tech signs and presses <b>Send for manager signature</b>.</>,
      <>&quot;This inspection is finished. Reopen it to make changes.&quot; (or report, JSA, ticket): press the reopen button first.</>,
      <>Red words on a submitted accident report saying the automatic email did not go out: press <b>Email PDF</b> under it (the office addresses are already filled in) and call the office.</>,
      <>Started one by mistake? Open the draft and press <b>Delete this draft</b> at the bottom. A finished form has to be reopened before it can be deleted.</>,
    ] },
  ],
}
