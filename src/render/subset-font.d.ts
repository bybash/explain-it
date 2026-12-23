// subset-font has no types of its own; this is the one way it is used (picture-font.ts).
declare module "subset-font" {
  const subsetFont: (
    font: Buffer,
    text: string,
    options: { readonly targetFormat: "woff2"; readonly notdefOutline: boolean },
  ) => Promise<Buffer>;
  // biome-ignore lint/style/noDefaultExport: it is what the package exports.
  export default subsetFont;
}
