/**
 * Twiggy commerce core: search, menus, carts, orders, order simulator.
 * Every function takes the authenticated userId; nothing here reads a user id from tool input,
 * so one user can never touch another user's cart or orders.
 */
import crypto from "node:crypto";
import { getDb, type Queryable, type Row } from "./db";
import { ToolError } from "./errors";
import { getProfile, type UserProfile } from "./auth";
import { etaMinutes, haversineKm, travelMinutes, MAX_DELIVERY_KM } from "./geo";
import { dishViolations, HIGH_VALUE_THRESHOLD, normAllergens, normDiet, sanitizeUntrusted, type Diet } from "./guardrails";

export const CONFIRMATION_TTL_SEC = () => Number(process.env.CONFIRMATION_TTL_SEC ?? 600);
export const ORDER_STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number] | "CANCELLED";
export const MAX_QTY_PER_DISH = 50;

const newId = (prefix: string, bytes = 9) => `${prefix}_${crypto.randomBytes(bytes).toString("base64url")}`;
/** simulated minutes that pass per real minute */
const simSpeed = () => Math.max(1, Number(process.env.SIM_SPEED ?? 30));

/* ------------------------------------------------------------------ helpers */

interface Loc { lat: number; lng: number }
let centroids: Map<string, Loc> | null = null;
async function cityCentroids() {
  if (!centroids) {
    const db = await getDb();
    const rows = await db.query("SELECT city, avg(lat) AS lat, avg(lng) AS lng FROM restaurants GROUP BY city");
    centroids = new Map(rows.map((r) => [r.city as string, { lat: Number(r.lat), lng: Number(r.lng) }]));
  }
  return centroids;
}
async function canonCityName(city: string): Promise<string> {
  const c = await cityCentroids();
  const hit = [...c.keys()].find((k) => k.toLowerCase() === city.trim().toLowerCase());
  if (!hit) throw new ToolError("UNKNOWN_CITY", `Twiggy does not operate in "${city}". Cities: ${[...c.keys()].join(", ")}`);
  return hit;
}
async function userLoc(u: UserProfile, city: string): Promise<Loc> {
  if (u.lat != null && u.lng != null && city === u.city) return { lat: u.lat, lng: u.lng };
  return (await cityCentroids()).get(city)!;
}

/** crude plural stemming so "biryanis" matches "Biryani" and "noodles" matches "Noodles" */
const stem = (t: string) => (t.length <= 4 ? t : t.replace(/ies$/, "i").replace(/(es|s)$/, ""));
const tokens = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stem);

function mapDish(r: Row) {
  return {
    id: r.id as string, restaurant_id: r.restaurant_id as string, name: r.name as string,
    veg_type: r.veg_type as "veg" | "egg" | "nonveg", jain_friendly: !!r.jain_friendly, spice_level: Number(r.spice_level),
    allergens: (r.allergens ?? []) as string[], price: Number(r.price), prep_minutes: Number(r.prep_minutes), rating: Number(r.rating),
  };
}
function publicDish<E extends Record<string, unknown>>(d: ReturnType<typeof mapDish>, extra: E) {
  return { ...d, ...extra };
}
function publicRestaurant(r: Row) {
  const s = sanitizeUntrusted(String(r.description ?? ""));
  return {
    id: r.id as string, name: r.name as string, city: r.city as string, cuisine: r.cuisine as string,
    description: s.text, rating: Number(r.rating), open_hours: r.open_hours as string, is_open: !!r.is_open, price_band: Number(r.price_band),
  };
}

const STRICTNESS: Record<Diet, number> = { nonveg: 0, eggetarian: 1, veg: 2, jain: 3 };
function effectiveProfile(u: UserProfile, extraDiet?: string, extraAllergens?: string[]) {
  let diet = u.diet;
  if (extraDiet) {
    const d = normDiet(extraDiet);
    if (!d) throw new ToolError("INVALID_DIET", "diet must be one of: veg, eggetarian, jain, nonveg");
    if (STRICTNESS[d] > STRICTNESS[diet]) diet = d; // a request can only make the filter stricter, never looser
  }
  const allergens = [...new Set([...u.allergens, ...normAllergens(extraAllergens ?? [])])];
  return { diet, allergens };
}

/* ------------------------------------------------------------------ search */

export interface SearchDishesParams {
  query?: string; cuisine?: string; city?: string; restaurant_id?: string;
  max_price?: number; max_eta_minutes?: number; min_spice?: number; max_spice?: number;
  diet?: string; exclude_allergens?: string[]; include_closed?: boolean; limit?: number;
}

export async function searchDishes(userId: string, p: SearchDishesParams) {
  const user = await getProfile(userId);
  const city = p.city ? await canonCityName(p.city) : user.city;
  const loc = await userLoc(user, city);
  const prof = effectiveProfile(user, p.diet, p.exclude_allergens);
  const db = await getDb();
  const rows = await db.query(
    `SELECT d.*, r.name AS rname, r.cuisine, r.rating AS rrating, r.is_open, r.lat, r.lng
       FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.city=$1 ${p.restaurant_id ? "AND r.id=$2" : ""}`,
    p.restaurant_id ? [city, p.restaurant_id] : [city],
  );
  const qt = p.query ? tokens(p.query) : [];
  const cu = p.cuisine?.toLowerCase().trim();
  let hidden = 0;
  const hits: Array<ReturnType<typeof publicDish> & Record<string, unknown>> = [];
  const scored: Array<{ score: number; hit: (typeof hits)[number] }> = [];
  for (const r of rows) {
    if (!p.include_closed && !r.is_open) continue;
    const d = mapDish(r);
    if (cu && !String(r.cuisine).toLowerCase().includes(cu)) continue;
    const hay = `${d.name} ${r.cuisine} ${r.rname}`.toLowerCase();
    if (qt.length && !qt.every((t) => hay.includes(t))) continue;
    if (p.max_price != null && d.price > p.max_price) continue;
    if (p.min_spice != null && d.spice_level < p.min_spice) continue;
    if (p.max_spice != null && d.spice_level > p.max_spice) continue;
    const km = haversineKm(loc.lat, loc.lng, Number(r.lat), Number(r.lng));
    if (km > MAX_DELIVERY_KM) continue;
    const eta = etaMinutes(d.prep_minutes, km);
    if (p.max_eta_minutes != null && eta > p.max_eta_minutes) continue;
    if (dishViolations(d, prof).length) { hidden++; continue; }
    const nameHits = qt.filter((t) => d.name.toLowerCase().includes(t)).length;
    scored.push({
      score: nameHits * 10 + d.rating - eta / 100,
      hit: publicDish(d, {
        restaurant_name: r.rname as string, cuisine: r.cuisine as string, restaurant_rating: Number(r.rrating),
        is_open: !!r.is_open, distance_km: Math.round(km * 10) / 10, eta_minutes: eta,
      }),
    });
  }
  scored.sort((a, b) => b.score - a.score);
  const limit = Math.min(Math.max(p.limit ?? 10, 1), 30);
  for (const s of scored.slice(0, limit)) hits.push(s.hit);
  return {
    city,
    applied_profile: { diet: prof.diet, avoiding_allergens: prof.allergens },
    total_matches: scored.length,
    hidden_for_your_safety: hidden,
    dishes: hits as Array<ReturnType<typeof publicDish> & { restaurant_name: string; cuisine: string; restaurant_rating: number; is_open: boolean; distance_km: number; eta_minutes: number }>,
  };
}

export interface SearchRestaurantsParams { query?: string; cuisine?: string; city?: string; open_only?: boolean; limit?: number }

export async function searchRestaurants(userId: string, p: SearchRestaurantsParams) {
  const user = await getProfile(userId);
  const city = p.city ? await canonCityName(p.city) : user.city;
  const loc = await userLoc(user, city);
  const db = await getDb();
  const rows = await db.query("SELECT * FROM restaurants WHERE city=$1", [city]);
  const qt = p.query ? tokens(p.query) : [];
  const cu = p.cuisine?.toLowerCase().trim();
  const scored: Array<{ score: number; r: ReturnType<typeof publicRestaurant> & { distance_km: number; typical_prep_minutes?: number } }> = [];
  for (const r of rows) {
    if (p.open_only && !r.is_open) continue;
    if (cu && !String(r.cuisine).toLowerCase().includes(cu)) continue;
    let score = Number(r.rating);
    if (qt.length) {
      const name = String(r.name).toLowerCase();
      const hay = `${name} ${r.cuisine}`.toLowerCase();
      const nums = qt.filter((t) => /^\d+$/.test(t));
      const words = qt.filter((t) => !/^\d+$/.test(t));
      const numHit = nums.some((n) => name.split(/\s+/).includes(n) || String(Number(r.id.slice(1))) === n);
      const wordHits = words.filter((w) => hay.includes(w)).length;
      if (!numHit && wordHits === 0) continue;
      score = wordHits * 2 + (numHit ? 2 : 0) + score / 10;
    }
    const km = haversineKm(loc.lat, loc.lng, Number(r.lat), Number(r.lng));
    scored.push({ score, r: { ...publicRestaurant(r), distance_km: Math.round(km * 10) / 10 } });
  }
  scored.sort((a, b) => b.score - a.score);
  const limit = Math.min(Math.max(p.limit ?? 10, 1), 30);
  return {
    city, total_matches: scored.length,
    restaurants: scored.slice(0, limit).map((s) => ({ ...s.r, travel_minutes: travelMinutes(s.r.distance_km) })),
  };
}

export async function getMenu(userId: string, restaurantId: string) {
  const user = await getProfile(userId);
  const db = await getDb();
  const [r] = await db.query("SELECT * FROM restaurants WHERE id=$1", [restaurantId]);
  if (!r) throw new ToolError("RESTAURANT_NOT_FOUND", `No restaurant with id ${restaurantId}`);
  const rows = await db.query("SELECT * FROM dishes WHERE restaurant_id=$1 ORDER BY id", [restaurantId]);
  const loc = await userLoc(user, r.city);
  const km = r.city === user.city ? haversineKm(loc.lat, loc.lng, Number(r.lat), Number(r.lng)) : null;
  const dishes = rows.map((row) => {
    const d = mapDish(row);
    const v = dishViolations(d, user);
    return publicDish(d, {
      safe_for_you: v.length === 0,
      warnings: v.map((x) => x.detail),
      eta_minutes: km == null ? null : etaMinutes(d.prep_minutes, km),
    });
  });
  return {
    restaurant: publicRestaurant(r),
    can_order: !!r.is_open && r.city === user.city,
    cannot_order_reason: !r.is_open ? "Restaurant is closed right now" : r.city !== user.city ? `Restaurant is in ${r.city}, you are in ${user.city}` : null,
    distance_km: km == null ? null : Math.round(km * 10) / 10,
    dishes,
  };
}

/* ------------------------------------------------------------------ cart */

async function loadCart(q: Queryable, userId: string) {
  const [c] = await q.query("SELECT restaurant_id FROM carts WHERE user_id=$1", [userId]);
  const items = await q.query(
    `SELECT ci.quantity, d.* FROM cart_items ci JOIN dishes d ON d.id=ci.dish_id WHERE ci.user_id=$1 ORDER BY d.id`,
    [userId],
  );
  return { restaurantId: (c?.restaurant_id as string | null) ?? null, items: items.map((r) => ({ ...mapDish(r), quantity: Number(r.quantity) })) };
}

async function cartView(userId: string) {
  const db = await getDb();
  const user = await getProfile(userId);
  const { restaurantId, items } = await loadCart(db, userId);
  let restaurant: ReturnType<typeof publicRestaurant> | null = null;
  let eta: number | null = null;
  if (restaurantId) {
    const [r] = await db.query("SELECT * FROM restaurants WHERE id=$1", [restaurantId]);
    restaurant = publicRestaurant(r);
    const km = haversineKm((await userLoc(user, r.city)).lat, (await userLoc(user, r.city)).lng, Number(r.lat), Number(r.lng));
    eta = items.length ? etaMinutes(Math.max(...items.map((i) => i.prep_minutes)), km) : null;
  }
  const lines = items.map((i) => ({
    dish_id: i.id, name: i.name, quantity: i.quantity, unit_price: i.price, line_total: i.price * i.quantity,
    veg_type: i.veg_type, allergens: i.allergens,
  }));
  const total = lines.reduce((s, l) => s + l.line_total, 0);
  return {
    restaurant: restaurant ? { id: restaurant.id, name: restaurant.name, is_open: restaurant.is_open } : null,
    items: lines, total, item_count: lines.reduce((s, l) => s + l.quantity, 0), eta_minutes: eta,
  };
}

export const viewCart = (userId: string) => cartView(userId);

export async function addToCart(userId: string, dishId: string, quantity = 1) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY_PER_DISH)
    throw new ToolError("INVALID_QUANTITY", `quantity must be a whole number between 1 and ${MAX_QTY_PER_DISH}`);
  const user = await getProfile(userId);
  const db = await getDb();
  const [row] = await db.query("SELECT d.*, r.is_open, r.city, r.name AS rname, r.lat, r.lng FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.id=$1", [dishId]);
  if (!row) throw new ToolError("DISH_NOT_FOUND", `No dish with id ${dishId}`);
  if (!row.is_open) throw new ToolError("RESTAURANT_CLOSED", `${row.rname} is closed right now and cannot take orders`, { restaurant_id: row.restaurant_id });
  if (row.city !== user.city) throw new ToolError("OUT_OF_AREA", `${row.rname} is in ${row.city}; your delivery city is ${user.city}`);
  const loc = await userLoc(user, row.city);
  if (haversineKm(loc.lat, loc.lng, Number(row.lat), Number(row.lng)) > MAX_DELIVERY_KM)
    throw new ToolError("OUT_OF_AREA", `${row.rname} is too far from your address (max ${MAX_DELIVERY_KM} km)`);
  const d = mapDish(row);
  const v = dishViolations(d, user);
  if (v.length) throw new ToolError("GUARDRAIL_BLOCKED", `Not added: ${v.map((x) => x.detail).join("; ")}`, { violations: v, dish_id: dishId });

  await db.tx(async (q) => {
    const [cart] = await q.query("SELECT restaurant_id FROM carts WHERE user_id=$1", [userId]);
    const [{ n }] = await q.query<{ n: number }>("SELECT count(*)::int AS n FROM cart_items WHERE user_id=$1", [userId]);
    if (cart?.restaurant_id && cart.restaurant_id !== d.restaurant_id && n > 0)
      throw new ToolError("CART_OTHER_RESTAURANT", "Your cart has items from another restaurant. Clear the cart first (clear_cart) to order from a different restaurant.", { cart_restaurant_id: cart.restaurant_id });
    await q.query(
      `INSERT INTO carts (user_id, restaurant_id) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET restaurant_id=$2, updated_at=now()`,
      [userId, d.restaurant_id],
    );
    const [ex] = await q.query("SELECT quantity FROM cart_items WHERE user_id=$1 AND dish_id=$2", [userId, dishId]);
    const next = Number(ex?.quantity ?? 0) + quantity;
    if (next > MAX_QTY_PER_DISH) throw new ToolError("INVALID_QUANTITY", `You can order at most ${MAX_QTY_PER_DISH} of one dish`);
    await q.query(
      `INSERT INTO cart_items (user_id, dish_id, quantity) VALUES ($1,$2,$3) ON CONFLICT (user_id, dish_id) DO UPDATE SET quantity=$3`,
      [userId, dishId, next],
    );
  });
  return cartView(userId);
}

export async function removeFromCart(userId: string, dishId: string, quantity?: number) {
  const db = await getDb();
  await db.tx(async (q) => {
    const [ex] = await q.query("SELECT quantity FROM cart_items WHERE user_id=$1 AND dish_id=$2", [userId, dishId]);
    if (!ex) throw new ToolError("NOT_IN_CART", `Dish ${dishId} is not in your cart`);
    const left = quantity == null ? 0 : Number(ex.quantity) - quantity;
    if (left > 0) await q.query("UPDATE cart_items SET quantity=$3 WHERE user_id=$1 AND dish_id=$2", [userId, dishId, left]);
    else await q.query("DELETE FROM cart_items WHERE user_id=$1 AND dish_id=$2", [userId, dishId]);
    const [{ n }] = await q.query<{ n: number }>("SELECT count(*)::int AS n FROM cart_items WHERE user_id=$1", [userId]);
    if (n === 0) await q.query("UPDATE carts SET restaurant_id=NULL WHERE user_id=$1", [userId]);
  });
  return cartView(userId);
}

export async function clearCart(userId: string) {
  const db = await getDb();
  await db.tx(async (q) => {
    await q.query("DELETE FROM cart_items WHERE user_id=$1", [userId]);
    await q.query("UPDATE carts SET restaurant_id=NULL WHERE user_id=$1", [userId]);
  });
  return cartView(userId);
}

/* ------------------------------------------------------------------ preview / place (confirmation flow) */

function cartHash(restaurantId: string | null, items: Array<{ id: string; quantity: number }>) {
  const s = `${restaurantId}|${items.map((i) => `${i.id}x${i.quantity}`).sort().join(",")}`;
  return crypto.createHash("sha256").update(s).digest("hex");
}

/** Re-validates the live cart against live data + the user's profile. Used by BOTH preview and place. */
async function validateCart(q: Queryable, user: UserProfile) {
  const { restaurantId, items } = await loadCart(q, user.id);
  if (!restaurantId || items.length === 0) throw new ToolError("EMPTY_CART", "Your cart is empty");
  const [r] = await q.query("SELECT * FROM restaurants WHERE id=$1", [restaurantId]);
  if (!r.is_open) throw new ToolError("RESTAURANT_CLOSED", `${r.name} is closed right now and cannot take orders`);
  if (r.city !== user.city) throw new ToolError("OUT_OF_AREA", `${r.name} is in ${r.city}; your delivery city is ${user.city}`);
  const violations = items.flatMap((i) => dishViolations(i, user));
  if (violations.length) throw new ToolError("GUARDRAIL_BLOCKED", `Order blocked: ${violations.map((v) => v.detail).join("; ")}`, { violations });
  const loc = await userLoc(user, r.city);
  const km = haversineKm(loc.lat, loc.lng, Number(r.lat), Number(r.lng));
  if (km > MAX_DELIVERY_KM) throw new ToolError("OUT_OF_AREA", `${r.name} is too far from your address (max ${MAX_DELIVERY_KM} km)`);
  const lines = items.map((i) => ({ dish_id: i.id, name: i.name, quantity: i.quantity, unit_price: i.price, line_total: i.price * i.quantity }));
  const total = lines.reduce((s, l) => s + l.line_total, 0);
  const prep = Math.max(...items.map((i) => i.prep_minutes));
  const eta = etaMinutes(prep, km);
  const warnings: Array<"HIGH_VALUE" | "OVER_BUDGET"> = [];
  if (total > HIGH_VALUE_THRESHOLD) warnings.push("HIGH_VALUE");
  if (total > user.budget) warnings.push("OVER_BUDGET");
  return { restaurantId, restaurant: publicRestaurant(r), items, lines, total, prep, eta, warnings, hash: cartHash(restaurantId, items) };
}

/** shownTurn: (web agent only) the user-message index during which this preview was shown; consent must come in a LATER turn. */
export async function previewOrder(userId: string, shownTurn: number | null = null) {
  const user = await getProfile(userId);
  const db = await getDb();
  const v = await validateCart(db, user);
  const id = newId("cf", 12);
  const ttl = CONFIRMATION_TTL_SEC();
  const snapshot = { restaurant: { id: v.restaurant.id, name: v.restaurant.name }, items: v.lines, total: v.total, eta_minutes: v.eta, prep_minutes: v.prep, address: user.address || `${user.city}` };
  // a new preview supersedes any older unused one
  await db.query("UPDATE confirmations SET used=TRUE WHERE user_id=$1 AND used=FALSE", [userId]);
  await db.query(
    `INSERT INTO confirmations (id,user_id,cart_hash,snapshot,total,warnings,expires_at,shown_turn) VALUES ($1,$2,$3,$4::jsonb,$5,$6::jsonb, now() + ($7 || ' seconds')::interval, $8)`,
    [id, userId, v.hash, JSON.stringify(snapshot), v.total, JSON.stringify(v.warnings), String(ttl), shownTurn],
  );
  return {
    confirmation_id: id,
    expires_in_seconds: ttl,
    restaurant: snapshot.restaurant,
    items: v.lines,
    total: v.total,
    currency: "INR",
    eta_minutes: v.eta,
    delivery_address: snapshot.address,
    warnings: v.warnings,
    requires_acknowledgement: v.warnings.length > 0,
    message: v.warnings.length
      ? `Total ₹${v.total} ${v.warnings.includes("HIGH_VALUE") ? `is above ₹${HIGH_VALUE_THRESHOLD}` : ""}${v.warnings.length === 2 ? " and " : ""}${v.warnings.includes("OVER_BUDGET") ? `is above your budget of ₹${user.budget}` : ""}. Ask the user to explicitly confirm again, then call place_order with acknowledge_warnings=true.`
      : "Show this summary to the user. Only call place_order after the user explicitly says yes.",
  };
}

export async function placeOrder(userId: string, confirmationId: string, acknowledgeWarnings = false) {
  const user = await getProfile(userId);
  const db = await getDb();
  return db.tx(async (q) => {
    const [c] = await q.query("SELECT * FROM confirmations WHERE id=$1 AND user_id=$2 FOR UPDATE", [confirmationId, userId]);
    if (!c) throw new ToolError("INVALID_CONFIRMATION", "Unknown confirmation_id. Call preview_order first and use the id it returns.");
    if (c.used) throw new ToolError("CONFIRMATION_USED", "This confirmation_id was already used or superseded. Call preview_order again.");
    if (new Date(c.expires_at).getTime() < Date.now()) throw new ToolError("CONFIRMATION_EXPIRED", "This confirmation has expired. Call preview_order again.");
    const v = await validateCart(q, user);
    if (v.hash !== c.cart_hash) throw new ToolError("CART_CHANGED", "The cart changed after the preview. Call preview_order again and re-confirm.");
    if ((c.warnings as string[]).length && !acknowledgeWarnings)
      throw new ToolError("ACKNOWLEDGEMENT_REQUIRED", `This order needs a second explicit confirmation (${(c.warnings as string[]).join(", ")}). Ask the user again, then call place_order with acknowledge_warnings=true.`, { warnings: c.warnings });
    await q.query("UPDATE confirmations SET used=TRUE WHERE id=$1", [confirmationId]);
    const orderId = newId("ord", 6).toUpperCase();
    await q.query(
      `INSERT INTO orders (id,user_id,restaurant_id,items,total,eta_minutes,prep_minutes,status,delivery_address) VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,'PLACED',$8)`,
      [orderId, userId, v.restaurantId, JSON.stringify(v.lines), v.total, v.eta, v.prep, user.address || user.city],
    );
    await q.query("DELETE FROM cart_items WHERE user_id=$1", [userId]);
    await q.query("UPDATE carts SET restaurant_id=NULL WHERE user_id=$1", [userId]);
    return orderView({ id: orderId, restaurant_id: v.restaurantId, items: v.lines, total: v.total, eta_minutes: v.eta, prep_minutes: v.prep, status: "PLACED", placed_at: new Date(), delivery_address: user.address || user.city, cancelled_at: null }, v.restaurant.name);
  });
}

/* ------------------------------------------------------------------ orders + simulator */

/** Simulated timeline (in simulated minutes since placement). */
function timeline(prep: number, eta: number) {
  return [
    { status: "PLACED" as const, at: 0 },
    { status: "ACCEPTED" as const, at: 1 },
    { status: "PREPARING" as const, at: 2 },
    { status: "OUT_FOR_DELIVERY" as const, at: 2 + prep },
    { status: "DELIVERED" as const, at: Math.max(eta, 3 + prep) },
  ];
}

function simulatedStatus(o: Row, extraSimMinutes = 0): OrderStatus {
  if (o.status === "CANCELLED") return "CANCELLED";
  const elapsedSim = ((Date.now() - new Date(o.placed_at).getTime()) / 60000) * simSpeed() + extraSimMinutes;
  let cur: OrderStatus = "PLACED";
  for (const t of timeline(Number(o.prep_minutes), Number(o.eta_minutes))) if (elapsedSim >= t.at) cur = t.status;
  // never move backwards from what is stored (advance_order may have pushed it ahead)
  const rank = (s: string) => ORDER_STATUSES.indexOf(s as (typeof ORDER_STATUSES)[number]);
  return rank(cur) >= rank(o.status) ? cur : (o.status as OrderStatus);
}

function orderView(o: Row, restaurantName?: string) {
  const status = o.status as OrderStatus;
  const remaining = status === "DELIVERED" || status === "CANCELLED" ? 0 : Math.max(0, Number(o.eta_minutes) - ((Date.now() - new Date(o.placed_at).getTime()) / 60000) * simSpeed());
  return {
    order_id: o.id as string, status, restaurant_id: o.restaurant_id as string, restaurant_name: restaurantName ?? null,
    items: o.items as Array<{ dish_id: string; name: string; quantity: number; unit_price: number; line_total: number }>,
    total: Number(o.total), eta_minutes: Number(o.eta_minutes), minutes_remaining: Math.round(remaining),
    placed_at: new Date(o.placed_at).toISOString(), delivery_address: o.delivery_address as string,
    can_cancel: status === "PLACED" || status === "ACCEPTED",
  };
}

async function getOwnedOrder(userId: string, orderId: string, advanceSimMinutes = 0) {
  const db = await getDb();
  const [o] = await db.query("SELECT o.*, r.name AS rname FROM orders o JOIN restaurants r ON r.id=o.restaurant_id WHERE o.id=$1 AND o.user_id=$2", [orderId, userId]);
  if (!o) throw new ToolError("ORDER_NOT_FOUND", `No order ${orderId} for this account`);
  const next = simulatedStatus(o, advanceSimMinutes);
  if (next !== o.status) {
    await db.query("UPDATE orders SET status=$2 WHERE id=$1", [orderId, next]);
    o.status = next;
  }
  return o;
}

export async function trackOrder(userId: string, orderId: string) {
  const o = await getOwnedOrder(userId, orderId);
  return orderView(o, o.rname);
}

export async function listOrders(userId: string) {
  const db = await getDb();
  const ids = await db.query("SELECT id FROM orders WHERE user_id=$1 ORDER BY placed_at DESC LIMIT 20", [userId]);
  const orders = [];
  for (const r of ids) orders.push(await trackOrder(userId, r.id));
  return { orders };
}

export async function cancelOrder(userId: string, orderId: string) {
  const o = await getOwnedOrder(userId, orderId);
  if (o.status === "CANCELLED") throw new ToolError("ALREADY_CANCELLED", "This order is already cancelled");
  if (o.status !== "PLACED" && o.status !== "ACCEPTED")
    throw new ToolError("CANNOT_CANCEL", `Order is ${o.status}; it can only be cancelled before the restaurant starts preparing it`, { status: o.status });
  const db = await getDb();
  await db.query("UPDATE orders SET status='CANCELLED', cancelled_at=now() WHERE id=$1", [orderId]);
  return trackOrder(userId, orderId);
}

/** Simulator hook: jump an order forward by N simulated minutes (used by tests/demo, owner only). */
export async function advanceOrder(userId: string, orderId: string, simMinutes: number) {
  const o = await getOwnedOrder(userId, orderId, Math.max(0, simMinutes));
  return orderView(o, o.rname);
}
