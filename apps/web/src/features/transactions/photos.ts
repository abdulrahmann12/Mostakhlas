import { api } from '../../shared/api.ts';

/** Makes a phone photo small enough to send on a weak connection, still sharp enough to read. */
export async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file), scale = Math.min(1, 1800 / Math.max(image.width, image.height)), canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/jpeg', 0.8));
}
export const upload = (transactionId: number, photo: Blob) => api.post<{ id: number }>(`/transactions/${transactionId}/photos`, photo);
export const photoUrl = (transactionId: number, photoId: number) => `/api/transactions/${transactionId}/photos/${photoId}`;
