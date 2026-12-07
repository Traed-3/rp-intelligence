import type { WrittenGuide } from './types'

// Technical Help > Expenses for the office. Written from app/(app)/expenses (page.tsx, [id], receipts, report, cards),
// components/expenses/* and lib/expense-display.ts. Keep it in step with those screens when a button or label changes.

export const guide: WrittenGuide = {
  slug: 'expenses-office',
  title: 'Expenses: receipts, bills and the card audit',
  summary: 'Find any receipt, check receipts off against the monthly bills, and see where the money went.',
  audience: 'Office staff and managers',
  group: 'office',
  needs: { nav: ['/expenses'] },
  open: { href: '/expenses', label: 'Open Expenses' },
  parts: [
    { id: 'open', title: 'Open Expenses', steps: [
      <>Press <b>Expenses</b> in the menu. The page is called <b>Expenses &amp; Receipts</b>.</>,
      <>It holds every receipt turned in by email or through the app: who sent it, what it was for and how it was paid.</>,
      <>The four boxes at the top show what was spent this month and last month, how many of last month&rsquo;s receipts are not checked off against a bill, and how many receipts are on file. Press one of the first three to open those receipts.</>,
      <>Under them are the other pages: <b>Receipts by payment type</b>, <b>Spending report</b> and <b>Card &amp; account audit</b>.</>,
    ], note: <>Techs, mechanics and shop employees cannot open Expenses. They only turn in their own receipts. <b>Card &amp; account audit</b> shows only for owners, managers and office staff.</> },
    { id: 'find', title: 'Find a receipt', steps: [
      <>The list shows the newest receipts first, 100 at a time.</>,
      <>Press a chip to see one kind: <b>All</b>, <b>Truck / Asset</b>, <b>Project</b>, <b>Store</b>, <b>Shop Stock</b> or <b>Disposables - Stock</b>.</>,
      <>Type in the box that says <b>Vendor, job, person, what it was</b> and press <b>Search</b>. The chip you picked stays on.</>,
      <>Each line shows the date, the vendor and what it was, who sent it, what it was charged to, how it was paid, and the amount. A green <b>On bill</b> tag means it has been checked off.</>,
      <>Press <b>Open</b> at the end of a line to see the receipt picture or PDF in a new tab. Press anywhere else on the line to open the receipt&rsquo;s page.</>,
      <>To go back to everything, press <b>All</b> and clear the search box, or press <b>Clear the filter</b> when nothing matched.</>,
    ], note: <>&quot;Charged to&quot; is a truck number, a site or store number, or <b>Shop Stock</b> / <b>Disposables - Stock</b> for things bought for the shop. For anything older than the newest 100, press <b>Pick a month to see them all</b> at the bottom of the list.</> },
    { id: 'detail', title: 'The page for one receipt', steps: [
      <>The top shows the amount, the vendor and the date. Beside it: <b>On the bill</b> or <b>Not checked off</b>, the payment code, and <b>Return / credit</b> when the amount is a minus.</>,
      <><b>Details</b> lists who sent it, what it was charged to, the category, what it was, the vendor, how it was paid (with the last 4 of the card), fuel numbers, and notes.</>,
      <>If it is tied to a repair ticket or a construction project, press the ticket or project number to open it.</>,
      <><b>Email it came in with</b> shows on receipts that were emailed in: who sent it, when, the subject, what they typed, the attachment names, and any replies.</>,
      <><b>Receipt</b> shows the picture or PDF. Press <b>Open in a new tab</b> to see it full size.</>,
    ], note: <>This page is for looking. There is no edit or delete button on it.</> },
    { id: 'add', title: 'Add a receipt yourself', steps: [
      <>On <b>Expenses &amp; Receipts</b>, press <b>Add Receipt</b>.</>,
      <>Press <b>Take Photo or Upload Receipt</b> first. The app reads the receipt and fills in what it can, marked with an <b>auto</b> tag.</>,
      <>Check every box, pick what to charge it to and the payment method, and press <b>Submit Receipt</b>.</>,
      <>You land on the new receipt&rsquo;s page. The guide &quot;Turn in a receipt from your phone&quot; walks through the form box by box.</>,
    ] },
    { id: 'bypay', title: 'Receipts by payment type', steps: [
      <>From Expenses, press <b>Receipts by payment type</b>.</>,
      <>Press a month chip at the top, or <b>This year</b>. For other dates, set <b>From</b> and <b>To</b>.</>,
      <>Narrow it with <b>Payment type</b>, <b>Person</b>, <b>Show</b> (<b>All receipts</b>, <b>Not checked off</b>, <b>Checked off</b>) and <b>Search</b>, then press <b>Show</b>.</>,
      <>The first table, <b>Spent by payment type</b>, has a line for each card or account with how many receipts, how many are checked off, and the total. When several people used the same code, each person has a line under it.</>,
      <>Press a payment type, or a person under it, to see only those receipts. <b>Show all payment types</b> brings the rest back.</>,
      <>The receipts are listed under that, grouped by payment code and person, each group with its own subtotal. Press a line to open the receipt&rsquo;s page, or <b>Open</b> to see the picture.</>,
    ] },
    { id: 'checkoff', title: 'Check receipts off against a bill', steps: [
      <>On <b>Receipts by payment type</b>, pick the month and the payment type of the statement or bill in your hand.</>,
      <>In the <b>Compare to the bill</b> box, type the bill&rsquo;s total. It tells you <b>Matches the bill</b>, or how much is on the bill with no receipt, or how much more is in receipts than on the bill.</>,
      <>Go down the bill. For each charge, find the receipt and press the circle in the <b>On bill</b> column. It turns into a green check. Press it again to undo.</>,
      <>The line over the list keeps count: how many are checked off and how many are to go.</>,
      <>When every receipt on screen is on the bill, press <b>Check off all shown</b> and confirm. <b>Clear all shown</b> takes the checks back off.</>,
      <>Set <b>Show</b> to <b>Not checked off</b> and press <b>Show</b> to see what is left.</>,
    ], note: <>Checking off is for owners, managers, office staff and the construction manager, superintendent and admin. Everyone else who can open the page sees the checks but cannot change them. The number typed in <b>Compare to the bill</b> is a scratch pad: it is not saved.</> },
    { id: 'export', title: 'Print it or export it', steps: [
      <>On <b>Receipts by payment type</b>, press <b>Print / Save as PDF</b>. The paper has the summary and the list, with an empty box beside each receipt to tick by hand.</>,
      <>Press <b>Export CSV</b> on the same page for a spreadsheet of the receipts you are looking at, with the same dates and filters.</>,
      <><b>Spending report</b> and <b>Card &amp; Account Audit</b> each have their own <b>Export CSV</b> for what is on that page.</>,
    ] },
    { id: 'report', title: 'Spending report', steps: [
      <>From Expenses, press <b>Spending report</b>.</>,
      <>Pick the time: <b>This Month</b>, <b>Last Month</b>, <b>Last 30 Days</b> or <b>This Year</b>.</>,
      <>The boxes at the top show the total of all receipts, fuel receipts and gallons, everything except fuel, and the average receipt.</>,
      <>Four lists break the total down: <b>By person</b>, <b>By payment method</b>, <b>By truck or asset</b> and <b>By what it was charged to</b>. Each line shows its total and its share.</>,
      <>Press any line to see the receipts behind it. A line with one receipt opens that receipt. A line with several opens them in <b>Receipts by payment type</b>, where <b>Show everything</b> takes the narrowing back off.</>,
    ] },
    { id: 'audit', title: 'Card & account audit', steps: [
      <>From Expenses, press <b>Card &amp; account audit</b>. Owners, managers and office staff only.</>,
      <>Pick a card in the <b>Cards</b> row or a vendor account in the <b>Accounts</b> row. Use the arrows on the right to change the month.</>,
      <>The list is every receipt emailed in with that code in the subject line, with the amount typed in the subject.</>,
      <>The <b>Flags</b> column marks what to look at: <b>Possible duplicate</b>, <b>Subject ≠ receipt total</b> (the receipt&rsquo;s own total shows under the amount), <b>No amount in subject</b>, <b>Refund / credit</b>, <b>Policy review</b> and <b>No job or asset #</b>.</>,
      <>Press <b>Needs review</b> to see only flagged receipts, or <b>Not matched</b> for the ones not yet matched to the statement. <b>All</b> shows everything.</>,
      <>Press the circle in <b>On bill</b> when you find the charge on the statement, or <b>Mark all shown as matched</b> for every line on screen. Press a green check to undo it.</>,
      <>Press a line to open the emailed receipt. <b>By person</b> on the right totals each person and says how many of theirs need review.</>,
    ], note: <>This page reads the emails as they came in, so it shows what the tech typed in the subject. Its <b>On bill</b> check is separate from the one on Receipts by payment type: checking one does not check the other. A receipt with only <b>No job or asset #</b> does not count as needing review.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <>&quot;No receipts match. Widen the dates or clear a filter.&quot;: set <b>Payment type</b> to <b>All payment types</b>, <b>Person</b> to <b>Everyone</b>, <b>Show</b> to <b>All receipts</b>, empty <b>Search</b>, and press <b>Show</b>.</>,
      <>The circle in <b>On bill</b> is gray and does nothing: your login can look but not check off. Ask an owner or manager.</>,
      <>&quot;Only owners, managers and office staff can check receipts off.&quot;: the same thing, when you press <b>Check off all shown</b>.</>,
      <>A circle turns red after you press it: that check did not save. Press it again.</>,
      <>&quot;The card and account audit is limited to owners, managers and office staff.&quot;: your login cannot use that page.</>,
      <>A receipt is charged to the wrong thing or has the wrong amount: it cannot be changed on its page. Tell an owner or manager.</>,
    ] },
  ],
}
