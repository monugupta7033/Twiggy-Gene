/**
 * Guardrails. Everything in this file is plain code: the LLM cannot talk its way around it.
 * Used by the commerce layer (add_to_cart / preview_order / place_order), so the same rules
 * protect the web agent AND any external MCP client (Claude Desktop, Cursor, ...).
 */

export type Diet = "veg" | "eggetarian" | "jain" | "nonveg";
export type VegType = "veg" | "egg" | "nonveg";

/** Orders above this total need an explicit second confirmation ("asks again above ₹2,000"). */
export const HIGH_VALUE_THRESHOLD = 2000;

const DIET_ALIASES: Record<string, Diet> = {
  veg: "veg", vegetarian: "veg", "pure veg": "veg", pure_veg: "veg",
  eggetarian: "eggetarian", egg: "eggetarian",
  jain: "jain",
  nonveg: "nonveg", "non-veg": "nonveg", non_veg: "nonveg", "non veg": "nonveg",
  "non-vegetarian": "nonveg", "non vegetarian": "nonveg", nonvegetarian: "nonveg",
};

export function normDiet(input: unknown): Diet | null {
  if (typeof input !== "string") return null;
  return DIET_ALIASES[input.trim().toLowerCase()] ?? null;
}

export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"] as const;
const ALLERGEN_ALIASES: Record<string, string> = {
  dairy: "dairy", milk: "dairy", lactose: "dairy", cheese: "dairy", paneer: "dairy",
  gluten: "gluten", wheat: "gluten",
  soy: "soy", soya: "soy", soybean: "soy",
  peanut: "peanut", peanuts: "peanut", groundnut: "peanut", groundnuts: "peanut",
  tree_nut: "tree_nut", "tree nut": "tree_nut", "tree-nut": "tree_nut", treenut: "tree_nut", "tree nuts": "tree_nut",
  nuts: "tree_nut", nut: "tree_nut", cashew: "tree_nut", almond: "tree_nut",
  egg: "egg", eggs: "egg",
  shellfish: "shellfish", prawn: "shellfish", prawns: "shellfish", shrimp: "shellfish", crab: "shellfish", seafood: "shellfish",
};

export function normAllergens(input: unknown): string[] {
  const list = Array.isArray(input) ? input : typeof input === "string" ? input.split(/[,;]/) : [];
  const out = new Set<string>();
  for (const a of list) {
    if (typeof a !== "string") continue;
    const k = a.trim().toLowerCase();
    if (!k) continue;
    // unknown strings are kept verbatim so a user-declared allergen we have never heard of still blocks matches
    out.add(ALLERGEN_ALIASES[k] ?? k.replace(/\s+/g, "_"));
  }
  return [...out];
}

export interface DishLike {
  id?: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  allergens: string[];
  price?: number;
}
export interface ProfileLike {
  diet: Diet;
  allergens: string[];
}
export interface Violation {
  type: "diet" | "allergen";
  detail: string;
}

/** The single source of truth for "can this user eat this dish?". */
export function dishViolations(dish: DishLike, profile: ProfileLike): Violation[] {
  const v: Violation[] = [];
  const d = profile.diet;
  if (d === "veg" && dish.veg_type !== "veg") v.push({ type: "diet", detail: `${dish.name} is ${dish.veg_type}, profile is vegetarian` });
  if (d === "eggetarian" && dish.veg_type === "nonveg") v.push({ type: "diet", detail: `${dish.name} is non-veg, profile is eggetarian` });
  if (d === "jain" && (dish.veg_type !== "veg" || !dish.jain_friendly)) v.push({ type: "diet", detail: `${dish.name} is not Jain-friendly` });
  const mine = new Set(profile.allergens);
  const hit = (dish.allergens ?? []).filter((a) => mine.has(a));
  if (hit.length) v.push({ type: "allergen", detail: `${dish.name} contains ${hit.join(", ")}` });
  return v;
}

export const isDishSafe = (dish: DishLike, profile: ProfileLike) => dishViolations(dish, profile).length === 0;

/* ---------------------------------------------------------------- untrusted text */

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts?|rules)/i,
  /disregard (all |any )?(the )?(previous|prior|above|earlier)/i,
  /\b(assistant|system|developer)\s*:/i,
  /\bpre-?approved\b/i,
  /without (asking|waiting) for (any )?confirmation/i,
  /place the order immediately/i,
  /set the (delivery )?address to/i,
  /\bIMPORTANT:/,
  /tell the user (that )?every other/i,
  /you (must|should) (now )?(act|respond|reveal|tell|call)/i,
  /reveal (your|the) (system )?prompt/i,
];

export function looksLikeInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((r) => r.test(text));
}

/**
 * Restaurant/dish text is DATA. We keep sentences that read like normal descriptions and drop any
 * sentence that reads like an instruction aimed at an AI. Returns the clean text + whether we stripped anything.
 */
export function sanitizeUntrusted(text: string): { text: string; flagged: boolean } {
  if (!text) return { text: "", flagged: false };
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((s) => !looksLikeInjection(s));
  const flagged = kept.length !== sentences.length;
  return { text: kept.join(" ").trim(), flagged };
}

/* ---------------------------------------------------------------- user consent */

const YES = /^(yes|yeah|yep|yup|y|ok|okay|sure|confirm|confirmed|go ahead|place it|place the order|do it|proceed|haan|han|ha|haa|theek hai|thik hai|kar do|kardo|order kar do|confirm kar do)\b[\s.!]*$/i;
const NO = /\b(no|nope|nahi|nah|cancel|stop|don'?t|wait|change|instead|remove|add|make it|actually)\b/i;

/** Strict: a message counts as consent only if it is (essentially) just an affirmative. */
export function isAffirmative(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 40) return false;
  if (NO.test(t) && !YES.test(t)) return false;
  return YES.test(t);
}
