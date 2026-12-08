import type { WrittenGuide } from './types'

// Technical Help > Service tickets on your phone. Keep it in step with app/(app)/mobile/service-ticket,
// components/svc/ticket-form.tsx and app/(app)/service when a button or label changes.

export const guide: WrittenGuide = {
  slug: 'service-tickets-phone',
  title: 'Service tickets on your phone',
  summary: 'Start a ticket from a call, fill in the work, hours, parts and photos, get it signed and turn it in.',
  audience: 'Service techs',
  group: 'field',
  needs: { nav: ['/service'] },
  open: { href: '/mobile/service-ticket', label: 'New service ticket' },
  parts: [
    { id: 'open', title: 'Open Service Tickets', steps: [
      <>On the phone home screen, press <b>Service Ticket</b>. It is the white button under <b>Clock In</b> and <b>Forms</b>.</>,
      <>The page is called <b>Service Tickets</b>. From the top it shows <b>My open tickets</b>, <b>Find a call</b>, <b>Dispatched to me</b>, <b>Turned in, last 14 days</b> and <b>Blank ticket (no dispatch)</b>.</>,
      <>Press <b>← Home</b> at the top to go back to the home screen.</>,
    ], note: <>The <b>Service Ticket</b> button only shows for people who write service tickets: service techs and the managers. A service call gets one ticket. Construction crews send a <b>Daily Update</b> on the job instead.</> },
    { id: 'start', title: 'Start a ticket from a call', steps: [
      <>Look under <b>Dispatched to me</b>. Each line shows the customer, the store number, the work order number, the priority and the address.</>,
      <>Press <b>Start ticket</b> on the call you are working. The ticket opens with the store, work order number, brand, address and the problem already filled in.</>,
      <>Call not in your list? Under <b>Find a call</b>, type the work order number, store number, street or city and press <b>Search</b>. Every word you type has to be somewhere in the call.</>,
      <>The matches show under <b>Calls matching</b>. Press <b>Start ticket</b> on the right one.</>,
      <>No call for the work at all? Open <b>Blank ticket (no dispatch)</b> at the bottom, pick the <b>Brand</b>, type the <b>Store #</b> and the <b>Problem reported</b>, and press <b>Start ticket</b>.</>,
    ], note: <>A call that already has a ticket does not show under <b>Dispatched to me</b>. Look for it under <b>My open tickets</b>. If <b>Dispatched to me</b> never shows your calls, ask the office: your login has to be tied to your name on the technician list.</> },
    { id: 'details', title: 'Fill in Job details', steps: [
      <>Check <b>Store #</b>, <b>CSR / WO #</b>, <b>Brand</b>, <b>PO #</b>, <b>Site address</b> and <b>City, State ZIP</b>. Fix anything that is wrong.</>,
      <>Pick your truck under <b>Truck (parts come from)</b> and your name under <b>Technician</b>.</>,
      <>Leave <b>Charge type</b> on <b>Billable</b> unless the office told you otherwise. The other choices are <b>No charge</b>, <b>Warranty</b>, <b>Contract / PM</b> and <b>Callback</b>.</>,
      <>Set <b>Status</b> to <b>On site</b> when you get there. A tech can pick <b>Open</b>, <b>Dispatched</b> or <b>On site</b>. The rest are set by turning the ticket in or by the office.</>,
      <>Type what the store told you in <b>Problem reported</b> and what you did in <b>Work performed</b>.</>,
      <>If the job needs a price approved before you can do more, tick <b>Needs a quote before more work (over NTE)</b>.</>,
      <>Press <b>Save details</b>. A green <b>Saved.</b> shows at the top of the box.</>,
    ], note: <>Nothing in this box is kept until you press <b>Save details</b>. Press it before you leave the page.</> },
    { id: 'hours', title: 'Add your hours', steps: [
      <>Go down to <b>Labor &amp; trips</b>.</>,
      <>Pick the <b>Date</b> (it starts on today), type your time at the store in <b>On-site hrs</b> and your drive time in <b>Trip hrs</b>.</>,
      <>Press <b>+ Add day</b>. The day shows in the list as a <b>Labor</b> line and a <b>Trip</b> line, and the totals show at the top right.</>,
      <>On the job more than one day? Add each day the same way.</>,
      <>Made a mistake? Press the trash can on that line and add it again.</>,
    ] },
    { id: 'parts', title: 'Add the parts you used', steps: [
      <>Go down to <b>Parts used</b>.</>,
      <>Type a part number or a few words in the <b>Part number or description</b> box. A list of matching parts drops down. Press the right one.</>,
      <>Part not in the list? Leave what you typed. It is saved as you wrote it.</>,
      <>Set the <b>Qty</b>, and pick where it came from under <b>From</b> (it starts on the ticket&rsquo;s truck).</>,
      <>Press <b>+ Add part</b>. Do this for every part.</>,
      <>To take a part off, press the trash can on its line.</>,
    ] },
    { id: 'photos', title: 'Add photos', steps: [
      <>Go down to <b>Photos</b> and press <b>Take or add photos</b>.</>,
      <>Take a picture, or pick pictures you already took. You can pick several at once, up to 12 at a time.</>,
      <>Wait while it says <b>Uploading…</b>. The pictures then show as small squares. Press one to see it full size.</>,
    ] },
    { id: 'sign', title: 'Get it signed', steps: [
      <>In the <b>Technician signature</b> box, sign with your finger and press <b>Save technician signature</b>.</>,
      <>Hand the phone to the store. In the <b>Site signature</b> box they type their <b>Name</b> and <b>Title</b>, sign in the box, and you press <b>Save site signature</b>.</>,
      <>Bad signature? Press <b>Clear</b> before you save and sign again.</>,
      <>A saved signature turns green and shows who signed and when.</>,
    ], note: <>Once both signatures are saved, the ticket says <b>Signed</b> and is locked. You can still turn it in, but you cannot change the details, hours, parts or photos, and you cannot reopen it. Finish everything else before the second signature.</> },
    { id: 'turnin', title: 'Turn the ticket in', steps: [
      <>Go to the bottom box, <b>Turn in ticket</b>. The office does not see the ticket as done until you do this.</>,
      <>Press <b>Job complete</b> if the work is finished, or <b>Return trip needed</b> if you have to come back.</>,
      <>For a return trip, type the reason under <b>Why is a return trip needed?</b>, for example a part on order or the store was closed.</>,
      <>Press <b>Turn in ticket</b>.</>,
      <>The top of the ticket now shows <b>Turned in: Job complete</b> or <b>Turned in: Return trip needed</b> with the time. The call in Service Dispatch is updated from it.</>,
    ], note: <>Before it will turn in, the ticket needs a store number, <b>Work performed</b> saved, and at least one day of hours.</> },
    { id: 'fix', title: 'Fix a ticket you already turned in', steps: [
      <>Open the ticket. Under <b>Turned in, last 14 days</b> on the Service Tickets page, press it.</>,
      <>At the bottom, press <b>Reopen ticket</b>. The ticket goes back to <b>On site</b> and you can change it again.</>,
      <>Make the fix, then turn it in again.</>,
    ], note: <>There is no <b>Reopen ticket</b> button once both people have signed or the office has invoiced it. Ask the office to reopen it.</> },
    { id: 'find', title: 'Find a ticket again', steps: [
      <>Open <b>Service Ticket</b> from the home screen.</>,
      <>A ticket you have not turned in is under <b>My open tickets</b>, with its status on the right.</>,
      <>A ticket you turned in is under <b>Turned in, last 14 days</b>, tagged <b>Job complete</b> or <b>Return trip needed</b>.</>,
      <>Inside a ticket, <b>← Tickets</b> goes back to the list and <b>Full view →</b> opens the same ticket in the wider office layout.</>,
    ] },
    { id: 'dispatch', title: 'Service Dispatch on your phone', steps: [
      <>Press <b>Service</b> on the bar at the bottom of the phone, or the <b>Service Dispatch</b> square on the home screen.</>,
      <>Open calls show as tiles in columns: <b>Dispatched</b>, <b>On Site</b>, <b>In Progress</b>, <b>Waiting on Parts</b> and <b>⟲ Return Trip Needed</b>. Slide sideways to see the other columns. Press <b>List</b> at the top to see them as one list instead.</>,
      <>Each tile shows the store number, the priority, the customer, the work order number and the tech on it. A red <b>No update</b> tag means nothing has come in on that call for 7 days or more.</>,
      <>To find a call, type a work order number, store number, address or tech name in the search box and press <b>Search</b>. It looks through open, completed and archived calls.</>,
      <>Press a call to open it. You see the <b>Site</b>, the <b>Timeline</b>, the <b>Assigned Technician</b>, any <b>Return Trip Needed</b> reason, and <b>Tickets sent in</b> for that call.</>,
      <>A blue <b>Field ticket</b> bar at the top means the call already has a ticket: press it to open the ticket. If there is none, <b>Start field ticket</b> starts one.</>,
    ], note: <>You do not change a call&rsquo;s status here. It follows the ticket: turn in <b>Job complete</b> and the call is completed, turn in <b>Return trip needed</b> and it moves to the return trip column.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <>&quot;That call already has a ticket started. Look under My open tickets, or ask the office.&quot;: someone already started the ticket for that call. If it is not in your list, another tech has it.</>,
      <>&quot;No open call matches. Check the number, or start a blank ticket below.&quot;: check what you typed. If the call really is not there, use <b>Blank ticket (no dispatch)</b>.</>,
      <>Turn in gives a red message such as &quot;Add the store number.&quot;, &quot;Fill in Work performed and press Save details.&quot;, &quot;Add your hours.&quot; or &quot;Say why a return trip is needed.&quot;: do what it says and press <b>Turn in ticket</b> again.</>,
      <>&quot;This ticket is turned in or locked. Reopen it first.&quot;: press <b>Reopen ticket</b> at the bottom, or ask the office if the button is not there.</>,
      <>&quot;Sign in the box first.&quot; or &quot;Enter the name of the person signing.&quot;: the signature box is empty, or the store&rsquo;s name was not typed.</>,
      <>The boxes are grey and will not take typing: the ticket is turned in, signed, invoiced or void. The top of the ticket says which.</>,
      <>A photo shows a red message after uploading: try that photo again, one at a time, when you have better signal.</>,
    ] },
  ],
}
