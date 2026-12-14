import "dotenv/config";
import { createDb, applyPragmas } from "../src/lib/db";
import { createUser } from "../src/modules/users/service";

const name = process.argv.slice(2).join(" ");
if (!name) {
  console.error("Usage : npm run user:create <prénom>");
  process.exit(1);
}
const db = createDb(process.env.DATABASE_URL ?? "file:./data/stylist.db");
await applyPragmas(db);
const user = await createUser(db, name);
console.log(`Profil créé : ${user.name} (${user.id})`);
await db.$disconnect();
