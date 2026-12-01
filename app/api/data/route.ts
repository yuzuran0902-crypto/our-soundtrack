import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { favorites, groups, memberships, users } from "../../../db/schema";
import { getChatGPTUser } from "../../chatgpt-auth";

export const dynamic = "force-dynamic";

const normalize = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("ja-JP").replace(/\s+/g, " ");
const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const musicEras = new Set(["1970s", "1980s", "1990s", "2000s", "2010s", "2020s"]);

async function currentUser() {
  const identity = await getChatGPTUser();
  if (!identity) return null;
  const db = getDb();
  await db.insert(users).values({
    id: identity.userId,
    email: identity.email,
    displayName: identity.fullName || identity.email.split("@")[0],
    createdAt: new Date(),
  }).onConflictDoUpdate({ target: users.id, set: { email: identity.email, displayName: identity.fullName || identity.email.split("@")[0] } });
  return identity;
}

async function isMember(userId: string, groupId: string) {
  const row = await getDb().select().from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.groupId, groupId))).get();
  return !!row;
}

export async function GET(request: NextRequest) {
  const identity = await currentUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const db = getDb();
  const groupId = request.nextUrl.searchParams.get("groupId");
  const profile = await db.select().from(users).where(eq(users.id, identity.userId)).get();
  const myGroups = await db.select({ group: groups, membership: memberships }).from(memberships).innerJoin(groups, eq(memberships.groupId, groups.id)).where(eq(memberships.userId, identity.userId)).all();
  if (!groupId) return NextResponse.json({ profile, groups: myGroups.map((row) => ({ ...row.group, role: row.membership.role })) });
  if (!(await isMember(identity.userId, groupId))) return NextResponse.json({ error: "このグループを閲覧できません" }, { status: 403 });
  const group = await db.select().from(groups).where(eq(groups.id, groupId)).get();
  const memberRows = await db.select({ user: users, membership: memberships }).from(memberships).innerJoin(users, eq(memberships.userId, users.id)).where(eq(memberships.groupId, groupId)).all();
  const favoriteRows = await db.select().from(favorites).where(eq(favorites.groupId, groupId)).all();
  return NextResponse.json({ profile, groups: myGroups.map((row) => ({ ...row.group, role: row.membership.role })), group, members: memberRows.map((row) => ({ ...row.user, role: row.membership.role })), favorites: favoriteRows });
}

export async function POST(request: NextRequest) {
  const identity = await currentUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const db = getDb();
  const body = await request.json() as Record<string, string>;
  try {
    if (body.action === "createGroup") {
      const id = crypto.randomUUID();
      const inviteCode = code();
      await db.batch([
        db.insert(groups).values({ id, name: body.name.trim(), purpose: body.purpose, theme: body.theme, mainColor: body.mainColor || null, accentColor: body.accentColor || null, inviteCode, ownerId: identity.userId, createdAt: new Date() }),
        db.insert(memberships).values({ id: crypto.randomUUID(), groupId: id, userId: identity.userId, role: "owner", joinedAt: new Date() }),
      ]);
      return NextResponse.json({ ok: true, groupId: id });
    }
    if (body.action === "joinGroup") {
      const group = await db.select().from(groups).where(eq(groups.inviteCode, body.inviteCode.trim().toUpperCase())).get();
      if (!group) return NextResponse.json({ error: "招待コードが見つかりません" }, { status: 404 });
      await db.insert(memberships).values({ id: crypto.randomUUID(), groupId: group.id, userId: identity.userId, role: "member", joinedAt: new Date() }).onConflictDoNothing();
      return NextResponse.json({ ok: true, groupId: group.id });
    }
    if (body.action === "saveFavorite") {
      if (!(await isMember(identity.userId, body.groupId))) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
      const values = { groupId: body.groupId, userId: identity.userId, artistName: body.artistName.trim(), artistKey: normalize(body.artistName), trackName: body.trackName.trim(), trackKey: `${normalize(body.artistName)}::${normalize(body.trackName)}`, albumName: body.albumName?.trim() || "", artworkUrl: body.artworkUrl?.trim() || "", youtubeUrl: body.youtubeUrl?.trim() || "", playbackUrl: body.playbackUrl?.trim() || "", comment: body.comment?.trim() || "", updatedAt: new Date() };
      const existing = body.id
        ? await db.select().from(favorites).where(and(eq(favorites.id, body.id), eq(favorites.groupId, body.groupId), eq(favorites.userId, identity.userId))).get()
        : await db.select().from(favorites).where(and(eq(favorites.groupId, body.groupId), eq(favorites.userId, identity.userId), eq(favorites.artistKey, values.artistKey))).get();
      if (body.id && !existing) return NextResponse.json({ error: "この曲は編集できません" }, { status: 403 });
      if (existing) await db.update(favorites).set(values).where(eq(favorites.id, existing.id));
      else await db.insert(favorites).values({ id: crypto.randomUUID(), ...values, provider: "manual", createdAt: new Date() });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "deleteFavorite") {
      await db.delete(favorites).where(and(eq(favorites.id, body.id), eq(favorites.userId, identity.userId)));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "updateProfile") {
      const musicEra = musicEras.has(body.musicEra) ? body.musicEra : "2010s";
      await db.update(users).set({ displayName: body.displayName.trim(), bio: body.bio?.trim() || "", musicEra }).where(eq(users.id, identity.userId));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "updateGroup") {
      const group = await db.select().from(groups).where(eq(groups.id, body.groupId)).get();
      if (!group || group.ownerId !== identity.userId) return NextResponse.json({ error: "管理者のみ変更できます" }, { status: 403 });
      await db.update(groups).set({ name: body.name.trim(), theme: body.theme, mainColor: body.mainColor || null, accentColor: body.accentColor || null }).where(eq(groups.id, body.groupId));
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "不明な操作です" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("UNIQUE") ? "同じ曲がすでに登録されています" : "保存できませんでした";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
