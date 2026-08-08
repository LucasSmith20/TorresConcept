import "dotenv/config";
import { readFileSync } from "fs";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { prepare: false, connect_timeout: 15 });
const script = readFileSync(new URL("./add-reputacao-chat-schema.sql", import.meta.url), "utf8");

try {
  await sql.unsafe(script);
  console.log("SCHEMA APLICADO COM SUCESSO");
} catch (err) {
  console.error("ERRO AO APLICAR:", err);
} finally {
  await sql.end({ timeout: 1 });
  process.exit(0);
}
