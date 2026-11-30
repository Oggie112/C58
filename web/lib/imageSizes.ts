// `sizes` hints for card images, so phones don't download desktop-sized
// files. Without one, next/image assumes an image fills the whole screen.
// Breakpoints match Tailwind's md (768px), and 1248px is where the 1200px
// container plus its 24px side padding stops growing.

// The full-width featured card. It's narrower in the hero (max 576px), but
// that card sits below the fold, so the slight over-fetch is harmless.
export const FEATURED_CARD_SIZES = '(min-width: 1248px) 1200px, 100vw'

// Cards in the two-column event grid and the blog grid (three columns from
// 1024px, where these hints over-fetch slightly)
export const GRID_CARD_SIZES = '(min-width: 1248px) 600px, (min-width: 768px) 50vw, 100vw'
