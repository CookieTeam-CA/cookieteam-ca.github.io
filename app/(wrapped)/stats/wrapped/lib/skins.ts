/** Bedrock accounts (Floodgate) have no Java profile, so their skins are part of the snapshot. */
export const isBedrock = (uuid: string) => uuid.startsWith("00000000-");
export const skinUrl = (uuid: string) => isBedrock(uuid) ? `/wrapped/skins/${uuid}.png` : `https://minotar.net/skin/${uuid.replaceAll("-", "")}`;
export const headUrl = (uuid: string) => isBedrock(uuid) ? `/wrapped/skins/${uuid}-head.png` : `https://minotar.net/helm/${uuid.replaceAll("-", "")}/64`;
/** Bedrock names start with a dot, which should not matter for sorting and searching. */
export const plainName = (name: string) => name.replace(/^\./, "");
