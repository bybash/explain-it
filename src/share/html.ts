/** Text made safe inside HTML, in an element or a quoted attribute: `& < > " '` as character references. */
export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * JSON that can sit inside a script element: no `<` can end it early, and
 * the JSON reads the same, since `\u003c` is `<`.
 */
export const inJson = (data: unknown): string => JSON.stringify(data).replaceAll("<", "\\u003c");

/** Script text that cannot end its element early: `<\/script` reads as `</script` in JavaScript. */
export const inScript = (script: string): string => script.replace(/<\/(script)/gi, "<\\/$1");
