// src/lib/products/privateFields.ts
// Campos do Product que NUNCA saem em respostas públicas da loja:
// preço de revenda (costPrice) e dados de fornecedor.
// Usar em todas as queries de rotas públicas: `.select(PRODUCT_PUBLIC_EXCLUDE)`.
export const PRODUCT_PUBLIC_EXCLUDE =
  '-costPrice -supplier -supplierProductCode';
