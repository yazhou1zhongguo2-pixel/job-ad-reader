import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const secret = () => randomBytes(32).toString("hex");
const password = secret();
const entries = [
  "NODE_ENV=production",
  "PORT=3000",
  "APP_URL=http://127.0.0.1:3000",
  "POSTGRES_PASSWORD=" + password,
  "DATABASE_URL=postgresql://jobreader:" + password + "@127.0.0.1:55432/jobreader",
  "AUTH_SECRET=" + secret(),
  "ENCRYPTION_SECRET=" + secret(),
  "STORAGE_BACKEND=local",
  "FLAG_ENABLE_GUEST_LOGIN=true",
];
try {
  writeFileSync(new URL("../.env", import.meta.url), entries.join("\n") + "\n", { flag: "wx", mode: 0o600 });
  console.log("Created .env for the local workbench. Keep this file private.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Keeping your existing .env. Check database settings before continuing.");
}
