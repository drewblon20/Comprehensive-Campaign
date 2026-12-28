"use server";

import { revalidatePath } from "next/cache";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { removeDoc } from "@/lib/strategist-docs";

async function who() {
  const s = await requireFeature("SIMULATOR");
  if (!s.org.features.includes("SIMULATOR_VIDEO")) throw new Error("not allowed");
  return s;
}

export async function deleteStrategistDoc(fd: FormData): Promise<void> {
  const s = await who();
  const d = await db.strategistDoc.findFirst({ where: { id: String(fd.get("id") ?? ""), userId: s.user.id, orgId: s.org.id } });
  if (d) await removeDoc(d);
  revalidatePath("/strategist");
}
