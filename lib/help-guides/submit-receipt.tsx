import type { WrittenGuide } from './types'

// Technical Help > Turn in a receipt from your phone. Written from app/(app)/expenses/new (page.tsx, expense-form.tsx),
// app/(app)/expenses/actions.ts (createExpense) and components/ui/image-upload.tsx. Keep it in step with those screens.

export const guide: WrittenGuide = {
  slug: 'submit-receipt',
  title: 'Turn in a receipt from your phone',
  summary: 'Take a picture of the receipt, check what the app read off it, and send it to the office.',
  audience: 'Techs and anyone who buys for the company',
  group: 'field',
  needs: { nav: ['/expenses/new', '/expenses'] },
  open: { href: '/expenses/new', label: 'Submit a receipt' },
  parts: [
    { id: 'open', title: 'Get to the receipt form', steps: [
      <>Techs: press <b>Submit Receipt</b> in the menu. On a phone it is one of the squares on the home screen.</>,
      <>If you have <b>Forms</b>, you can also open <b>Forms</b> and press the <b>Submit a Receipt</b> tile.</>,
      <>Office staff: open <b>Expenses</b> in the menu and press <b>Add Receipt</b>.</>,
      <>The page is called <b>Submit a Receipt</b>. Do one receipt at a time.</>,
    ] },
    { id: 'photo', title: 'Take the picture first', steps: [
      <>Under <b>1. Snap the receipt</b>, press <b>Take Photo or Upload Receipt</b>. On a phone the camera opens.</>,
      <>Lay the receipt flat, get the whole thing in the picture, and take it.</>,
      <>The button says <b>Uploading &amp; compressing…</b>, then you see <b>Reading the receipt…</b>. Wait for it to finish.</>,
      <>Wrong picture? Press the red <b>X</b> on the corner of the picture and take it again.</>,
    ], note: <>If the job or store number is not printed on the receipt, write it on the receipt before you take the picture. The app looks for it.</> },
    { id: 'auto', title: 'What the app fills in', steps: [
      <>When it is done you see a line like <b>Filled 6 fields</b>. Every box the app filled has a small purple <b>auto</b> tag beside its name.</>,
      <>It can fill the date, amount, vendor, description, payment method, the last 4 of the card, what to charge it to, and the category.</>,
      <>On a computer, hold the mouse over an <b>auto</b> tag to see why the app picked that answer.</>,
      <>Yellow lines under the picture are warnings, for example that the photo was hard to read or the date is in the future. Read them.</>,
      <>Nothing is sent yet. Change any box that is wrong. The <b>auto</b> tag goes away on a box once you change it.</>,
    ] },
    { id: 'amount', title: 'Check the date and amount', steps: [
      <><b>Date</b> is the day on the receipt. It starts on today if the app could not read one.</>,
      <><b>Amount ($)</b> is the total you paid, tax included. Check it against the receipt.</>,
      <>Both of these must be filled in before the receipt will send.</>,
    ] },
    { id: 'charge', title: 'Pick what to charge it to', steps: [
      <>Under <b>Charge To</b>, press one: <b>Truck</b>, <b>Store #</b>, <b>Project</b> or <b>Shop Stock</b>.</>,
      <><b>Truck</b>: pick the truck or equipment in <b>Truck / Asset</b>.</>,
      <><b>Store #</b>: type or pick the number in <b>Store Number</b>.</>,
      <><b>Project</b>: pick the job in <b>Construction Project</b>. If it is field or service work that is not in that list, type the number in <b>Or Project #</b>.</>,
      <><b>Shop Stock</b>: under <b>Which stock?</b> leave it on <b>Shop Stock</b>, or pick <b>Disposables - Stock</b> for gloves, rags, shop towels and blades.</>,
    ] },
    { id: 'category', title: 'Pick the category', steps: [
      <>For a truck or a store, pick from <b>Category</b>. If nothing fits, type your own in <b>Custom Category</b> and leave Category alone.</>,
      <>For a project, <b>Category</b> offers the lines from that project&rsquo;s bid. Pick one or type your own.</>,
      <>Shop Stock has no category. The <b>Which stock?</b> answer is all it needs.</>,
    ] },
    { id: 'fuel', title: 'Fuel receipts', steps: [
      <>Tick <b>This is a fuel receipt</b>. The app ticks it for you when it can tell the receipt is for fuel.</>,
      <>Make sure the truck is picked. If you are charging a store or a project, pick it in <b>Truck fueled</b>.</>,
      <>Type the <b>Mileage</b>. It is printed on the fuel receipt. <b>Gallons</b> is filled in if the app could read it.</>,
      <>Press the <b>Oil level</b>: <b>3</b>, <b>5</b>, <b>7</b> or <b>9</b>. 3 is low, 9 is full.</>,
    ], note: <>The mileage you type keeps the truck&rsquo;s mileage up to date. An oil level of 3 sends the shop a low oil notice for that truck.</> },
    { id: 'pay', title: 'How it was paid', steps: [
      <>Under <b>Payment Method</b>, press the code for the card or account you used. <b>Selected:</b> shows the one you picked.</>,
      <>Not in the list? Press <b>+ Other</b> and type the code.</>,
      <><b>Card last 4</b> is the last four numbers of the card, as printed on the receipt. Fix it if the app read it wrong.</>,
    ], note: <>The app remembers which card number goes with which person. If it says the card on the receipt is not your card on file, check that you took a picture of the right receipt.</> },
    { id: 'rest', title: 'Vendor, description and notes', steps: [
      <><b>Vendor / Store</b> is where you bought it.</>,
      <><b>Description</b> is what you bought, in a few words.</>,
      <><b>Linked Ticket (optional)</b> ties the receipt to an open repair ticket. Leave it on <b>None</b> if there is not one. It does not show for a project.</>,
      <><b>Notes</b> is for anything else the office should know.</>,
    ] },
    { id: 'send', title: 'Send it in', steps: [
      <>Look over the whole form once more, then press <b>Submit Receipt</b> at the bottom.</>,
      <>Techs see a green bar: <b>Receipt turned in. You can add another one below.</b> The form is empty and ready for the next receipt.</>,
      <>Office staff land on the page for that receipt in Expenses.</>,
      <><b>Cancel</b> leaves without sending anything.</>,
    ], note: <>Once it is sent, the office sees it in Expenses with your name, the picture, and what it was charged to. Techs cannot open Expenses, so if you sent something wrong, tell the office.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <>&quot;Couldn&rsquo;t read it automatically&quot;: the picture is still attached. Fill in the boxes yourself and send it.</>,
      <>Red words under the photo button, such as &quot;Upload failed&quot;: the picture did not go up. Check your signal and press <b>Take Photo or Upload Receipt</b> again.</>,
      <>&quot;Amount must be more than $0.&quot;: type the total in <b>Amount ($)</b>.</>,
      <>&quot;Pick the truck that was fueled.&quot;, &quot;Enter the mileage (it is printed on the fuel receipt).&quot; or &quot;Pick the oil level: 3, 5, 7 or 9.&quot;: fill that in under <b>This is a fuel receipt</b>, or untick it if it is not fuel.</>,
      <>The button says <b>Reading receipt…</b> and will not press: the app is still reading the picture. Wait a few seconds.</>,
    ] },
  ],
}
