/** Le serveur garde 1400 pixels au plus : envoyer davantage ne ferait qu'attendre, surtout en 3G. */
const LONGEST = 1600;

/**
 * Photo réduite avant l'envoi. Une image que le navigateur ne sait pas lire part telle quelle : le serveur
 * dira pourquoi il la refuse.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.88)
    );
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
