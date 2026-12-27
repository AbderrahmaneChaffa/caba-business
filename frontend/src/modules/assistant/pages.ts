/** Nombre de pages qu'une lecture accepte. */
export const MAX_PAGES = 3;
/** Assez pour lire une petite écriture, et dix fois moins lourd qu'une photo de téléphone. */
const MAX_SIDE = 2000;

export interface DocumentPages {
  pages: Blob[];
  /** Pages laissées de côté parce que le document est trop long. */
  skipped: number;
  /** Empreinte du fichier d'origine, pour reconnaître un document déjà joint à une fiche. */
  checksum: string | null;
}

/**
 * Prépare les fichiers choisis : des images réduites et réécrites, donc sans la position GPS que les
 * téléphones cachent dans leurs photos. Rejette un fichier illisible.
 */
export async function preparePages(files: File[]): Promise<DocumentPages> {
  const pages: Blob[] = [];
  let skipped = 0;
  for (const file of files) {
    if (file.type === 'application/pdf') {
      // La lecture des PDF pèse lourd : elle n'est téléchargée que si on s'en sert
      const { drawPdf } = await import('./pdf');
      const drawn = await drawPdf(file, MAX_PAGES - pages.length, MAX_SIDE);
      pages.push(...(await Promise.all(drawn.canvases.map(toJpeg))));
      skipped += drawn.skipped;
    } else if (pages.length < MAX_PAGES) {
      pages.push(await toJpeg(await drawPhoto(file)));
    } else {
      skipped += 1;
    }
  }
  const [only, ...others] = files;
  return { pages, skipped, checksum: only && others.length === 0 ? await checksumOf(only) : null };
}

async function drawPhoto(file: File) {
  const photo = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas');
  // Le JPEG n'a pas de transparence : une image détourée deviendrait noire
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  return canvas;
}

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('toBlob'))),
      'image/jpeg',
      0.85
    )
  );

/** Null hors HTTPS : le navigateur n'y calcule pas d'empreinte, et la lecture se fait sans. */
async function checksumOf(file: File) {
  if (!window.isSecureContext) return null;
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
