import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getSignedUrl as getCloudFrontSignedUrl } from "@aws-sdk/cloudfront-signer";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { randomUUID } from "node:crypto";
import {
  PHOTO_UPLOAD_MAX_SIZE_BYTES,
  PHOTO_UPLOAD_MIN_SIZE_BYTES,
  photoUploadFileSchema,
  type PhotoContentType,
} from "@mind-do/shared";

// 사진 보기 링크는 이 파일의 createPhotoViewUrl로만 만든다 (AGENTS.md: 사진 링크 함수는 서버에 하나).
// CLOUDFRONT_DOMAIN이 있으면 CloudFront 서명 링크, 없으면 S3 서명 링크(로컬 개발용)를 만든다.
// 올리기(Presigned POST)는 어느 쪽이든 S3에 직접 올린다.

let s3Client: S3Client | undefined;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`환경변수 ${name}이(가) 필요합니다.`);
  return value;
}

function getBucket(): string {
  return requireEnv("S3_BUCKET_NAME");
}

function getClient(): S3Client {
  if (!s3Client) s3Client = new S3Client({ region: requireEnv("AWS_REGION") });
  return s3Client;
}

function getViewUrlExpiresInSeconds(): number {
  const raw = requireEnv("S3_VIEW_URL_EXPIRES_IN_SECONDS");
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(
      "환경변수 S3_VIEW_URL_EXPIRES_IN_SECONDS은(는) 양의 정수여야 합니다.",
    );
  }
  return value;
}

// S3 서명 링크가 허용하는 최대 유효 시간(7일). AWS 제한값이라 설정값이 아니다.
const S3_PRESIGN_MAX_SECONDS = 7 * 24 * 60 * 60;

// 같은 사진이 요청마다 다른 링크로 나가면 앱 캐시와 CloudFront 캐시가 매번 빗나간다.
// 그래서 서명 시각을 만료 시간 단위 구간의 시작으로 고정해, 한 구간 안에서는 같은 링크를 준다.
// 구간 끝 무렵에 받은 링크도 최소 만료 시간만큼은 쓸 수 있게 유효 시간은 구간 2개로 둔다.
function getViewUrlWindow(now: Date) {
  const expiresInSeconds = getViewUrlExpiresInSeconds();
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const windowStart =
    Math.floor(nowSeconds / expiresInSeconds) * expiresInSeconds;
  return {
    signedAt: new Date(windowStart * 1000),
    validForSeconds: expiresInSeconds * 2,
  };
}

function getCloudFrontConfig() {
  const domain = process.env.CLOUDFRONT_DOMAIN?.trim();
  if (!domain) return null;
  return {
    domain,
    keyPairId: requireEnv("CLOUDFRONT_KEY_PAIR_ID"),
    // .env 한 줄에 넣을 때는 줄바꿈을 \n으로 적으므로 실제 줄바꿈으로 되돌린다
    privateKey: requireEnv("CLOUDFRONT_PRIVATE_KEY").replace(/\\n/g, "\n"),
  };
}

export async function createPhotoViewUrl(
  photoKey: string,
  now = new Date(),
): Promise<string> {
  const { signedAt, validForSeconds } = getViewUrlWindow(now);
  const cloudFront = getCloudFrontConfig();
  if (cloudFront) {
    const path = photoKey.split("/").map(encodeURIComponent).join("/");
    return getCloudFrontSignedUrl({
      url: `https://${cloudFront.domain}/${path}`,
      keyPairId: cloudFront.keyPairId,
      privateKey: cloudFront.privateKey,
      dateLessThan: new Date(signedAt.getTime() + validForSeconds * 1000),
    });
  }
  if (validForSeconds > S3_PRESIGN_MAX_SECONDS) {
    throw new Error(
      "S3_VIEW_URL_EXPIRES_IN_SECONDS는 S3 서명 링크 제한(7일)의 절반 이하여야 합니다.",
    );
  }
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({ Bucket: getBucket(), Key: photoKey }),
    { expiresIn: validForSeconds, signingDate: signedAt },
  );
}

async function headPhoto(photoKey: string) {
  try {
    return await getClient().send(
      new HeadObjectCommand({ Bucket: getBucket(), Key: photoKey }),
    );
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.name === "NotFound" || error.name === "NoSuchKey")
    ) {
      return null;
    }
    throw error;
  }
}

export async function photoObjectExists(photoKey: string): Promise<boolean> {
  return (await headPhoto(photoKey)) !== null;
}

export async function isValidUploadedPhoto(
  photoKey: string,
  contentType: PhotoContentType,
) {
  const photo = await headPhoto(photoKey);
  return (
    photo?.ContentType === contentType &&
    photoUploadFileSchema.safeParse({ contentType, size: photo.ContentLength })
      .success
  );
}

export function getPhotoUploadExpiresInSeconds() {
  const expiresInSeconds = Number(
    requireEnv("S3_UPLOAD_URL_EXPIRES_IN_SECONDS"),
  );
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new Error("S3_UPLOAD_URL_EXPIRES_IN_SECONDS는 양의 정수여야 합니다.");
  }
  return expiresInSeconds;
}

export async function createPhotoUpload(
  prefix: string,
  contentType: PhotoContentType,
  expiresInSeconds: number,
) {
  const photoKey = `${prefix}/${randomUUID()}.${contentType === "image/jpeg" ? "jpg" : "png"}`;
  const { url, fields } = await createPresignedPost(getClient(), {
    Bucket: getBucket(),
    Key: photoKey,
    Expires: expiresInSeconds,
    Fields: { key: photoKey, "Content-Type": contentType },
    Conditions: [
      [
        "content-length-range",
        PHOTO_UPLOAD_MIN_SIZE_BYTES,
        PHOTO_UPLOAD_MAX_SIZE_BYTES,
      ],
      { key: photoKey },
      { "Content-Type": contentType },
    ],
  });
  return { photoKey, url, fields };
}
