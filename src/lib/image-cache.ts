/**
 * Caché de imágenes de marca y producto (no personales). La dirección lleva `?v=<versión>` y cambia cada vez que la
 * imagen cambia, así que la respuesta para la versión vigente puede guardarse en el navegador un año sin quedar vieja.
 * `private`: nunca en cachés compartidas. Una versión distinta a la vigente (o sin `v`) no se guarda.
 * Fotos de socios, QR y comprobantes NO usan esto: siguen con `no-store` por ser datos personales.
 */
export function versionedImageCache(requestUrl: string, currentVersion: string) {
  const requested = new URL(requestUrl).searchParams.get("v");
  return requested !== null && requested === currentVersion
    ? "private, max-age=31536000, immutable"
    : "private, no-store";
}
