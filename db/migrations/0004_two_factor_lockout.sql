-- 0004_two_factor_lockout.sql
-- better-auth >= 1.7: Kontosperre nach wiederholt falschen 2FA-Codes (NIST SP 800-63B §5.2.2)
-- und Kennzeichnung, ob die TOTP-Einrichtung bestätigt wurde.
alter table two_factors
  add column verified                  boolean     not null default true,
  add column failed_verification_count integer     not null default 0,
  add column locked_until              timestamptz;
