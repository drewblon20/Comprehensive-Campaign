import "server-only";
import type { Role } from "@prisma/client";
import { db } from "./db";
import { canEditCampaignData } from "./permissions";

export type FeedItem =
  | { type: "update"; id: string; at: Date; author: string; authorId: string | null; body: string }
  | { type: "post"; id: string; at: Date; author: string; kind: string; title: string; body: string }
  | { type: "episode"; id: string; at: Date; number: number; title: string; guest: string; audioUrl: string }
  | { type: "event"; id: string; at: Date; title: string; status: string; startsAt: Date; access: string }
  | { type: "gift"; id: string; at: Date; donor: string; amount: number; kind: string; priority: string; count: number }
  | { type: "member"; id: string; at: Date; name: string; role: Role };

/** The organization's activity, newest first. Gifts only appear for staff. */
export async function loadFeed(orgId: string, role: Role, limit = 60): Promise<FeedItem[]> {
  const staff = canEditCampaignData(role);
  const [posts, episodes, events, gifts, members] = await Promise.all([
    db.post.findMany({ where: { orgId, status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, take: limit, include: { author: { select: { name: true } } } }),
    db.episode.findMany({ where: { orgId, status: "PUBLISHED" }, orderBy: { releaseDate: "desc" }, take: limit }),
    db.liveEvent.findMany({ where: { orgId }, orderBy: { createdAt: "desc" }, take: limit }),
    staff
      ? db.gift.findMany({ where: { campaign: { orgId } }, orderBy: { createdAt: "desc" }, take: limit, include: { priority: { select: { name: true } } } })
      : Promise.resolve([]),
    db.membership.findMany({ where: { orgId }, orderBy: { createdAt: "desc" }, take: limit, include: { user: { select: { name: true } } } }),
  ]);

  const items: FeedItem[] = [
    ...posts.map((p): FeedItem =>
      p.kind === "UPDATE"
        ? { type: "update", id: p.id, at: p.publishedAt ?? p.createdAt, author: p.author?.name ?? "Former member", authorId: p.authorId, body: p.body }
        : { type: "post", id: p.id, at: p.publishedAt ?? p.createdAt, author: p.author?.name ?? "", kind: p.kind, title: p.title, body: p.body },
    ),
    ...episodes.map((e): FeedItem => ({ type: "episode", id: e.id, at: e.releaseDate ?? e.createdAt, number: e.number, title: e.title, guest: e.guest, audioUrl: e.audioUrl })),
    ...events.map((e): FeedItem => ({ type: "event", id: e.id, at: e.createdAt, title: e.title, status: e.status, startsAt: e.startsAt, access: e.access })),
    ...gifts.map((g): FeedItem => ({ type: "gift", id: g.id, at: g.createdAt, donor: g.donorName, amount: Number(g.amount), kind: g.kind, priority: g.priority?.name ?? "Unrestricted", count: g.giftCount })),
    ...members.map((m): FeedItem => ({ type: "member", id: m.id, at: m.createdAt, name: m.user.name, role: m.role })),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}
