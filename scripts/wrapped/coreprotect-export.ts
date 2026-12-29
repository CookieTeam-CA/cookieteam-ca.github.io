/**
 * Shrinks a CoreProtect database to the JSON that build.ts needs, so the
 * database itself never has to leave the machine it is on:
 *   bun scripts/wrapped/coreprotect-export.ts <database.db> <coreprotect.json> [table prefix]
 */
import { readCoreProtect } from "./coreprotect";
import { SEASON_START } from "./season";

const [database, output, prefix] = process.argv.slice(2);
if (!database || !output) throw new Error("Usage: bun scripts/wrapped/coreprotect-export.ts <database.db> <coreprotect.json> [table prefix]");
const data = readCoreProtect(database, SEASON_START / 1000, prefix, message => console.log(message));
await Bun.write(output, JSON.stringify(data));
console.log(`${output}: ${Object.keys(data.players).length} Spieler`);
