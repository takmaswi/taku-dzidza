import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { tokenHash } from "../lib/tokens";

/**
 * Devices (DECISIONS.md, 28 November 2026). The browser keeps a random id
 * (src/device.ts) and sends it with the few calls that need it: buying,
 * studying a bought notebook, reviewing and starting a trial. Only its SHA 256
 * is stored. It feeds the marketplace fraud guards and one trial per device.
 * A determined person can clear it; it raises the cost of casual abuse.
 */

const MAX_DEVICE_ID = 100;
const MAX_DEVICES = 50;

/** The stored hash of a device id from the browser, or null when none was sent or it looks wrong. */
export async function deviceHashOf(deviceId: string | undefined): Promise<string | null> {
  if (deviceId === undefined) return null;
  const id = deviceId.trim();
  if (id.length < 16 || id.length > MAX_DEVICE_ID || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
  return await tokenHash(`device:${id}`);
}

/** Records that this account used this device. */
export async function noteDevice(ctx: MutationCtx, profileId: Id<"profiles">, deviceHash: string | null): Promise<void> {
  if (deviceHash === null) return;
  const now = Date.now();
  const row = await ctx.db.query("devices").withIndex("by_device", (q) => q.eq("deviceHash", deviceHash).eq("profileId", profileId)).first();
  if (row === null) await ctx.db.insert("devices", { profileId, deviceHash, firstAt: now, lastAt: now });
  else if (now - row.lastAt > 60 * 60 * 1000) await ctx.db.patch(row._id, { lastAt: now });
}

/** The device hashes an account has used. */
export async function devicesOf(ctx: QueryCtx, profileId: Id<"profiles">): Promise<Set<string>> {
  const rows = await ctx.db.query("devices").withIndex("by_profile", (q) => q.eq("profileId", profileId)).order("desc").take(MAX_DEVICES);
  return new Set(rows.map((r) => r.deviceHash));
}

/** True when the two accounts are the same, or have used the same device: a cluster whose sales, reads and reviews do not count for each other. */
export async function sameCluster(ctx: QueryCtx, a: Id<"profiles">, b: Id<"profiles"> | undefined, aDevices?: Set<string>): Promise<boolean> {
  if (b === undefined) return false;
  if (a === b) return true;
  const mine = aDevices ?? (await devicesOf(ctx, a));
  if (mine.size === 0) return false;
  for (const d of await devicesOf(ctx, b)) if (mine.has(d)) return true;
  return false;
}

/** Whether any account other than this one has used the device. */
export async function deviceUsedByOthers(ctx: QueryCtx, deviceHash: string, profile: Doc<"profiles">): Promise<boolean> {
  const rows = await ctx.db.query("devices").withIndex("by_device", (q) => q.eq("deviceHash", deviceHash)).take(20);
  return rows.some((r) => r.profileId !== profile._id);
}
