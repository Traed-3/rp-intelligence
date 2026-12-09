// Menu lists that fold back up by themselves (Trae, 12/9/26: "a time frame for the folders listed when you click the arrow
// ... so it will automatically roll back up, and a setting that turns it off so it acts just like it does now", and the
// same for the main menu: "when you open Construction I want a way to automatically close the menu back up").
// Pure: used by RPMail's mailbox menu and the main RP Intelligence menu, and checked by the tests.

/** The choices, in minutes. 0 = never fold by itself, the standard (the menus act as they always have). */
export const FOLD_CHOICES = [0, 1, 2, 5, 10, 15, 30, 60] as const

/** A stored value made safe: one of the choices, anything else = 0 (never). */
export const foldMinutes = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return (FOLD_CHOICES as readonly number[]).includes(n) ? n : 0
}

export const foldLabel = (m: number) => m ? `After ${m} minute${m === 1 ? '' : 's'}` : 'Never (stay open until I close it)'

/**
 * Which open lists are due to fold: those last opened or used `minutes` or more ago. A list with no time yet counts from
 * now (it has only just been seen open). With `minutes` 0 nothing ever folds.
 */
export function dueToFold(open: readonly string[], lastUsed: Readonly<Record<string, number>>, minutes: number, now: number): string[] {
  if (!minutes) return []
  return open.filter(k => now - (lastUsed[k] ?? now) >= minutes * 60_000)
}
