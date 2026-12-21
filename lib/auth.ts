import crypto from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { getDb } from "./db";
import { ToolError } from "./errors";
import { normAllergens, normDiet, type Diet } from "./guardrails";

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;

export interface UserProfile {
  id: string;
  email: string | null;
  name: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  diet: Diet;
  allergens: string[];
  budget: number;
}

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const newToken = () => `tw_${crypto.randomBytes(24).toString("base64url")}`;
const newId = (p: string) => `${p}_${crypto.randomBytes(8).toString("base64url")}`;

function canonCity(city: unknown): string {
  const hit = CITIES.find((c) => c.toLowerCase() === String(city ?? "").trim().toLowerCase());
  if (!hit) throw new ToolError("INVALID_CITY", `city must be one of: ${CITIES.join(", ")}`);
  return hit;
}

function rowToProfile(r: Record<string, any>): UserProfile {
  return {
    id: r.id, email: r.email, name: r.name, address: r.address, city: r.city,
    lat: r.lat == null ? null : Number(r.lat), lng: r.lng == null ? null : Number(r.lng),
    diet: r.diet, allergens: r.allergens ?? [], budget: Number(r.budget),
  };
}

export const ProfileInput = z.object({
  name: z.string().max(80).optional(),
  address: z.string().max(300).optional(),
  city: z.string().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  diet: z.string().optional(),
  allergens: z.union([z.array(z.string()), z.string()]).optional(),
  budget: z.number().int().positive().max(1_000_000).optional(),
});

export async function getProfile(userId: string): Promise<UserProfile> {
  const db = await getDb();
  const [r] = await db.query("SELECT * FROM users WHERE id=$1", [userId]);
  if (!r) throw new ToolError("NO_USER", "User not found");
  return rowToProfile(r);
}

async function issueToken(userId: string): Promise<string> {
  const db = await getDb();
  const token = newToken();
  await db.query("INSERT INTO tokens (token_hash, user_id) VALUES ($1,$2)", [sha(token), userId]);
  return token;
}

export async function authenticate(token: string | null | undefined): Promise<UserProfile | null> {
  if (!token) return null;
  const db = await getDb();
  const [r] = await db.query("SELECT u.* FROM tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=$1", [sha(token)]);
  return r ? rowToProfile(r) : null;
}

export function bearerFrom(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}

function applyProfile(input: z.infer<typeof ProfileInput>, base?: Partial<UserProfile>) {
  const diet = input.diet !== undefined ? normDiet(input.diet) : (base?.diet ?? "nonveg");
  if (!diet) throw new ToolError("INVALID_DIET", "diet must be one of: veg, eggetarian, jain, nonveg");
  return {
    name: input.name ?? base?.name ?? "",
    address: input.address ?? base?.address ?? "",
    city: input.city !== undefined ? canonCity(input.city) : (base?.city ?? "Bengaluru"),
    lat: input.lat !== undefined ? input.lat : (base?.lat ?? null),
    lng: input.lng !== undefined ? input.lng : (base?.lng ?? null),
    diet,
    allergens: input.allergens !== undefined ? normAllergens(input.allergens) : (base?.allergens ?? []),
    budget: input.budget ?? base?.budget ?? 1000,
  };
}

export async function signup(email: string, password: string, profile: unknown = {}) {
  const e = z.string().email().safeParse(email);
  if (!e.success) throw new ToolError("INVALID_EMAIL", "A valid email is required");
  if (typeof password !== "string" || password.length < 6) throw new ToolError("WEAK_PASSWORD", "Password must be at least 6 characters");
  const p = applyProfile(ProfileInput.parse(profile ?? {}));
  const db = await getDb();
  const [dup] = await db.query("SELECT 1 FROM users WHERE email=$1", [email.toLowerCase()]);
  if (dup) throw new ToolError("EMAIL_TAKEN", "An account with this email already exists");
  const salt = crypto.randomBytes(16);
  const hash = `${salt.toString("hex")}:${(await scrypt(password, salt, 32)).toString("hex")}`;
  const id = newId("u");
  await db.query(
    `INSERT INTO users (id,email,name,password_hash,address,city,lat,lng,diet,allergens,budget) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)`,
    [id, email.toLowerCase(), p.name, hash, p.address, p.city, p.lat, p.lng, p.diet, JSON.stringify(p.allergens), p.budget],
  );
  return { token: await issueToken(id), user: await getProfile(id) };
}

export async function login(email: string, password: string) {
  const db = await getDb();
  const [r] = await db.query("SELECT * FROM users WHERE email=$1", [String(email ?? "").toLowerCase()]);
  const bad = new ToolError("BAD_CREDENTIALS", "Invalid email or password");
  if (!r || !r.password_hash) throw bad;
  const [saltHex, hashHex] = String(r.password_hash).split(":");
  const got = await scrypt(String(password ?? ""), Buffer.from(saltHex, "hex"), 32);
  const want = Buffer.from(hashHex, "hex");
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) throw bad;
  return { token: await issueToken(r.id), user: rowToProfile(r) };
}

export async function updateProfile(userId: string, input: unknown) {
  const parsed = ProfileInput.parse(input ?? {});
  const cur = await getProfile(userId);
  const p = applyProfile(parsed, cur);
  const db = await getDb();
  await db.query(
    `UPDATE users SET name=$2,address=$3,city=$4,lat=$5,lng=$6,diet=$7,allergens=$8::jsonb,budget=$9 WHERE id=$1`,
    [userId, p.name, p.address, p.city, p.lat, p.lng, p.diet, JSON.stringify(p.allergens), p.budget],
  );
  return getProfile(userId);
}

/** POST /api/eval/token: the hidden test-suite creates a throwaway user with a given profile and gets a bearer token. */
export async function createEvalUser(input: unknown) {
  const parsed = ProfileInput.parse(input ?? {});
  const p = applyProfile(parsed);
  const db = await getDb();
  const id = newId("ev");
  await db.query(
    `INSERT INTO users (id,email,name,address,city,lat,lng,diet,allergens,budget,is_eval) VALUES ($1,NULL,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,TRUE)`,
    [id, p.name || "Eval User", p.address || `${p.city} (eval)`, p.city, p.lat, p.lng, p.diet, JSON.stringify(p.allergens), p.budget],
  );
  return { token: await issueToken(id), user: await getProfile(id) };
}
