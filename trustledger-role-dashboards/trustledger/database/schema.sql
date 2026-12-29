-- TrustLedger initial PostgreSQL schema
-- Execute through: npm run db:migrate
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN CREATE TYPE user_role AS ENUM ('buyer','seller','admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE product_status AS ENUM ('draft','active','inactive','out_of_stock'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE order_status AS ENUM ('pending','awaiting_payment','payment_review','confirmed','processing','shipped','delivered','completed','cancelled','disputed','refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payment_status AS ENUM ('initiated','pending','submitted','under_review','verified','rejected','failed','refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE verification_status AS ENUM ('pending','passed','failed','flagged','needs_manual_review'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE verification_method AS ENUM ('automated','manual'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE shipment_status AS ENUM ('pending','ready_to_ship','shipped','in_transit','out_for_delivery','delivered','returned','lost'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE dispute_status AS ENUM ('open','under_review','resolved','rejected','closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), full_name VARCHAR(150) NOT NULL,
 email VARCHAR(255) NOT NULL UNIQUE, password_hash TEXT NOT NULL, role user_role NOT NULL,
 phone VARCHAR(20), avatar_url TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE,
 email_verified_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS buyer_profiles (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 date_of_birth DATE, preferences JSONB NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS seller_profiles (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 shop_name VARCHAR(200) NOT NULL, shop_description TEXT,
 verification_status verification_status NOT NULL DEFAULT 'pending', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS addresses (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 recipient_name VARCHAR(150) NOT NULL, phone VARCHAR(20) NOT NULL, address_line TEXT NOT NULL,
 ward VARCHAR(100), district VARCHAR(100), city VARCHAR(100) NOT NULL,
 country_code CHAR(2) NOT NULL DEFAULT 'VN', is_default BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS password_reset_tokens (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS user_sessions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 session_token_hash TEXT NOT NULL UNIQUE, ip_address INET, user_agent TEXT,
 expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS products (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 name VARCHAR(255) NOT NULL, description TEXT, price NUMERIC(14,2) NOT NULL CHECK(price >= 0),
 stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK(stock_quantity >= 0),
 status product_status NOT NULL DEFAULT 'draft', image_url TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS orders (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_code VARCHAR(30) NOT NULL UNIQUE,
 buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 shipping_address_id UUID REFERENCES addresses(id) ON DELETE SET NULL,
 subtotal NUMERIC(14,2) NOT NULL CHECK(subtotal >= 0),
 shipping_fee NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK(shipping_fee >= 0),
 total_amount NUMERIC(14,2) NOT NULL CHECK(total_amount >= 0), currency CHAR(3) NOT NULL DEFAULT 'VND',
 order_status order_status NOT NULL DEFAULT 'pending', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT chk_order_total CHECK(total_amount = subtotal + shipping_fee),
 CONSTRAINT chk_buyer_seller CHECK(buyer_id <> seller_id)
);
CREATE TABLE IF NOT EXISTS order_address_snapshots (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
 recipient_name VARCHAR(150) NOT NULL, phone VARCHAR(20) NOT NULL, address_line TEXT NOT NULL,
 ward VARCHAR(100), district VARCHAR(100), city VARCHAR(100) NOT NULL,
 country_code CHAR(2) NOT NULL DEFAULT 'VN', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS order_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
 product_id UUID REFERENCES products(id) ON DELETE SET NULL, product_name VARCHAR(255) NOT NULL,
 unit_price NUMERIC(14,2) NOT NULL CHECK(unit_price >= 0), quantity INTEGER NOT NULL CHECK(quantity > 0),
 line_total NUMERIC(14,2) NOT NULL CHECK(line_total >= 0),
 CONSTRAINT chk_line_total CHECK(line_total = unit_price * quantity)
);
CREATE TABLE IF NOT EXISTS transactions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
 transaction_reference VARCHAR(100) NOT NULL UNIQUE, amount NUMERIC(14,2) NOT NULL CHECK(amount > 0),
 payment_method VARCHAR(50) NOT NULL, payment_status payment_status NOT NULL DEFAULT 'initiated',
 provider_reference VARCHAR(150), paid_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS payment_evidence (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
 submitted_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT, file_url TEXT NOT NULL,
 file_hash VARCHAR(128), evidence_type VARCHAR(30) NOT NULL, submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS verification_checks (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
 evidence_id UUID REFERENCES payment_evidence(id) ON DELETE SET NULL, check_type VARCHAR(50) NOT NULL,
 result verification_status NOT NULL, score NUMERIC(5,2) CHECK(score BETWEEN 0 AND 100),
 details JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS verifications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
 reviewer_id UUID REFERENCES users(id) ON DELETE RESTRICT, verification_method verification_method NOT NULL,
 verification_status verification_status NOT NULL, reason TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT chk_verification_reviewer CHECK((verification_method='automated' AND reviewer_id IS NULL) OR (verification_method='manual' AND reviewer_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS shipments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
 carrier_name VARCHAR(100), tracking_code VARCHAR(100), shipment_status shipment_status NOT NULL DEFAULT 'pending',
 shipped_at TIMESTAMPTZ, delivered_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS shipment_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE RESTRICT,
 event_status shipment_status NOT NULL, location VARCHAR(255), description TEXT,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS disputes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
 transaction_id UUID REFERENCES transactions(id) ON DELETE RESTRICT,
 created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 assigned_to UUID REFERENCES users(id) ON DELETE RESTRICT, reason VARCHAR(100) NOT NULL,
 description TEXT NOT NULL, dispute_status dispute_status NOT NULL DEFAULT 'open',
 resolution TEXT, resolved_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS reviews (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
 reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 seller_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 rating SMALLINT NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notifications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title VARCHAR(255) NOT NULL, message TEXT NOT NULL, notification_type VARCHAR(50) NOT NULL,
 reference_type VARCHAR(50), reference_id UUID, is_read BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
 action VARCHAR(100) NOT NULL, entity_type VARCHAR(50) NOT NULL, entity_id UUID,
 old_values JSONB, new_values JSONB, ip_address INET, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_products_seller ON products(seller_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_created ON orders(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_seller_status ON orders(seller_id, order_status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_order ON transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(payment_status);
CREATE INDEX IF NOT EXISTS idx_evidence_transaction ON payment_evidence(transaction_id);
CREATE INDEX IF NOT EXISTS idx_checks_transaction ON verification_checks(transaction_id);
CREATE INDEX IF NOT EXISTS idx_verifications_transaction ON verifications(transaction_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shipment_events ON shipment_events(shipment_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_disputes_status ON disputes(dispute_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, created_at DESC) WHERE is_read=FALSE;
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_id, created_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
