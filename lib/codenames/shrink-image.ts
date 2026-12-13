/**
 * Shrink a photo before uploading. Phone photos are often 3–10 MB, which is
 * slow on mobile data and over the 4.5 MB request limit on hosts like Vercel.
 * Resizes to at most `maxEdge` on the longest side as a JPEG (plenty for a
 * card on a TV). GIFs keep their animation, and anything the browser can't
 * decode (e.g. HEIC outside Safari) is returned as-is for the server to convert.
 */
export async function shrinkForUpload(file: File, maxEdge = 1600): Promise<File> {
  if (file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024 && file.type !== 'image/heic' && file.type !== 'image/heif') {
      bitmap.close();
      return file; // already small enough
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
}
