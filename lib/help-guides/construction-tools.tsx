import Link from 'next/link'
import type { WrittenGuide } from './types'

// Technical Help > Construction office tools. The Construction pages the Construction Playbook and the Crew Dispatch
// guide do not cover. Written from app/(app)/construction/{sites,permits,vendors,subcontractors,customers,contacts,
// trackers,checklist,documents/review,surveys,reports} and jobs/[id]/notification, plus components/construction/*
// (site-lookup, permit-*-select, permit-notes-button, close-permit-button, ready-to-work-button, vendor-list,
// vendor-rep-editor, review-row, notification-card, containment-finish). Keep it in step with those screens.

export const guide: WrittenGuide = {
  slug: 'construction-tools',
  title: 'Construction office tools',
  summary: 'Site Lookup, the Permit Board, vendors and concrete vendors, subcontractors, customers, contacts, Doc Review, surveys and test reports from the field, the Project Notification and Reports.',
  audience: 'Construction office',
  group: 'office',
  needs: { nav: ['/construction'] },
  open: { href: '/construction', label: 'Open Construction' },
  parts: [
    { id: 'open', title: 'Get to these pages', steps: [
      <>Press <b>Construction</b> in the menu. The page that opens has a block of squares: <b>Jobs</b>, <b>Site Lookup</b>, <b>Permits</b>, <b>Vendors</b>, <b>Field Surveys</b>, <b>Sump / Spill Tests</b>, <b>Customers</b>, <b>Contacts</b>, <b>Doc Review</b>, <b>Reports</b> and more. Press a square to open that page.</>,
      <><b>Permits</b>, <b>Vendors</b> and <b>Reports</b> are also listed under <b>Construction</b> in the menu. <b>Site Lookup</b> has its own menu entry.</>,
      <>On a phone, press <b>Build</b> on the bottom bar to get to the same squares.</>,
      <>Every one of these pages has a <b>← Construction</b> link at the top to come back.</>,
    ], note: <>Who can change things: Owner, Manager, Construction Manager, Construction Superintendent and Construction Administrator. A Viewer can open and read these pages, but the add, edit and delete buttons do not show.</> },
    { id: 'sites', title: 'Site Lookup: find any site', steps: [
      <>Open <b>Site Lookup</b>. Type in the box: a site number, a street, a city or a brand. The list narrows as you type, with an exact site number first.</>,
      <>Each site shows its number, brand, address and store phone. Press the address to open it in Maps. On a phone, press the phone number to call.</>,
      <>Press <b>jobs →</b> on a site (for example <b>3 jobs · 1 open →</b>) to see every job at that site.</>,
      <>Press <b>tank charts →</b> to see the tank charts tied to that site.</>,
      <>Press <b>Edit</b> to fix the address or the equipment on file. <b>Edit</b> only shows on a site that belongs to a customer.</>,
    ], note: <>The list stops at 100 sites. If you see <b>Showing the first 100 of</b>, keep typing to narrow it down. <b>No address on file</b> means nobody has entered one yet.</> },
    { id: 'board', title: 'Permit Board: see where every permit stands', steps: [
      <>Open <b>Permits</b>. The three boxes across the top are <b>Waiting / In progress</b>, <b>Need final inspection</b> and <b>Completed</b>. Press a box to show only that group. Press it again to show everything.</>,
      <>To narrow the list, press <b>Status</b>, <b>Type</b>, <b>Pulled by</b> or <b>Jurisdiction</b> and pick one. Press <b>Clear</b> to take the filters off.</>,
      <>To move a permit along, pick its new status in the drop-down on its row: <b>Not Started</b>, <b>Submitted to Hash</b>, <b>Hash Submitted Confirmed</b>, <b>In Progress</b>, <b>Permit In-Hand</b>, <b>Inspection Scheduled</b>, <b>Complete</b>, <b>On Hold</b> or <b>Rejected</b>. It saves as soon as you pick, with the date and your name.</>,
      <>Press <b>Notes</b> on a row to add a line in <b>Add a note</b> (saved with today&rsquo;s date and your name), or fix old lines under <b>All notes</b>. Press <b>Save notes</b>.</>,
      <>When the work and the final are done, press <b>Close</b> on the row. Fill in <b>Work completed on</b>, and <b>Final inspection passed on</b> if you know it, then press <b>Close permit</b>.</>,
      <>Under <b>Needs attention</b>, press a tag such as <b>past due</b> or <b>stalled at hash</b> to see just those permits. <b>← Back to full board</b> returns to the whole list.</>,
      <>Press anywhere else on a row to open that site&rsquo;s permit page.</>,
    ], note: <><b>Due In</b> counts down to the permit due date, which is always the scheduled work date minus 28 days. The <b>Completed</b> group starts folded: press <b>Show</b> to open it.</> },
    { id: 'permitsite', title: 'Permits for one site, and starting a new permit project', steps: [
      <>On the Permit Board press <b>Sites</b> at the top right, then press a site. Or press a permit row on the board.</>,
      <>The box at the top says <b>Ready to work</b> (green) or <b>Not ready to work</b> (red). It is green only when every required permit is in hand. Press <b>Mark ready to work</b> once it is green. Press the same button again (it now starts with <b>Marked ready</b>) to take it back.</>,
      <><b>Linked job</b> shows the job this permit work belongs to. If none is linked, pick one under <b>Which job is this?</b> or press <b>+ Create new job</b>.</>,
      <>Under <b>Permits</b>, each permit has its own <b>Notes</b>, <b>Close</b> and status drop-down. Press <b>History</b> under a permit to see every change and who made it.</>,
      <>If the jurisdiction wants another permit, pick the type under <b>Add a permit</b> and press <b>Add permit</b>.</>,
      <><b>Pending confirmation</b> lists permits nobody has confirmed are needed. Once you know, change <b>Unknown</b> to <b>Required</b> or <b>Not Required</b>.</>,
      <>To start permit tracking for a new project: on the <b>Sites</b> page open <b>New Project</b> at the bottom, fill in <b>Site #</b>, <b>Jurisdiction</b>, <b>Project Type</b>, <b>Request Type</b> and <b>Scheduled Work Date</b>, then press <b>Create Project</b>.</>,
    ], note: <>Under <b>Deliverables</b> you can keep drawings and other permit paperwork for the site: type what it is, press <b>Upload file</b> and choose the file. When the electrical permit reaches <b>Permit In-Hand</b>, any permits still marked Unknown for that project clear by themselves.</> },
    { id: 'juris', title: 'Jurisdictions: the cheat sheet for each permit office', steps: [
      <>On the Permit Board press <b>Jurisdictions</b> at the top right. The list shows each county or city, its state, and whether it wants a building or mechanical permit along with the electrical (<b>Bldg w/ Elec</b>, <b>Mech w/ Elec</b>).</>,
      <>Press a jurisdiction to open it. You see the contact, phone, email, portal, how they take submittals and how long they usually take.</>,
      <>When you learn something new about filing there, type it in <b>Cheat Sheet</b> or <b>Contractor Requirements</b> and press <b>Save Jurisdiction</b>.</>,
      <>Set <b>Building permit required with electrical?</b> and <b>Mechanical permit required with electrical?</b> to Yes or No once you know. That saves the next person from asking.</>,
      <><b>Permits pulled here</b> at the bottom lists every permit in that jurisdiction. Press one to open its site.</>,
    ] },
    { id: 'vendors', title: 'Vendors, sales reps and concrete vendors', steps: [
      <>Open <b>Vendors</b>. Type in the search box: a vendor name, what they supply, a contact, a phone number or a city. The buttons under the box show one kind of vendor at a time; <b>All</b> shows everyone.</>,
      <>To add one, open <b>Add Vendor</b> at the bottom, fill in <b>Vendor Name</b> and what you know, and press <b>Add Vendor</b>.</>,
      <>Press a vendor to open it. Change what you need and press <b>Save</b>. Untick <b>Active</b> for a vendor you no longer use.</>,
      <>On the vendor&rsquo;s page, press <b>+ Add a sales rep</b>, fill in the name, phone, email and <b>Area they cover</b>, and press <b>Add rep</b>. <b>Edit</b> and <b>Remove</b> are next to each rep.</>,
      <>For concrete, press <b>Find a concrete vendor by area</b> at the top of Vendors. Type a site number, a street address with city and state, or just a city, and press <b>Find</b>.</>,
      <>Read the three lists: <b>Ready mix &amp; mobile mix near here</b> (closest first), <b>Concrete subs (form, pour &amp; finish)</b> and <b>Concrete dump / recycling near here</b>. Each vendor shows its plant address, phone, reps and the jobs we used them on.</>,
    ], note: <>A vendor only shows on the concrete page when its <b>Supplies / Category</b> is exactly &quot;concrete&quot;. Fill in <b>Plant / yard address</b> on the vendor so the page can work out how far away it is. Miles are straight-line, not driving miles.</> },
    { id: 'people', title: 'Subcontractors, Customers and Contacts', steps: [
      <><b>Subcontractors</b>: open a job, press its <b>Subcontractors</b> tab and press <b>Add one first.</b> to get to the list. Open <b>Add Subcontractor</b>, fill in <b>Company / Name</b> and <b>Trade / Specialty</b>, and press <b>Add Subcontractor</b>.</>,
      <>To put a subcontractor on a job, go to that job&rsquo;s <b>Subcontractors</b> tab, pick them under <b>Select a subcontractor…</b> and press <b>Assign</b>. The subcontractor&rsquo;s own page lists their jobs under <b>Assigned Projects</b>.</>,
      <><b>Customers</b>: open <b>Customers</b> and press <b>New Customer</b>. Fill in <b>Customer Name</b> and the billing contact, then press <b>Add Customer</b>.</>,
      <>Press a customer to see its <b>Sites</b> and <b>Recent Jobs</b>. Press <b>Edit</b> to change the customer.</>,
      <>To add a site to a customer, press <b>+ Add a site</b>, fill in <b>Site Number / Name</b>, the address and the <b>Equipment</b> counts (dispensers, tanks, STPs, buckets), and press <b>Add Site</b>. Press a site in the list to change it, then <b>Save Site</b>.</>,
      <><b>Contacts</b>: open <b>Contacts</b> and type a name, company or phone number in the box, then press Enter. The buttons <b>Employees</b>, <b>Customer contacts</b>, <b>Vendors</b> and <b>Service numbers</b> show one kind at a time.</>,
      <>On a phone, press a number in Contacts to call it, or an email address to write to it.</>,
    ], note: <>Subcontractors has no square or menu entry of its own; the job&rsquo;s Subcontractors tab is the way in. Contacts is a look-up list only: vendors and subcontractors show there by themselves once they are added on their own pages. The equipment you enter on a site prints on that site&rsquo;s Project Notification.</> },
    { id: 'review', title: 'Doc Review: file what the system was not sure about', steps: [
      <>Open <b>Doc Review</b>. The number on the square is how many are waiting.</>,
      <>Under <b>Needs Review</b>, press a file name to open it in a new tab and see what it is.</>,
      <>Pick where it belongs in the drop-down: <b>Permits</b>, <b>Quotes</b>, <b>Change Orders</b>, <b>Invoices</b>, <b>Receipts</b>, <b>Photos</b>, <b>Daily Updates</b>, <b>Closeout</b>, <b>Health &amp; Safety</b> or <b>Other</b>. The <b>guess:</b> next to it is what the system thought it was.</>,
      <>Press <b>File</b>. The row leaves the list and the file sits in that folder on the job&rsquo;s <b>Documents</b> tab.</>,
      <>Under <b>Field Ticket Drafts</b>, press a row. It opens that job&rsquo;s <b>Daily Updates</b> tab. Read the update marked <b>Needs review</b> and press <b>Confirm</b> if it is right.</>,
    ] },
    { id: 'surveys', title: 'Surveys and test reports the techs send in', steps: [
      <>Open <b>Field Surveys</b>. Each survey shows <b>draft</b> (the tech is still working on it) or <b>complete</b>, with the site, the date, the tech and how many sumps.</>,
      <>Press a survey to open it. <b>Preview PDF</b> at the top shows it the way it will print. On a finished survey press <b>Open PDF</b>, then print or save it from the PDF.</>,
      <>When a tech finishes a survey, the PDF is filed on the job&rsquo;s <b>Documents</b> and a task to send it to ICON appears on My Plate.</>,
      <>For test reports press <b>Sump / UDC / Spill Bucket Tests →</b> at the top (or the <b>Sump / Spill Tests</b> square on Construction). A red <b>FAIL</b> on a row means at least one item failed.</>,
      <>Open a finished test and press <b>Open PDF</b> to print the form. A Maryland site prints on the MDE form; any other state prints on the RPS Hydro Testing Report Form. The line under it says who it was emailed to and when.</>,
      <>If something on a finished survey or test is wrong, press <b>Reopen</b>, fix it, and finish it again. The new PDF takes the place of the old one.</>,
    ], note: <>A finished test is filed on the job under Closeout only when the test was started on a job. If it says <b>No job linked, so the PDF is only here</b>, open the PDF from this page. Filling out a survey or a test is covered in the guide for the field forms.</> },
    { id: 'notify', title: 'Project Notification for a job', steps: [
      <>On <b>Construction</b>, the yellow box <b>Project Notifications to send</b> lists the jobs that need one, with the start date and the send-by date. Press a job to open it.</>,
      <>On the job&rsquo;s <b>Overview</b> tab, find the <b>Project Notification</b> box. The tag tells you where it stands: <b>Opens in</b> so many days, <b>Send now</b>, <b>Due tomorrow</b>, <b>Due today</b> or <b>Overdue</b>.</>,
      <>Press <b>Open pre-filled notice</b>. The sheet is filled in from the job and the site: site number, brand, customer, start date, work order, address, scope, work type and site equipment.</>,
      <>Press <b>Print / Save as PDF</b>. Write in the two answers at the bottom by hand (will fuel sales stop, is fuel removal needed), then send it the way you normally do.</>,
      <>Go back with <b>← Back to job</b> and press <b>Mark as sent</b>. The tag turns to <b>Sent</b> with the date. <b>Undo</b> takes it back.</>,
      <>If this job does not need a notification, press <b>Not required</b>. <b>Mark required</b> puts it back.</>,
    ], note: <>The app does not send the notice for you. If the box says <b>Set a project start date to track the notification deadline</b>, edit the job and give it a start date. If the equipment table says <b>no site record matched</b>, add the site under its customer first, or write the equipment in by hand.</> },
    { id: 'reports', title: 'Reports, Sunoco Trackers and the Checklist', steps: [
      <>Open <b>Reports</b>. <b>Job Cost</b> lists every job with what was quoted, invoiced and spent. Press a job to open its <b>Cost Summary</b>.</>,
      <><b>Pipeline Aging</b> shows how many jobs sit in each stage and how old they are on average.</>,
      <>Press <b>CSV</b> at the top of a section to download it for a spreadsheet.</>,
      <>The <Link className="underline" href="/construction/trackers">Sunoco Trackers</Link> page lists the Sunoco line testing and spill bucket sites. Switch with <b>Line Testing</b> and <b>Spillbuckets</b>. A row with <b>View →</b> opens its job. This page is read only.</>,
      <>The <Link className="underline" href="/construction/checklist">Checklist</Link> page is a running list of open items by category. Tick the box when an item is done. The buttons after <b>Category</b> show one group at a time.</>,
    ], note: <>The Construction Superintendent sees only <b>Pipeline Aging</b> on Reports. Sunoco Trackers and the Checklist have no square or menu entry: use the links in this guide.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <>You cannot find an add, edit, <b>Notes</b> or <b>Close</b> button that this guide mentions: your login can read Construction but not change it. Ask an owner or manager.</>,
      <><b>No site matches that.</b> in Site Lookup: try fewer words, or just the number. A Sunoco site is filed as SU and its number.</>,
      <><b>No permits match.</b> on the Permit Board: a filter is still on. Press <b>Clear</b>, or <b>← Back to full board</b>.</>,
      <><b>Mark ready to work</b> is gray: a required permit is not in hand yet. Move that permit to <b>Permit In-Hand</b> first.</>,
      <>Closing a permit says <b>Pick the date the work was completed.</b> or <b>The completed date can&rsquo;t be in the future.</b>: set <b>Work completed on</b> to today or earlier.</>,
      <>The concrete page says <b>Could not place</b> what you typed <b>on the map</b>: try the site number, a street address with the city and state, or the city and state. Every concrete vendor on file is still listed below.</>,
      <><b>No concrete supplier on file within 30 miles.</b> The page then shows the closest ones we have. If you know a closer one, add it under Vendors with the category &quot;concrete&quot; and its plant address.</>,
    ] },
  ],
}
