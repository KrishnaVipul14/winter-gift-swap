import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Keepsakes, LockView } from './contracts';
import { expirySeconds, maxSelfieBytes, s3 } from './selfie';

export function keepsakeObject(lockId: string, actor: string) {
  const Bucket = process.env.SELFIE_BUCKET;
  if (!Bucket) throw new Error('Photo storage is unavailable.');
  return { Bucket, Key: `keepsakes/${encodeURIComponent(lockId)}/${encodeURIComponent(actor)}.jpg` };
}

export function keepsakeUpload(lockId: string, actor: string) {
  return createPresignedPost(s3, {
    ...keepsakeObject(lockId, actor), Expires: expirySeconds,
    Fields: { 'Content-Type': 'image/jpeg' },
    Conditions: [['eq', '$Content-Type', 'image/jpeg'], ['content-length-range', 1, maxSelfieBytes]],
  });
}

export async function keepsakePhotos(lock: Pick<LockView, 'lockId' | 'userA' | 'userB'>): Promise<Keepsakes> {
  const photos = await Promise.all([lock.userA, lock.userB].map(async uploaderId => {
    const input = keepsakeObject(lock.lockId, uploaderId);
    try { await s3.send(new HeadObjectCommand(input)); }
    catch (error) {
      if (error instanceof Error && (error.name === 'NotFound' || error.name === 'NoSuchKey')) return null;
      throw error;
    }
    return { uploaderId, url: await getSignedUrl(s3, new GetObjectCommand(input), { expiresIn: expirySeconds }) };
  }));
  return { photos: photos.filter(photo => photo !== null), expiresInSec: expirySeconds };
}

export async function removeKeepsake(lockId: string, actor: string) {
  await s3.send(new DeleteObjectCommand(keepsakeObject(lockId, actor)));
}
