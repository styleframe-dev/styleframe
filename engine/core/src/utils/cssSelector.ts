/**
 * Printable ASCII characters other than letters, digits, `-` and `_`.
 * Each one needs a backslash escape to stay part of a class selector.
 */
const SELECTOR_SPECIAL_CHARACTERS = /[ -,./:-@[-^`{-~]/g;

/**
 * Convert a raw class name to a CSS selector by adding a `.` prefix
 * and escaping special characters.
 */
export function classNameToCssSelector(className: string): string {
	return `.${className.replaceAll(SELECTOR_SPECIAL_CHARACTERS, String.raw`\$&`)}`;
}
