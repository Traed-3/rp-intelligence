/**
 * Color schemes and accents (Trae, 12/10/26). A person picks one light scheme, one dark scheme and one accent from the
 * Colors button beside the light / dark switch. The choice is kept on the device, like light / dark itself, and is put on
 * <html> as data-scheme-light / data-scheme-dark / data-accent before the page paints (components/ui/theme-toggle.tsx).
 * The colors themselves are in app/globals.css ("COLOR SCHEMES AND ACCENTS"); the swatches here only draw the picker.
 * A new scheme: add its block there, then its entry here. 'classic' / 'gold' mean "no attribute" = the colors in :root / .dark.
 * WARM SAND IS THE LIGHT DEFAULT (Trae, 12/10/26: "make warm sand the default now - i love it"): `fallback` below is what a
 * device that has never picked gets. Picking Classic stores 'classic', so that choice still sticks.
 */
export type Swatch = { paper: string; card: string; side: string; ink: string }
export type Scheme = { key: string; label: string; desc: string; swatch: Swatch }

export const DARK_SCHEMES: Scheme[] = [
  { key: 'classic', label: 'Navy', desc: 'The standard dark look: dark blue backing.', swatch: { paper: '#0f1622', card: '#172131', side: '#0d1a30', ink: '#e6ebf3' } },
  { key: 'graphite-blue', label: 'Graphite, blue boxes', desc: 'Dark gray backing, lighter blue boxes, white numbers.', swatch: { paper: '#16171a', card: '#263a5c', side: '#0e0f11', ink: '#ffffff' } },
  { key: 'graphite-gray', label: 'Graphite, gray boxes', desc: 'Dark gray backing, lighter gray boxes, white numbers.', swatch: { paper: '#16171a', card: '#3a3d44', side: '#0e0f11', ink: '#ffffff' } },
  { key: 'carbon', label: 'Carbon', desc: 'Black backing with charcoal boxes. The highest contrast.', swatch: { paper: '#09090a', card: '#151618', side: '#000000', ink: '#ffffff' } },
  { key: 'slate', label: 'Slate Steel', desc: 'Blue-gray, between navy and plain gray.', swatch: { paper: '#1a2029', card: '#232b37', side: '#11161d', ink: '#ffffff' } },
]

export const LIGHT_SCHEMES: Scheme[] = [
  { key: 'warm-sand', label: 'Warm Sand', desc: 'The standard light look: soft cream backing, less glare than white.', swatch: { paper: '#f4efe4', card: '#fffdf8', side: '#172742', ink: '#1e2535' } },
  { key: 'classic', label: 'Classic', desc: 'The original light look: light gray backing, navy menu.', swatch: { paper: '#f5f6f9', card: '#ffffff', side: '#12294d', ink: '#152237' } },
  { key: 'daylight', label: 'Daylight', desc: 'A white menu, so the whole screen is light.', swatch: { paper: '#f3f5f8', card: '#ffffff', side: '#ffffff', ink: '#14305a' } },
  { key: 'harbor', label: 'Harbor Blue', desc: 'Pale blue backing with brighter blue headings.', swatch: { paper: '#e8eff8', card: '#ffffff', side: '#0e2448', ink: '#1b4f9e' } },
  { key: 'graphite-white', label: 'Graphite & White', desc: 'Gray backing, charcoal menu, black numbers.', swatch: { paper: '#ecedef', card: '#ffffff', side: '#1d1f23', ink: '#000000' } },
]

export const ACCENTS = [
  { key: 'gold', label: 'Gold', color: '#f0b43a' },
  { key: 'silver', label: 'Silver', color: '#d5dae1' },
  { key: 'blue', label: 'Steel blue', color: '#6fa8e8' },
  { key: 'orange', label: 'Safety orange', color: '#f58a3c' },
] as const

export const SCHEME_LIGHT_KEY = 'rp-scheme-light'
export const SCHEME_DARK_KEY = 'rp-scheme-dark'
export const ACCENT_KEY = 'rp-accent'

/** What is stored -> what goes on <html>. `standard` = the value that needs no attribute; `fallback` = what a device that
 *  never picked (or holds a value not on the list) gets. */
export const COLOR_ATTRS = [
  { store: SCHEME_LIGHT_KEY, attr: 'data-scheme-light', keys: LIGHT_SCHEMES.map(s => s.key), standard: 'classic', fallback: 'warm-sand' },
  { store: SCHEME_DARK_KEY, attr: 'data-scheme-dark', keys: DARK_SCHEMES.map(s => s.key), standard: 'classic', fallback: 'classic' },
  { store: ACCENT_KEY, attr: 'data-accent', keys: ACCENTS.map(a => a.key as string), standard: 'gold', fallback: 'gold' },
]

/** Runs inside `themeScript` before the first paint, so a chosen scheme never flashes the standard colors first. */
export const colorScript = `try{var e=document.documentElement;${JSON.stringify(COLOR_ATTRS.map(c => [c.store, c.attr, c.keys, c.standard, c.fallback]))}.forEach(function(c){var v=null;try{v=localStorage.getItem(c[0])}catch(x){}if(!v||c[2].indexOf(v)<0)v=c[4];if(v!==c[3])e.setAttribute(c[1],v);else e.removeAttribute(c[1])})}catch(x){}`

/** The three choices of a device that never picked, as the picker's store string (light|dark|accent). */
export const COLOR_DEFAULTS = COLOR_ATTRS.map(c => c.fallback).join('|')
