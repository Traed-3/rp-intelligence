import { IS_DEMO } from '@/lib/demo'

/**
 * Every finished form sends a copy of its PDF to the Construction Department mailbox (Trae 12/9/26: "econstruction
 * should get a copy of the pdf when it's completed, anything in Forms"). Forms carry no pricing, so this mailbox is safe.
 * A failed copy never blocks finishing the form; the PDF is still on the form and can be emailed by hand.
 */
export const FORMS_COPY_TO: string | null = IS_DEMO ? null : 'econstruction.rp@gmail.com'

/** The "send_to" box, filled in for the automatic copy, so each form's own Email PDF action sends it. */
export function formsCopyFd(): FormData | null {
  if (!FORMS_COPY_TO) return null
  const fd = new FormData()
  fd.set('send_to', FORMS_COPY_TO)
  return fd
}
