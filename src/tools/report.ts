export function listSection(title: string, lines: string[] | null): string {
  if (!lines || lines.length === 0) return "";
  return `\n**${title}**\n${lines.map((l) => `- ${l}`).join("\n")}\n`;
}

export function linkList(title: string, links: { text: string; url: string }[]): string {
  if (links.length === 0) return `**${title}**\n\n_No results._\n`;
  return `**${title}**\n${links.map((l) => `- [${l.text || l.url}](${l.url})`).join("\n")}\n`;
}
