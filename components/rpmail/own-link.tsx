'use client'

import { useSyncExternalStore } from 'react'

// The link to the person's own RPMail (the one that runs on a computer, e.g. Trae's on the Mac Studio).
// On an iPhone or iPad a link from RP Intelligence cannot open it: the Home Screen app keeps its own cookies and
// ignores links that open a new window, and the computer's RPMail only lets a phone in when it is opened directly,
// not from another website. So on those devices it says to use the RPMail icon on the Home Screen instead
// (made in Safari once, after the phone has been given its link).

const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)   // an iPad can say it is a Mac
const nothing = () => () => {}

export function OwnRpmailLink({ url, label }: { url: string; label: string }) {
  const onApple = useSyncExternalStore(nothing, apple, () => false)
  if (onApple) return <span>Your own RPMail opens from its icon on your Home Screen.</span>
  return <a className="underline" href={url} target="_blank" rel="noopener noreferrer">{label}</a>
}
