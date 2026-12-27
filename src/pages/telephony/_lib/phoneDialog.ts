/** On a phone, a dialog's or sheet's own close button is a full touch target in its corner. */
export const PHONE_CLOSE =
  'max-md:[&>button:last-child]:right-2 max-md:[&>button:last-child]:top-2 max-md:[&>button:last-child]:flex max-md:[&>button:last-child]:h-11 max-md:[&>button:last-child]:w-11 max-md:[&>button:last-child]:items-center max-md:[&>button:last-child]:justify-center';

/**
 * Added to a large dialog's classes: under 768 px it fills the screen instead
 * of floating, its close button is a full touch target, and it appears without
 * the zoom that is meant for a centred box. Dialogs render outside the page,
 * so the touch rules of `.owner-app-touch` have to be asked for again.
 */
export const PHONE_DIALOG =
  'owner-app-touch max-md:left-0 max-md:top-0 max-md:h-dvh max-md:w-screen max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:border-0 max-md:data-[state=open]:animate-none max-md:data-[state=closed]:animate-none ' +
  PHONE_CLOSE;
