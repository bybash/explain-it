type Raw = Readonly<Record<string, unknown>>;

const part = (raw: Raw, key: string): Raw | undefined => {
  const value = raw[key];
  return value !== null && typeof value === "object" ? (value as Raw) : undefined;
};

/**
 * The default look in words, for Settings (4.7): one line per part it keeps,
 * nothing for what it leaves to each project.
 */
export const lookSummary = (raw: Raw): readonly string[] => {
  const lines: string[] = [];
  const format = part(raw, "output")?.format;
  if (format === "vertical") lines.push("Vertical");
  if (format === "landscape") lines.push("Landscape");
  const theme = part(raw, "theme");
  if (typeof theme?.palette === "string")
    lines.push(`Palette: ${[theme.palette, theme.mode].filter(Boolean).join(", ")}`);
  else if (theme?.palette) lines.push("Palette: your own colours");
  if (typeof raw.font === "string") lines.push(`Font: ${raw.font}`);
  if (part(raw, "logo")) lines.push("A logo");
  const voice = part(raw, "voice");
  if (voice?.enabled === false) lines.push("No voice");
  else if (typeof voice?.id === "string") lines.push(`Voice: ${voice.id}`);
  const music = part(raw, "music");
  if (music?.enabled === false) lines.push("No music");
  else if (typeof music?.mood === "string") lines.push(`Music: ${music.mood}`);
  const end = part(part(raw, "cards") ?? {}, "end");
  if (typeof end?.headline === "string") lines.push(`End card: ${end.headline}`);
  return lines;
};
