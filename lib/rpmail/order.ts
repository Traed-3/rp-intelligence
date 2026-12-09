// RPMail: the person's own order of mailboxes. Pure, used by the page and checked by the tests.
//
// One saved list (rpmail_prefs.data.order) holds both the mailboxes and the dashboard blocks (plate, jobs, needs,
// summary), because the dashboard shows them together. Moving a mailbox in the mail window's menu (Trae, 12/9/26: "grab
// the accounts and move them in the order I want them") must leave the dashboard blocks where they were.

/**
 * The saved order after moving mailbox `id` to just before (or just after) mailbox `target`.
 * `boxIds` are the person's mailboxes in the order shown now. Every place in `saved` that held a mailbox gets the next
 * mailbox of the new order; anything else in `saved` (a dashboard block, or a mailbox the person no longer has) keeps
 * its place; mailboxes not in `saved` yet go at the end in their new order.
 */
export function moveBoxTo(saved: readonly string[], boxIds: readonly string[], id: string, target: string, after: boolean): string[] {
  if (id === target || !boxIds.includes(id) || !boxIds.includes(target)) return [...saved]
  const next = boxIds.filter(x => x !== id)
  next.splice(next.indexOf(target) + (after ? 1 : 0), 0, id)
  const isBox = new Set(boxIds)
  const queue = [...next]
  const out = saved.map(k => isBox.has(k) ? queue.shift()! : k)
  return [...out, ...queue]
}
