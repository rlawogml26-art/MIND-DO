import { z } from "zod";
import {
  photoUploadFieldsSchema,
  photoUploadFileSchema,
} from "./photo-upload.js";

export const PROFILE_NICKNAME_MAX = 15;
export const PROFILE_BIO_MAX = 15;

export const updateProfileRequestSchema = z
  .object({
    nickname: z.string().trim().min(1).max(PROFILE_NICKNAME_MAX).optional(),
    bio: z.string().max(PROFILE_BIO_MAX).nullable().optional(),
    profileImageKey: z.string().min(1).max(255).nullable().optional(),
  })
  .strict();

export const profileDetailsSchema = z.object({
  bio: z.string().max(PROFILE_BIO_MAX).nullable(),
  profileImageUrl: z.url().nullable(),
});

export const updateProfileResponseSchema = profileDetailsSchema.extend({
  id: z.number().int().positive(),
  email: z.email(),
  nickname: z.string().min(1).max(PROFILE_NICKNAME_MAX),
});

export const profilePhotoUploadRequestSchema = photoUploadFileSchema;
export const profilePhotoUploadResponseSchema = z.object({
  profileImageKey: z.string(),
  url: z.url(),
  fields: photoUploadFieldsSchema,
  expiresInSeconds: z.number().int().positive(),
});

export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;
export type ProfilePhotoUploadRequest = z.infer<
  typeof profilePhotoUploadRequestSchema
>;
