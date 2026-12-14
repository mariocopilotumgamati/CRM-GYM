const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Gimnasio del acceso: el de `?gym=` si es válido; si no, el configurado para esta instalación. */
export function loginGymSlug(requested?: string) {
  const value = requested?.trim().toLowerCase();
  if (value && value.length <= 80 && slug.test(value)) return value;
  return process.env.NEXT_PUBLIC_DEFAULT_GYM_SLUG?.trim() || "master-gym";
}
