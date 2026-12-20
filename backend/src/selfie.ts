import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const maxSelfieBytes = 1024 * 1024;
export const expirySeconds = 120;
export const s3 = new S3Client({});

function object(actor: string) {
  const Bucket = process.env.SELFIE_BUCKET;
  if (!Bucket) throw new Error('Private selfie storage is unavailable.');
  return { Bucket, Key: `selfies/${actor}.jpg` };
}

export function selfieUpload(actor: string) {
  const { Bucket, Key } = object(actor);
  return createPresignedPost(s3, {
    Bucket, Key, Expires: expirySeconds,
    Fields: { 'Content-Type': 'image/jpeg' },
    Conditions: [['eq', '$Content-Type', 'image/jpeg'], ['content-length-range', 1, maxSelfieBytes]],
  });
}

export async function selfiePreview(actor: string) {
  const input = object(actor);
  try { await s3.send(new HeadObjectCommand(input)); }
  catch (error) {
    if (error instanceof Error && error.name === 'NotFound') return { url: null };
    throw error;
  }
  return { url: await getSignedUrl(s3, new GetObjectCommand(input), { expiresIn: expirySeconds }) };
}

export async function removeSelfie(actor: string) {
  await s3.send(new DeleteObjectCommand(object(actor)));
}
