import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const COST = 32768;
const BLOCK_SIZE = 8;
// OWASP's 32 MiB scrypt profile balances memory and CPU for a reception PC.
const PARALLELISM = 3;
const LENGTH = 64;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      LENGTH,
      { N: COST, r: BLOCK_SIZE, p: PARALLELISM, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${COST}$${BLOCK_SIZE}$${PARALLELISM}$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split("$");
  if (
    parts.length !== 6 ||
    parts[0] !== "scrypt" ||
    parts[1] !== String(COST) ||
    parts[2] !== String(BLOCK_SIZE) ||
    parts[3] !== String(PARALLELISM) ||
    !/^[a-f0-9]{32}$/.test(parts[4] ?? "") ||
    !/^[a-f0-9]{128}$/.test(parts[5] ?? "")
  )
    return false;
  const expected = Buffer.from(parts[5]!, "hex");
  const actual = await derive(password, Buffer.from(parts[4]!, "hex"));
  return timingSafeEqual(expected, actual);
}

// A validly formatted non-user hash ensures unknown accounts still run scrypt.
export const DUMMY_PASSWORD_HASH = `scrypt$${COST}$${BLOCK_SIZE}$${PARALLELISM}$${"0".repeat(32)}$${"0".repeat(128)}`;
