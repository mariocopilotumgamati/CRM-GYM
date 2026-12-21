export const MAX_PRODUCT_IMAGE_BYTES = 2 * 1024 * 1024;
export const productImageUrl = (id: string, updatedAt: Date) => `/api/products/${id}/image?v=${updatedAt.getTime()}`;
