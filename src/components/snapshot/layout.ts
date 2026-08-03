// One grid template for every row on the screen.
//
// THE TEN and EVERYTHING ELSE are the same table read twice, so their columns
// have to line up exactly — a reader scanning down the owner column should not
// have to re-find it halfway down the page. Both sections and the header import
// from here so the alignment cannot drift.

export const ROW_GRID =
  'grid grid-cols-[1.25rem_1.75rem_minmax(0,1fr)_11rem_12rem_5rem_1.75rem] items-center gap-x-3'

/** Below this the columns stop being readable, so the table scrolls instead. */
export const TABLE_MIN_WIDTH = 'min-w-[900px]'
