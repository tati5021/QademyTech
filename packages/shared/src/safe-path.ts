/**
 * Addresses that a link may ask Qademy to go to after logging in or signing up (`?next=`): only a path on this site.
 *
 * It must start with exactly one slash. A browser reads "//other.example" and "/\other.example" as another site, and it
 * drops tabs and line breaks before reading an address, so "/<tab>/other.example" is another site too: control
 * characters and backslashes are refused anywhere in it.
 */
// eslint-disable-next-line no-control-regex
const PATH_ON_THIS_SITE = /^\/(?!\/)[^\u0000-\u001f\u007f\\]*$/;

/** The value if it is a path on this site, otherwise null. */
export const safePath = (value: unknown): string | null => (typeof value === 'string' && value.length <= 2000 && PATH_ON_THIS_SITE.test(value) ? value : null);
