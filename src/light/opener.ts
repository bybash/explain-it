/** The program that opens a file or an address in the default browser, with no shell between. */
export const opener = (
  platform: string,
  target: string,
): { readonly file: string; readonly args: string[] } => {
  if (platform === "darwin") return { file: "open", args: [target] };
  if (platform === "win32")
    return { file: "rundll32", args: ["url.dll,FileProtocolHandler", target] };
  return { file: "xdg-open", args: [target] };
};
