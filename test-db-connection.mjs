import "dotenv/config";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
console.log("DATABASE_URL presente:", !!url);
if (url) {
  console.log("Host/porta usados:", url.replace(/:\/\/[^@]+@/, "://***@"));
}

const sql = postgres(url, { prepare: false, connect_timeout: 10 });

try {
  const result = await sql`select 1 as ok`;
  console.log("CONEXAO OK:", result);
} catch (err) {
  console.error("ERRO REAL:", err);
} finally {
  await sql.end({ timeout: 1 });
  process.exit(0);
}
