import type { WrittenGuide } from './types'

// Technical Help > Survey and test forms on your phone. Written from app/(app)/forms (page.tsx, site-survey, twist-lok,
// opw-warranty, droptube, tank-charts), app/(app)/construction/surveys (+ tests), components/forms/* and
// components/construction/{survey-sump-card,containment-item-card,containment-finish}.tsx. Keep it in step with those screens.

export const guide: WrittenGuide = {
  slug: 'forms-surveys',
  title: 'Fill out survey and test forms on your phone',
  summary: 'Site surveys, ICON boot surveys, hydrostatic and spill bucket tests, Twist-Lok, OPW warranty, droptube and tank charts: start one, add photos, come back to a draft, finish and get the PDF.',
  audience: 'Construction techs and service techs',
  group: 'field',
  needs: { nav: ['/forms', '/construction/surveys'] },
  open: { href: '/forms', label: 'Open Forms' },
  parts: [
    { id: 'open', title: 'Get to Forms', steps: [
      <>On a phone, press the big <b>Forms</b> button on the home screen, or <b>Forms</b> on the bar at the bottom. On a computer, press <b>Forms</b> in the menu.</>,
      <>Each form is a tile. Press the tile to open that form&rsquo;s list. This guide covers <b>Site Surveys</b>, <b>ICON Fittings Survey</b>, <b>Hydrostatic Test Report</b>, <b>Spill Bucket &amp; Overfill Tests</b>, <b>Twist-Lok Survey</b>, <b>OPW Warranty Registration</b>, <b>Droptube Installation</b> and <b>Tank Charts</b>.</>,
      <>Every list works the same way: a box at the top to start a new one, and under it the ones already started, each tagged <b>draft</b> or <b>done</b>. Press a line to open it.</>,
      <>Techs see the forms they started themselves. The construction office sees everyone&rsquo;s.</>,
    ], note: <>Forms is for service techs, construction techs and the construction office. Mechanics and shop employees do not have it.</> },

    { id: 'site', title: 'Site Survey: start it and fill it in', steps: [
      <>Press the <b>Site Surveys</b> tile. In <b>Find the site: store number, street, city or brand</b>, start typing. Sites that match list underneath: tap the right one. The line under the box turns green and shows the name and address.</>,
      <>Press <b>Start a site survey</b>. A site that is not in the list still works: the survey starts with the number you typed and you type the address. You can also leave the box blank.</>,
      <>Check the top block: <b>Site #</b>, <b>Brand / name</b>, <b>Survey date</b>, <b>Address</b>, <b>Surveyed by</b> and <b>Company</b>.</>,
      <>Each dark bar is a section, such as <b>Tanks</b>, <b>STP sumps</b>, <b>Dispensers</b> or <b>Items of concern</b>. Press a bar to open or close it.</>,
      <>In a list section press <b>Add a tank</b> (or sump, bucket, dispenser and so on), fill in the card, then <b>Add another</b>. <b>Copy the last one</b> starts the next card with the same answers.</>,
      <>On a sump or UDC card, add one line for each pipe or conduit with the <b>Product</b>, <b>Vapor / vent</b> and <b>Conduit</b> buttons.</>,
      <>Something the form has no box for? Press <b>Add a field this form does not have</b>, then type what it is and the answer.</>,
    ], note: <>The survey saves itself a couple of seconds after you stop typing. The bar at the bottom says <b>All changes saved</b>, <b>Saving…</b> or <b>Not saved yet</b>. Press <b>Save</b> before you put the phone away.</> },

    { id: 'sitedone', title: 'Site Survey: photos, site plan and finish', steps: [
      <>Every section and every card has a <b>Photos</b> box. Press <b>Camera</b> to take pictures now, or <b>From the roll</b> to pick ones you already took.</>,
      <>The small tags under those buttons, such as <b>+ Front of building</b>, are the pictures that section should have. Tap a tag, take the picture, and the tag turns green with a check mark.</>,
      <>Type under a picture to give it a caption. The trash can on a picture deletes it.</>,
      <>Under <b>Site plan</b>, press <b>Get the picture</b> to pull up the view from above, then <b>Scan the picture</b> to have the shapes drawn for you. No picture? Press <b>Draw from the survey (no picture)</b>, or add shapes by hand.</>,
      <>When it is all in, press <b>Finish survey</b>. If something is missing, a yellow box says <b>Saved. Fill these in to finish:</b> and lists it.</>,
      <>A finished survey shows <b>Open / print PDF</b>, <b>Download PDF</b> and a box to <b>Email PDF</b>. <b>Reopen to change</b> turns it back into a draft.</>,
    ], note: <>To finish, a site survey needs the site number, the address, who surveyed it, and at least one tank, sump, bucket or dispenser, or a photo.</> },

    { id: 'icon', title: 'ICON boot survey: start one', steps: [
      <>Press the <b>ICON Fittings Survey</b> tile. The page is called <b>ICON Fittings Survey</b>.</>,
      <>In the <b>New field survey</b> box, leave <b>Survey type</b> on <b>ICON Fittings Survey</b>. The other types say <b>(coming soon)</b>.</>,
      <>Tap the box under <b>Job (fills site, brand and address)</b> and pick the job. Each job shows its site and WO # on top, with the job #, stage and what the job is underneath; a site with two open jobs says so. Type a site, WO # or a word of the job in the search box to find it. No job yet? Leave it and type <b>Site #</b>, <b>Brand / name</b> and <b>Address</b> yourself.</>,
      <>Pick the <b>First sump type</b>: <b>UDC (dispenser)</b>, <b>STP (tank sump)</b> or <b>Other (vent / probe / transition)</b>. In <b>Number / product</b> put the dispenser numbers or the product, for example 1/2 or RUL.</>,
      <>Check <b>Date</b>, <b>Tech</b>, <b>Tech phone</b> and <b>Tech email</b>, then press <b>Start survey</b>.</>,
    ] },

    { id: 'sumps', title: 'ICON boot survey: each sump, its photos, and finish', steps: [
      <>Each sump is its own card. Tap the answers for <b>Sump type</b>, <b>Material</b>, <b>Wall</b> and <b>Active water leak?</b>.</>,
      <>Under <b>Worksheets for this sump</b>, <b>Fittings (entry boots)</b> is already on. Tap <b>Tank sump lid</b> or <b>Structural damage</b> if the sump needs those too.</>,
      <>Fill one row for each entry: <b>Fitting</b>, <b># bolts</b>, <b>Pipe mfr &amp; size</b>, <b>Pipe OD</b> and <b>Notes</b>. Press <b>add P2</b>, <b>add V1</b> or <b>add C1</b> for another product, vapor or conduit entry.</>,
      <>Press <b>Save this sump</b>. The button turns gray and says <b>Saved</b>. Each sump is saved by its own button, so press it before you move to the next card.</>,
      <>For photos, pick the entry under <b>For entry</b> (or leave <b>whole sump</b>), type a <b>Caption</b>, then press <b>Camera</b> or <b>Roll</b>. The pictures upload as soon as you pick them.</>,
      <>For the next sump, use <b>Add another sump</b> at the bottom: pick the type and number, then press <b>+ Sump</b>.</>,
      <>When every sump is saved, press <b>Finish survey → PDF</b>. Before that, <b>Preview PDF</b> at the top shows how it will print. After, <b>Open PDF</b> shows it and <b>Reopen</b> lets you change it.</>,
      <>Need a second version, or a head start on a similar site? Press <b>Duplicate</b> at the top of the survey. It makes a new draft with the same site, sumps, entries and photos that you can change, and leaves the original alone.</>,
    ], note: <>Finishing builds the ICON PDF with the photos and files it on the job. The office sends it to ICON: you do not email it yourself.</> },

    { id: 'tests', title: 'Hydrostatic and spill bucket tests: start one', steps: [
      <>Press the <b>Hydrostatic Test Report</b> or the <b>Spill Bucket &amp; Overfill Tests</b> tile. Both open the same page, <b>Sump - UDC - Spill Bucket Hydro/Vacuum Test Reports</b>. You can also get there from Field Surveys with the green <b>Sump / UDC / Spill Bucket Tests</b> button.</>,
      <>In the <b>New test</b> box, tap the box under <b>Job (fills site, facility and address)</b> and pick the job: each one shows its site and WO #, then the job #, stage and what the job is, so two jobs at one site are easy to tell apart. Or type <b>Site #</b>, <b>Facility name</b> and <b>Address (street, city, ST zip)</b>.</>,
      <>Leave <b>Form</b> on <b>Auto from the site address</b>. A Maryland site prints on the MDE form. Every other state prints on the RPS hydro form.</>,
      <>Pick the <b>First item</b>, such as <b>Spill bucket</b>, <b>Stage I (vapor) bucket</b>, <b>Dispenser sump (UDC)</b> or <b>STP sump</b>, and its <b>Number / product</b>.</>,
      <>Check the <b>Test date</b> and press <b>Start test</b>.</>,
    ], note: <>If the app cannot tell the state from the address, it will not start. Pick <b>Maryland</b> or <b>Any other state</b> under <b>Form</b> and press <b>Start test</b> again.</> },

    { id: 'testdone', title: 'Tests: readings, signature and finish', steps: [
      <>Open <b>Facility, owner and tester</b>, fill it in, and press <b>Save facility and tester</b>. A Maryland test needs your MDE cert number here.</>,
      <>On each item card, read the green line first. It tells you how high to fill and how long to wait.</>,
      <>Fill in the <b>Readings</b>. The <b>Now</b> button beside <b>Start time</b> and <b>End time</b> puts in the time for you. <b>Change</b> is worked out from the start and end readings.</>,
      <>Tap <b>PASS</b> or <b>FAIL</b> under <b>Test result</b>, then press the <b>Save</b> button at the bottom of that card. It shows <b>Not saved yet</b> until you do.</>,
      <>For the next bucket or sump, use <b>Add another</b>: pick what it is and its number, then press <b>+ Add</b>.</>,
      <>Sign with your finger in the <b>Tester signature</b> box and press <b>Save tester signature</b>. <b>Clear</b> wipes the box. <b>Re-sign</b> lets you sign again.</>,
      <>Check the addresses under <b>Email the PDF to (comma-separated)</b>, then press the green <b>Finish</b> button. It makes the PDF, files it on the job, and emails it.</>,
    ], note: <>A yellow line that starts <b>Still needed:</b> lists what is missing before you can finish. In Maryland, a failed test must be reported to MDE within 2 hours.</> },

    { id: 'twist', title: 'Twist-Lok survey', steps: [
      <>Press the <b>Twist-Lok Survey</b> tile, find the site in the box, and press <b>Start a survey</b>. Do one survey for each sump.</>,
      <>Take the lid off the sump first. The two drawings under <b>Where to measure</b> show where A through E go. The one you are typing lights up on the drawing.</>,
      <>Type the five <b>Measurements</b> in inches. 36, 36.5 and 36 1/2 all work.</>,
      <>Under <b>Sump information</b>, fill in <b>Survey by (print name)</b>, the store, <b>Sump identification</b>, and tap <b>Fiberglass</b> or <b>Plastic</b>. Check the <b>Contact information</b> block.</>,
      <>Press <b>Save</b>. Then sign in the <b>Signature</b> box under the form and press <b>Save signature</b>.</>,
      <>Press <b>Finish survey</b>. On the finished screen, <b>Add another sump at this site</b> starts the next one with the store, sump type and contact already filled in.</>,
    ], note: <>A yellow box under the measurements is a warning to look twice, for example when two numbers do not fit together. It does not stop you from finishing.</> },

    { id: 'opw', title: 'OPW warranty registration', steps: [
      <>Press the <b>OPW Warranty Registration</b> tile, find the site in the box, and press <b>Start a registration</b>. Do one for each installation.</>,
      <>Check <b>Installation site</b>: the site, the address, the <b>Installation date</b> and the <b>Distributor</b>. The <b>Contractor</b> block carries over from your last registration.</>,
      <>Answer the sections that were part of the job by tapping <b>Yes</b> or <b>No</b> on each line. A section that was not part of the job stays blank. Tap an answer again to clear it.</>,
      <>Under <b>Flexible Piping</b>, tap the pipe size, the type of piping, the fittings and the fuel, and type the <b>Pipe date code (printed on the pipe)</b>.</>,
      <>Press <b>Save</b>. Then sign in the <b>Contractor&rsquo;s signature</b> box under the form and press <b>Save signature</b>.</>,
      <>Press <b>Finish registration</b>. <b>Open / print PDF</b> gives you OPW&rsquo;s own form with your answers marked on it.</>,
    ], note: <>Press <b>Save</b> before you sign, so nothing you tapped is lost. OPW asks for the form within 14 days of the installation being finished.</> },

    { id: 'drop', title: 'Droptube installation', steps: [
      <>Press the <b>Droptube Installation</b> tile, find the site, and press <b>Start an installation</b>. Do one for each tank.</>,
      <>Under <b>Site and tank</b>, pick the <b>Tank</b> and <b>Grade</b>, the <b>Droptube brand</b>, and fill in <b>Installed by</b>.</>,
      <>Follow the steps on the screen. Type the <b>A</b> measurement, then <b>Total gallons of tank (TG)</b>. The 93% gallons are worked out for you. You can type over them if your chart says different.</>,
      <>If a tank chart for that site or those gallons is on file, it shows under the gallons and the <b>B</b> inches fill in from it. With more than one chart listed, press <b>Use this chart</b> on the right one. No chart on file? Press <b>Upload tank chart</b> and take a picture of it.</>,
      <>The box <b>Worked out from A and B</b> gives you the marks for the droptube. Still lay the droptube next to the tank stick before you cut.</>,
      <>Tick the three checks in Step 5. Then under <b>Photos for management</b>, press <b>Take photo</b> (or <b>From roll</b>) for each of the five pictures. <b>Add another</b> adds a second picture of the same thing.</>,
      <>Press <b>Save</b> any time to keep a draft. Press <b>Finish installation</b> when it is done. <b>Add another tank at this site</b> on the finished screen starts the next tank.</>,
    ], note: <>There is no signature on the droptube form. It will not finish until all five photos are there and all three Step 5 checks are ticked.</> },

    { id: 'charts', title: 'Tank charts', steps: [
      <>Press the <b>Tank Charts</b> tile. Type a <b>Site number</b>, the <b>Gallons of tank</b>, the <b>Diameter, inches</b>, or any of them together, and press <b>Find charts</b>. <b>Show all</b> clears the search.</>,
      <>The gallons must be exact. If nothing matches, a second list called <b>Closest sizes on file</b> shows the charts nearest to what you typed.</>,
      <>Press a chart to open it. The tank chart itself is at the top: on a computer it shows right on the page, and <b>Open the tank chart</b> opens it full size to look at or print (on a phone, use that button). Only the chart&rsquo;s own pages are shown, even when the file holds several charts.</>,
      <><b>Printable chart sheet</b> prints a clean chart made from the chart&rsquo;s numbers, with the 93% line in yellow and the 95% limit in red. When the file on record is a printed email instead of a picture of the chart, the page shows this sheet in its place.</>,
      <>Under the chart it shows what the chart reads at 93% and at the 95% limit.</>,
      <>To add charts, go to <b>Add tank charts</b> at the bottom of the list and press <b>Choose files</b>. Pick PDFs or pictures, as many as you like. Each one is saved, then read, which can take a few minutes.</>,
      <>Only have it on paper and no picture? Press <b>Type a chart in by hand</b>.</>,
      <>To tie a chart to a store, open the chart, find the site under <b>Sites that use this chart</b>, pick the tank if you know it, and press <b>Add site</b>. The droptube form then offers that chart first at that store.</>,
    ], note: <>A chart read by the computer can be wrong. Check a few lines against the chart before you rely on it. If a line is wrong, open <b>The numbers behind the chart</b> at the bottom of the chart&rsquo;s page, fix it and press <b>Save</b>. If the file is a printed email, tick <b>The file is not a picture of the chart</b> there and save.</> },

    { id: 'drafts', title: 'Come back to a draft, print, email or change', steps: [
      <>Nothing is lost when you leave a form you saved. Go back to <b>Forms</b>, press the same tile, and press the line tagged <b>draft</b>.</>,
      <>Site Survey saves by itself. On Twist-Lok, OPW Warranty and Droptube, press <b>Save</b>. On an ICON survey or a test, press the save button on each card.</>,
      <>While a form is still a draft, <b>Preview PDF</b> at the top shows how it will print.</>,
      <>A finished Site Survey, Twist-Lok, OPW Warranty or Droptube form shows <b>Open / print PDF</b> and <b>Download PDF</b>. To send it to someone, type the address under <b>Email the PDF to (comma-separated)</b> and press <b>Email PDF</b>. It only goes to the addresses you type.</>,
      <>Need to fix a finished form? Press <b>Reopen to change</b> (<b>Reopen</b> on an ICON survey or a test), make the change, and finish it again.</>,
      <>Started one by mistake? Open the draft and press <b>Delete this draft</b> at the bottom (<b>Delete</b> on an ICON survey, <b>Delete this test</b> on a test). A finished form has to be reopened before it can be deleted.</>,
    ], note: <>The Twist-Lok PDF goes to the supplier by fax with the purchase order. Download it or email it to whoever is placing the order.</> },

    { id: 'trouble', title: 'When something is wrong', steps: [
      <>&quot;Saved. Fill these in to finish:&quot; or &quot;Fill these in first:&quot;: the form is saved but not finished. Fill in what the list names and press the finish button again.</>,
      <>&quot;Sign in the box first.&quot;: you pressed the save signature button with nothing drawn. Sign with your finger, then press it again.</>,
      <>&quot;Not saved: …&quot; in red at the bottom of a Site Survey: you likely lost signal. Stay on the page, get signal back, and press <b>Save</b>.</>,
      <>A photo that &quot;is too large&quot; or &quot;is not a photo this form can read&quot;: take the picture again with the phone camera instead of picking a file. A droptube picture allows up to 4 photos each: delete one first.</>,
      <>&quot;This survey is finished. Reopen it to make changes.&quot;: someone finished it already. Press the reopen button first.</>,
      <>&quot;PDF is built and filed, but the email did not go&quot; on a test: the report is safe. Tell the office so they can send it.</>,
      <>You cannot find a form you know was filled out: techs only see their own. Ask the person who started it, or the construction office.</>,
    ] },
  ],
}
