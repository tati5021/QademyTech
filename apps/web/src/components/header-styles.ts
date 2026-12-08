/** Header item styles, shared by the server-rendered header and the client-side hover menus. */

/** Text items in the header. `data-open` keeps the highlight while an item's menu shows. */
export const headerItem =
  'h-10 shrink-0 items-center rounded-md px-3 text-body-sm text-text transition-colors hover:bg-teal-100 hover:text-teal-800 focus-visible:bg-teal-100 focus-visible:text-teal-800 data-[open=true]:bg-teal-100 data-[open=true]:text-teal-800';

/** Square icon items (cart, search, language). */
export const headerIconItem =
  'grid size-10 shrink-0 place-items-center rounded-md text-text transition-colors hover:bg-teal-100 hover:text-teal-800 focus-visible:bg-teal-100 data-[open=true]:bg-teal-100 data-[open=true]:text-teal-800';
