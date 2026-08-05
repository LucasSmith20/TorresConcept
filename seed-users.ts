import "dotenv/config";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { eq } from "drizzle-orm";
import { users } from "./drizzle/schema";

// Seeds (or updates) a handful of initial users.
//
// SECURITY: no passwords are hardcoded here. Each user gets either the
// password from its SEED_PASSWORD_<USERNAME> env var, or a freshly
// generated random one printed ONCE to the console — copy it immediately
// and ask the user to change it after first login.
//
// Run with: DATABASE_URL=... npx tsx seed-users.ts

const SALT_ROUNDS = 12;

const USERS_TO_SEED = [
  {
    name: "Lucas Cardoso Torres",
    username: "lc.torres",
    role: "admin" as const,
    perfilAcesso: "admin" as const,
    tipoSalario: "mensal" as const,
    diaVale: 20,
  },
  {
    name: "Luis Vitor",
    username: "ls.vitor",
    role: "admin" as const,
    perfilAcesso: "admin" as const,
    tipoSalario: "mensal" as const,
    diaVale: 20,
  },
  {
    name: "MD Nascimento",
    username: "md.nascimento",
    role: "user" as const,
    perfilAcesso: "auxiliar" as const,
    tipoSalario: "semanal" as const,
    diaVale: 20,
  },
];

function envKeyFor(username: string) {
  return `SEED_PASSWORD_${username.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
}

function resolvePassword(username: string): { password: string; generated: boolean } {
  const fromEnv = process.env[envKeyFor(username)];
  if (fromEnv && fromEnv.length >= 8) {
    return { password: fromEnv, generated: false };
  }
  return { password: crypto.randomBytes(9).toString("base64url"), generated: true };
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required (set it in your environment or .env file).");
  }

  const client = postgres(process.env.DATABASE_URL, { prepare: false });
  const db = drizzle(client);
  const generatedCredentials: { username: string; password: string }[] = [];

  for (const u of USERS_TO_SEED) {
    const { password, generated } = resolvePassword(u.username);
    if (generated) generatedCredentials.push({ username: u.username, password });
    const hash = await bcrypt.hash(password, SALT_ROUNDS);

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.username, u.username)).limit(1);

    if (existing.length > 0) {
      await db
        .update(users)
        .set({
          name: u.name,
          senhaHash: hash,
          role: u.role,
          perfilAcesso: u.perfilAcesso,
          tipoSalario: u.tipoSalario,
          diaVale: u.diaVale,
          ativo: true,
        })
        .where(eq(users.username, u.username));
      console.log(`🔄 Atualizado: ${u.username} (${u.name})`);
    } else {
      await db.insert(users).values({
        name: u.name,
        username: u.username,
        senhaHash: hash,
        role: u.role,
        perfilAcesso: u.perfilAcesso,
        tipoSalario: u.tipoSalario,
        diaVale: u.diaVale,
        ativo: true,
      });
      console.log(`✅ Criado: ${u.username} (${u.name})`);
    }
  }

  await client.end();

  if (generatedCredentials.length > 0) {
    console.log("\n🔑 Senhas geradas automaticamente (copie agora — não serão mostradas de novo):");
    for (const c of generatedCredentials) {
      console.log(`   ${c.username} → ${c.password}`);
    }
    console.log("   Peça para cada utilizador alterar a senha após o primeiro login.");
  }

  console.log("\n🎉 Seed concluído!");
}

main().catch((e) => {
  console.error("❌ Erro:", e.message);
  process.exit(1);
});
