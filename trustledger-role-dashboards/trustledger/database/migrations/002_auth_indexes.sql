-- Authentication lookup and cleanup indexes.
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active
ON user_sessions(user_id, expires_at DESC)
WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_sessions_expiry
ON user_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_password_reset_user_expiry
ON password_reset_tokens(user_id, expires_at DESC)
WHERE used_at IS NULL;
