-- ============================================================================
-- Migration 002: Phase 5 Smart ERP Experience (Incremental)
-- ============================================================================

ALTER TABLE warehouse_stock
  ADD COLUMN IF NOT EXISTS max_stock NUMERIC(14, 3) NOT NULL DEFAULT 100;

CREATE TABLE IF NOT EXISTS inventory_alert_acknowledgements (
  id              VARCHAR(64) PRIMARY KEY,
  alert_key       VARCHAR(128) NOT NULL UNIQUE,
  item_code       VARCHAR(64) NOT NULL,
  alert_type      VARCHAR(32) NOT NULL, -- 'LOW_STOCK' | 'OUT_OF_STOCK' | 'OVERSTOCK' | 'DISCREPANCY'
  acknowledged_by VARCHAR(120) NOT NULL,
  acknowledged_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolution_note TEXT
);

ALTER TABLE transaction_logs
  ADD COLUMN IF NOT EXISTS previous_value TEXT,
  ADD COLUMN IF NOT EXISTS new_value TEXT;

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS category VARCHAR(32) NOT NULL DEFAULT 'SYSTEM',
  ADD COLUMN IF NOT EXISTS doc_no VARCHAR(64);

