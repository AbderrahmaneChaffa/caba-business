/** Une photo ou un PDF s'affiche dans un nouvel onglet ; un onglet bloqué deviendrait un téléchargement. */
export function openBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
