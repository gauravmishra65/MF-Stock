import pino from "pino";
import type { Pool } from "pg";
import type { UserEntitlement } from "../types/index.js";
import type { RedisQuoteCache } from "../cache/RedisQuoteCache.js";

const logger = pino({ name: "EntitlementService" });

// ============================================================
// Entitlement levels (ordered — higher index = more access)
// ============================================================
export const ENTITLEMENT_LEVELS = ["DELAYED", "L1", "L2", "L3", "TICK"] as const;
export type EntitlementLevel = typeof ENTITLEMENT_LEVELS[number];

// What each level may receive
export const LEVEL_PERMISSIONS: Record<EntitlementLevel, {
  live: boolean;
  depth: boolean;
  tick: boolean;
  delayMinutes: number;
}> = {
  DELAYED: { live: false, depth: false, tick: false, delayMinutes: 15 },
  L1:      { live: true,  depth: false, tick: false, delayMinutes: 0  },
  L2:      { live: true,  depth: true,  tick: false, delayMinutes: 0  },
  L3:      { live: true,  depth: true,  tick: false, delayMinutes: 0  },
  TICK:    { live: true,  depth: true,  tick: true,  delayMinutes: 0  },
};

// ============================================================
// EntitlementService
// Resolves a user's data access level. Checks Redis cache
// first (hot path), falls back to PostgreSQL. Writes an
// audit log for every entitlement change.
// ============================================================

export class EntitlementService {
  constructor(private db: Pool, private cache: RedisQuoteCache) {}

  // ── Read ──────────────────────────────────────────────────

  async getLevel(userId: string): Promise<EntitlementLevel> {
    // 1. Redis cache
    const cached = await this.cache.getEntitlement(userId);
    if (cached && ENTITLEMENT_LEVELS.includes(cached as EntitlementLevel)) {
      return cached as EntitlementLevel;
    }

    // 2. PostgreSQL
    const { rows } = await this.db.query<{ level: string }>(
      `SELECT level FROM user_entitlements
       WHERE user_id = $1
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY ARRAY_POSITION($2::text[], level) DESC
       LIMIT 1`,
      [userId, ENTITLEMENT_LEVELS],
    );

    const level: EntitlementLevel = (rows[0]?.level as EntitlementLevel) ?? "DELAYED";
    await this.cache.setEntitlement(userId, level);
    return level;
  }

  async getEntitlement(userId: string): Promise<UserEntitlement | null> {
    const { rows } = await this.db.query<UserEntitlementRow>(
      `SELECT user_id, level, expires_at, granted_by, granted_at, notes
       FROM user_entitlements
       WHERE user_id = $1
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY granted_at DESC LIMIT 1`,
      [userId],
    );
    return rows[0] ? this._fromRow(rows[0]) : null;
  }

  // ── Write ─────────────────────────────────────────────────

  async grant(
    userId: string,
    level: EntitlementLevel,
    grantedBy: string,
    expiresAt?: Date,
    notes?: string,
  ): Promise<void> {
    const prev = await this.getLevel(userId);

    await this.db.query(
      `INSERT INTO user_entitlements (user_id, level, expires_at, granted_by, notes)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id) DO UPDATE
         SET level = EXCLUDED.level,
             expires_at = EXCLUDED.expires_at,
             granted_by = EXCLUDED.granted_by,
             granted_at = NOW(),
             notes = EXCLUDED.notes`,
      [userId, level, expiresAt ?? null, grantedBy, notes ?? null],
    );

    await this._audit(userId, "grant", prev, level, grantedBy, notes);
    await this.cache.invalidateEntitlement(userId);
    logger.info({ userId, level, grantedBy }, "Entitlement granted");
  }

  async revoke(userId: string, revokedBy: string, reason?: string): Promise<void> {
    const prev = await this.getLevel(userId);

    await this.db.query(
      `UPDATE user_entitlements SET level = 'DELAYED', notes = $2, granted_by = $3, granted_at = NOW()
       WHERE user_id = $1`,
      [userId, reason ?? "Revoked", revokedBy],
    );

    await this._audit(userId, "revoke", prev, "DELAYED", revokedBy, reason);
    await this.cache.invalidateEntitlement(userId);
    logger.info({ userId, revokedBy }, "Entitlement revoked");
  }

  // ── Authorization checks ──────────────────────────────────

  async canReceiveLive(userId: string): Promise<boolean> {
    const level = await this.getLevel(userId);
    return LEVEL_PERMISSIONS[level].live;
  }

  async canReceiveDepth(userId: string): Promise<boolean> {
    const level = await this.getLevel(userId);
    return LEVEL_PERMISSIONS[level].depth;
  }

  async canReceiveTick(userId: string): Promise<boolean> {
    const level = await this.getLevel(userId);
    return LEVEL_PERMISSIONS[level].tick;
  }

  meetsLevel(userLevel: EntitlementLevel, required: EntitlementLevel): boolean {
    return ENTITLEMENT_LEVELS.indexOf(userLevel) >= ENTITLEMENT_LEVELS.indexOf(required);
  }

  getDelayMinutes(level: EntitlementLevel): number {
    return LEVEL_PERMISSIONS[level].delayMinutes;
  }

  // ── Admin queries ─────────────────────────────────────────

  async listAll(limit = 100, offset = 0): Promise<UserEntitlement[]> {
    const { rows } = await this.db.query<UserEntitlementRow>(
      `SELECT user_id, level, expires_at, granted_by, granted_at, notes
       FROM user_entitlements
       ORDER BY granted_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return rows.map(this._fromRow);
  }

  async getAuditLog(userId: string, limit = 50): Promise<AuditEntry[]> {
    const { rows } = await this.db.query<AuditEntry>(
      `SELECT user_id, action, from_level, to_level, changed_by, reason, changed_at
       FROM entitlement_audit
       WHERE user_id = $1
       ORDER BY changed_at DESC LIMIT $2`,
      [userId, limit],
    );
    return rows;
  }

  // ── Internal ──────────────────────────────────────────────

  private async _audit(
    userId: string,
    action: string,
    fromLevel: string,
    toLevel: string,
    changedBy: string,
    reason?: string,
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO entitlement_audit (user_id, action, from_level, to_level, changed_by, reason)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [userId, action, fromLevel, toLevel, changedBy, reason ?? null],
    );
  }

  private _fromRow(row: UserEntitlementRow): UserEntitlement {
    return {
      user_id:    row.user_id,
      level:      row.level as EntitlementLevel,
      expires_at: row.expires_at ?? undefined,
      granted_by: row.granted_by,
      granted_at: typeof row.granted_at === "string" ? row.granted_at : (row.granted_at as Date).toISOString(),
      notes:      row.notes ?? undefined,
    };
  }
}

interface UserEntitlementRow {
  user_id: string;
  level: string;
  expires_at: string | null;
  granted_by: string;
  granted_at: string | Date;
  notes: string | null;
}

interface AuditEntry {
  user_id: string;
  action: string;
  from_level: string;
  to_level: string;
  changed_by: string;
  reason: string | null;
  changed_at: string;
}
