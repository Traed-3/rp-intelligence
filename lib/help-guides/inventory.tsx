import type { WrittenGuide } from './types'

// Technical Help > Inventory. Written from app/(app)/inventory (hub, parts, parts/[id], stock, stock/[locationId], locations,
// transfers, receive, receive/queue, receive/queue/[id], customer-supplied, customer-supplied/new, customer-supplied/[id]),
// components/inventory/*, lib/customer-supplied.ts (canWriteCsi), the three action files in that folder,
// lib/inventory.ts (INVENTORY_WRITE_ROLES), lib/inventory-guard.ts and lib/role-access.ts. Keep it in step with those screens.

export const guide: WrittenGuide = {
  slug: 'inventory',
  title: 'Inventory: parts, stock and receiving',
  summary: 'Look up a part, see what is on the shelves and trucks, count and move stock, and receive parts from vendor paperwork.',
  audience: 'Office, plus techs for looking up parts and stock',
  group: 'office',
  needs: { nav: ['/inventory'] },
  open: { href: '/inventory', label: 'Open Inventory' },
  parts: [
    { id: 'open', title: 'Get to Inventory', steps: [
      <>Press <b>Inventory</b> in the menu. On a phone it is one of the squares on the home screen.</>,
      <>The page shows six tiles: <b>Parts catalog</b>, <b>Stock locations</b>, <b>Stock on hand</b>, <b>Receive</b>, <b>Transfers</b> and <b>Customer supplied</b>. Press a tile to open it.</>,
      <>Every Inventory page has a <b>← Inventory</b> link at the top to come back here.</>,
    ], note: <>Parts 1 to 7 of this guide are for everyone who has Inventory. Parts 8 to 12 are office only. Service Techs, Construction Techs and Mechanics cannot open <b>Receive</b>: pressing that tile sends you back to your home page.</> },

    { id: 'find', title: 'Find a part', steps: [
      <>Press the <b>Parts catalog</b> tile.</>,
      <>Type a part number or a few words in <b>Search part number or description</b> and press <b>Filter</b>.</>,
      <>To narrow the list, pick a <b>Category</b>, a <b>Price status</b> or a <b>Source</b>, then press <b>Filter</b> again.</>,
      <>The list shows 100 parts at a time. Use <b>Next →</b> and <b>← Prev</b> at the bottom for more.</>,
      <>Press anywhere on a row to open that part.</>,
    ], note: <>&quot;No parts match&quot; means nothing fits what you typed. Try fewer words, or only part of the part number.</> },

    { id: 'part', title: "Read a part's page", steps: [
      <>The top shows the description, the part number, the category and a tag: <b>Priced</b>, <b>Price needed</b>, <b>Verify</b> or <b>Held high</b>.</>,
      <><b>Price history</b> lists each time a cost was recorded for the part, with the date and where it came from.</>,
      <><b>On hand by location</b> shows how many are on each shelf and truck, with the <b>Min / Max</b> set for that place. A number in red is below the minimum.</>,
      <>If that box says &quot;Not tracked as stock&quot;, nobody is counting this part on shelves or trucks yet.</>,
      <>Press <b>← Parts catalog</b> to go back to the list.</>,
    ], note: <>Techs and Mechanics see &quot;You can view the catalog. Ask a manager to change prices.&quot; at the bottom in place of the edit form.</> },

    { id: 'stock', title: 'See what is on a shelf or a truck', steps: [
      <>Press the <b>Stock on hand</b> tile. There is one row for every shelf and truck.</>,
      <>Each row shows <b>Parts</b> (how many different parts), <b>Units</b> (how many pieces), <b>Below min</b> (parts that are running low, in red) and <b>Inbound</b> (transfers on their way there).</>,
      <>Press a row to open that location.</>,
      <>Type in <b>Filter this location…</b> to find one part in the list.</>,
      <><b>Recent movements</b> at the bottom shows what came in and went out, who did it and when.</>,
      <>The <b>Stock locations</b> tile lists every location by kind, with the truck number and the technician who drives it.</>,
    ] },

    { id: 'count', title: 'Count a location or fix a quantity', steps: [
      <>Open the location from <b>Stock on hand</b> and press <b>Start a count</b>.</>,
      <>A <b>Counted</b> box appears on every line. Type what you actually see. Leave a line blank to skip it.</>,
      <>Type a short note if you want one (for example &quot;quarterly count&quot;) and press <b>Post count</b>. The page says <b>Count posted.</b> and the on-hand numbers change to what you counted.</>,
      <>Press <b>Cancel count</b> to leave without changing anything.</>,
      <>To fix one part without a full count, open <b>Add a part to this location / quick adjustment</b> at the bottom. Type the part in <b>Part</b> and pick it from the list that drops down.</>,
      <>Under <b>Adjust on-hand</b>, type the change (2 to add two, -1 to take one off), pick <b>Adjust</b>, <b>Scrap / broken</b> or <b>Warranty return</b>, say why, and press <b>Post adjustment</b>.</>,
      <>To set how many a location should carry, type the <b>min</b>, <b>max</b> and <b>bin</b> on the part&rsquo;s line and press <b>Save</b>. For a part not on the list yet, use <b>Set min / max here</b> in the bottom box and press <b>Save level</b>.</>,
    ], note: <>Who can do this: Owner, Manager, Shop Manager, Parts Manager, Construction Manager, Construction Superintendent, Service Tech and Construction Tech. Everyone else sees the numbers but no <b>Start a count</b> button. <b>Save level</b> and <b>Post adjustment</b> stay grey until you pick a part from the drop-down list.</> },

    { id: 'transfer', title: 'Move parts from one place to another', steps: [
      <>Press the <b>Transfers</b> tile, then <b>New transfer</b>.</>,
      <>Pick where the parts are leaving in <b>From</b> and where they are going in <b>To</b>.</>,
      <>Type a part number or description on the line, pick the part from the list that drops down, and type how many. Press <b>Add line</b> for each extra part.</>,
      <>If the <b>To</b> location is running low, a <b>Fill to max</b> button appears. Press it to fill in every part that is below its minimum, with the amount needed to bring it back up to its max.</>,
      <>Add a <b>Note</b> if it helps, and press <b>Create transfer</b>. It shows in the list below as <b>pending</b>.</>,
      <>When the parts are pulled off the shelf, press <b>Picked</b>. When they are on the truck, press <b>Received on truck</b>.</>,
      <>Press <b>Cancel</b> to call a transfer off before it is received.</>,
    ], note: <>The stock only moves when someone presses <b>Received on truck</b>. Until then the parts still count at the place they came from. A received or cancelled transfer cannot be changed. The same roles as counting can make and finish transfers.</> },

    { id: 'customer', title: "Log the customer's dispensers and equipment", steps: [
      <>Dispensers, valances, card readers and anything else the customer owns and sends for a job go under <b>Customer Supplied</b> (in the menu under <b>Inventory</b>, or the <b>Customer supplied</b> tile). They are not our stock, so they never show in the parts catalog or on a shelf count, and nothing on them has a price.</>,
      <>When it shows up, press <b>Log a delivery</b>. Pick <b>What is it?</b> (for example <b>Dispenser</b>), then fill in <b>Customer (owner)</b>, <b>Make</b>, <b>Model</b> and <b>Description</b> (3+0, blender ...).</>,
      <>Type <b>How many</b>, and the serial numbers one per line if you have them. They can be added later. Each dispenser gets its own line so it keeps its own serial number; three valances with no serial numbers stay one line with quantity 3. The form says how many lines it will log.</>,
      <>Give each one its store. Type one <b>Site #</b> when they are all for the same store. When a delivery is for several stores, each line has its own box under <b>Which store is each one for?</b>; a blank box takes the Site # above. Copying two columns from a spreadsheet (serial, then store) into the serial box fills those boxes in. The job you pick stays with its own store&rsquo;s lines.</>,
      <>Under <b>Where is it now?</b> pick <b>Coming, not here yet</b>, <b>Here at RPS</b> or <b>Delivered straight to the site</b>. Fill in the date, who took it in, <b>Where it is kept</b>, <b>Brought by (freight / vendor)</b> and the <b>Packing slip / BOL / order #</b>.</>,
      <>Pick the <b>Job</b> if you know it (it fills in the site), or type the <b>Site #</b>. A site is needed for <b>Delivered straight to the site</b>.</>,
      <>If it came in damaged, press <b>Damaged</b> and say what is damaged. Press <b>Log N lines</b>. The first one opens. Press <b>Add photos</b> to take a picture of the serial plate, the packing slip and any damage.</>,
      <>When it goes to the site or gets set, open it and use <b>Move it</b>: pick <b>At the site</b>, <b>Installed</b> or <b>Returned</b>, check the date and who, and press <b>Mark it ...</b>. To move several at once, tick them on the list and press <b>Move / mark them…</b>.</>,
      <>The list starts on <b>Not installed yet</b>. Use the chips for one step, or search by site, serial number, model or slip number. A job&rsquo;s <b>Materials</b> tab shows what was logged for that job.</>,
    ], note: <>Who can log and move them: everyone who can count stock (see part 5), plus Office Staff and Construction Admin. A serial number already logged is refused unless you tick <b>Log it again anyway</b>. Only the office side can delete a line; a tech marks it <b>Returned</b> instead.</> },

    { id: 'edit', title: 'Office only: add or change a part', steps: [
      <>To add a part, open <b>Parts catalog</b> and press <b>Add part</b> at the bottom of the page.</>,
      <>Fill in <b>Description</b> (the only box that must be filled in), then <b>Part number</b>, <b>Manufacturer</b>, the category and <b>Unit of measure</b> if you have them.</>,
      <>Tick <b>Tracked in inventory</b> if the part should be counted on shelves and trucks.</>,
      <>Press <b>Add part</b>. The new part&rsquo;s page opens.</>,
      <>To change a part, open its page, change the boxes under <b>Edit part</b> and press <b>Save part</b>. The form says <b>Saved.</b></>,
      <>To take a part out of the catalog, press <b>Remove part</b> at the bottom of its page and confirm.</>,
    ], note: <>Who can do this: Owner, Manager, Shop Manager, Parts Manager and Construction Manager. Anyone else gets &quot;You do not have permission to edit parts.&quot;</> },

    { id: 'needprice', title: 'Office only: parts that need a price', steps: [
      <>When some parts have no price on file, or a price that needs checking, a pink box at the bottom of the <b>Inventory</b> page says how many. Press <b>Review them</b> to see the list.</>,
      <>The same list is in <b>Parts catalog</b>: set <b>Price status</b> to <b>Needs attention</b> and press <b>Filter</b>.</>,
      <>The people who can change a part (see the part before this one) work through that list. If you are not one of them, tell a manager which part needs a price.</>,
    ] },

    { id: 'receive', title: 'Office only: receive parts by hand', steps: [
      <>Press the <b>Receive</b> tile. If paperwork is waiting, the tile opens the email queue (see the next part). Press <b>← Receive</b> there to get to this form.</>,
      <>Type the part number off the packing slip in <b>Part</b> and pick the part from the list that drops down.</>,
      <>Type the <b>Quantity</b>, and pick the shelf or truck in <b>Put on</b>.</>,
      <>If you have the invoice, type the <b>Unit cost</b> from it. Fill in <b>Vendor</b> and <b>Packing slip / invoice #</b>, and pick the kind of paper in <b>Document</b>.</>,
      <>Press <b>Receive into stock</b>. The page says <b>Received. Add the next line.</b> Do one part at a time.</>,
      <>What you received shows under <b>Recent receipts</b>.</>,
    ], note: <>Who can do this: Owner, Manager, Shop Manager, Parts Manager, Construction Manager and Construction Superintendent. Other office roles can open the page but see &quot;Your role can view stock but not receive it.&quot; You can also start from a location&rsquo;s page with <b>Receive here</b>, which picks that location for you.</> },

    { id: 'queue', title: 'Office only: receive from emailed paperwork', steps: [
      <>On the <b>Receive stock</b> page press <b>Email queue</b>. The page is called <b>Receive queue</b>. As the screen says, it holds packing slips, vendor invoices and receipts pulled from the RPS inboxes. The <b>Inboxes</b> strip shows which mailboxes are connected (green dot).</>,
      <>The <b>To do</b> tab is what is waiting. Press a row to open it. The paperwork itself shows on the right under <b>Attachments</b>.</>,
      <>Check each line under <b>Lines on the paperwork</b> against the paper: the description, <b>Qty</b> and <b>Unit cost</b>. Untick a line that did not arrive. Press <b>+ Add a line</b> for one that is missing.</>,
      <>Look at the <b>Catalog part</b> column. &quot;matched&quot; is fine. A line marked as the closest match in amber means look twice, and press <b>change</b> if it is the wrong part. &quot;not in catalog&quot; means press <b>pick a part</b> and search for it, or tick <b>create it as a new part</b>.</>,
      <>Pick <b>Put into stock</b> and choose the shelf or truck in <b>Put on</b>. If the parts went straight to a job and never touched a shelf, pick <b>Cost update only</b> instead.</>,
      <>Check <b>Vendor</b>, <b>Document #</b> and <b>Document date</b>, then press the button at the bottom: <b>Receive N lines into stock</b> or <b>Update costs on N lines</b>. The page says <b>Posted.</b></>,
      <>If the paperwork is a duplicate or not ours, type why in the box at the very bottom and press <b>Dismiss</b>.</>,
    ], note: <>Finished paperwork moves to the <b>Received</b>, <b>Cost updated</b> or <b>Dismissed</b> tab. A dismissed one can be brought back with <b>Reopen</b>. New paperwork shows up within 15 minutes of landing in an inbox; press <b>Sync inboxes now</b> if you cannot wait.</> },

    { id: 'trouble', title: 'When something is wrong', steps: [
      <>A button stays grey (<b>Receive into stock</b>, <b>Create transfer</b>, <b>Save level</b>, <b>Post adjustment</b>): you typed a part but did not pick it from the drop-down list. Type it again and press the part in the list.</>,
      <>&quot;Choose two different locations.&quot; on a transfer: <b>From</b> and <b>To</b> are the same place, or one is empty.</>,
      <>&quot;No permission.&quot; or &quot;You do not have permission to receive stock.&quot;: your role cannot do that step. Ask a manager.</>,
      <>A yellow box &quot;Same document number seen before&quot; on queue paperwork: it may already have been received. Press the date in the box to look at the earlier one before you post.</>,
      <>&quot;N ticked lines have no catalog part&quot;: every ticked line needs a part. Press <b>pick a part</b>, tick <b>create it as a new part</b>, or untick the line.</>,
      <>The queue shows &quot;reading…&quot; or &quot;failed&quot; in the <b>Lines</b> column: open the paperwork and press <b>Read it now</b>, then refresh the page. If it still cannot be read, add the lines by hand with <b>+ Add a line</b>.</>,
      <>&quot;No inboxes are connected yet&quot; on the queue: nothing can arrive until an owner or manager connects a mailbox under Settings, <b>Billing inboxes</b>.</>,
    ] },
  ],
}
