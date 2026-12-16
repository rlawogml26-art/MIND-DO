import { uuid } from "expo-modules-core";
import { Directory, File, Paths } from "expo-file-system";
import { z } from "zod";
import {
  aiDraftsResponseSchema,
  ticketDesignSchema,
  ticketDateSchema,
  memoStyleSchema,
  PERSONAL_TICKET_MEMO_MAX,
  PHOTO_UPLOAD_MIN_COUNT,
  PHOTO_UPLOAD_MAX_COUNT,
  DESIGN_ORIENTATIONS,
  moodPromptSchema,
} from "@mind-do/shared";
import { loadStickerCatalog } from "./sticker-catalog";

const schema = z.object({
  groupId: z.number().int().positive(),
  sharedTicketId: z.number().int().positive(),
  date: ticketDateSchema,
  drafts: aiDraftsResponseSchema.shape.drafts,
  selectedNo: z.number().int(),
  pickedDesignId: ticketDesignSchema.shape.designId.nullish(),
  regenerationRemaining: aiDraftsResponseSchema.shape.regeneration
    .unwrap()
    .unwrap()
    .shape.remaining.nullish(),
  orientation: z.enum(DESIGN_ORIENTATIONS),
  mood: moodPromptSchema,
  memo: z.string().max(PERSONAL_TICKET_MEMO_MAX),
  memoAppearance: memoStyleSchema,
  stickers: ticketDesignSchema.shape.stickers.unwrap(),
  stage: z.enum(["decorate", "memo"]),
  revision: z.number().int().positive(),
  photoIds: z
    .array(z.uuid())
    .min(PHOTO_UPLOAD_MIN_COUNT)
    .max(PHOTO_UPLOAD_MAX_COUNT),
});
export type SavedDraft = z.infer<typeof schema>;
const folder = (user: number) =>
  new Directory(Paths.document, "ticket-drafts", String(user));
const assets = (user: number, d: SavedDraft) =>
  new Directory(folder(user), d.sharedTicketId + "-" + d.revision);
const record = (user: number, id: number) =>
  new File(folder(user), id + ".json");
const photo = (dir: Directory, id: string) => new File(dir, id + ".jpg");

export function readDrafts(user: number) {
  const dir = folder(user);
  if (!dir.exists) return [];
  const result: SavedDraft[] = [];
  for (const file of dir.list()) {
    if (!(file instanceof File) || !/^\d+\.json$/.test(file.name)) continue;
    try {
      const d = schema.parse(JSON.parse(file.textSync()));
      if (file.name === d.sharedTicketId + ".json") result.push(d);
    } catch {
      continue;
    }
  }
  return result.sort((a, b) => b.revision - a.revision);
}

export async function saveDraft(
  user: number,
  input: Omit<SavedDraft, "photoIds" | "revision">,
  photos: string[],
) {
  const d = schema.parse({
    ...input,
    photoIds: photos.map(() => uuid.v4()),
    revision: Date.now(),
  });
  const dir = assets(user, d);
  dir.create({ intermediates: true });
  try {
    for (const [i, uri] of photos.entries())
      await new File(uri).copy(photo(dir, d.photoIds[i]));
    // 모든 사진 복사가 성공한 뒤에만 이전 저장본을 교체한다.
    const temp = new File(dir, "pending.json");
    temp.write(JSON.stringify(d));
    await temp.move(record(user, d.sharedTicketId), { overwrite: true });
  } catch (error) {
    dir.delete();
    throw error;
  }
  try {
    removePhotos(user, d.sharedTicketId, dir.name);
  } catch {
    // 새 저장본은 이미 교체됐다. 이전 사진은 다음 저장 또는 발권 때 다시 정리한다.
  }
  return d;
}

export function clearDraft(user: number, id: number) {
  const file = record(user, id);
  if (file.exists) file.delete();
  removePhotos(user, id);
}
function removePhotos(user: number, id: number, keep?: string) {
  const dir = folder(user);
  if (dir.exists)
    for (const child of dir.list()) {
      if (
        child instanceof Directory &&
        child.name.startsWith(id + "-") &&
        child.name !== keep
      )
        child.delete();
    }
}

export async function restoreDraft(user: number, d: SavedDraft) {
  const dir = assets(user, d);
  const photos = d.photoIds.map((id) => {
    const file = photo(dir, id);
    if (!file.exists) throw new Error("Missing photo");
    return file.uri;
  });
  const highlighted = d.drafts.find((item) => item.draftNo === d.selectedNo);
  if (!highlighted) throw new Error("Missing design");
  const selected = d.pickedDesignId
    ? { design: { ...highlighted.design, designId: d.pickedDesignId } }
    : highlighted;
  const items = d.stickers.length ? (await loadStickerCatalog()).items : [];
  const stickers = d.stickers.map((s) => {
    const product = items.find((item) => item.id === s.stickerId);
    if (!product) throw new Error("Missing sticker");
    return { ...s, name: product.name, previewUrl: product.previewUrl };
  });
  return { ...d, photos, stickers, selected };
}
export type RestoredDraft = Awaited<ReturnType<typeof restoreDraft>>;
