-- Example forward-only migration. schema.sql is the initial baseline.
ALTER TABLE products
ADD COLUMN IF NOT EXISTS sku VARCHAR(80);

CREATE UNIQUE INDEX IF NOT EXISTS uq_products_seller_sku
ON products(seller_id, sku)
WHERE sku IS NOT NULL;
