import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Session } from "@/types/session";
import type { FullItemEnvelope } from "./base";

export interface SessionItem extends FullItemEnvelope, Session {
  entityType: typeof ENTITY_TYPE.SESSION;
  /** DynamoDB native TTL attribute (epoch seconds) — lets expired sessions clean themselves up
   *  without a scheduled job. Independent of, and in addition to, the application-level
   *  `expiresAt`/`revokedAt` checks AuthService performs on every validation (TTL deletion is
   *  "eventually consistent," not instant, so it's a housekeeping mechanism, not the actual
   *  security boundary). */
  ttl: number;
}

export function toSessionItem(session: Session): SessionItem {
  return {
    ...Keys.session(session.id),
    ...Keys.gsi2SessionByAdminUser(session.adminUserId, session.createdAt, session.id),
    entityType: ENTITY_TYPE.SESSION,
    ...session,
    ttl: Math.floor(new Date(session.expiresAt).getTime() / 1000),
  };
}

export function fromSessionItem(item: SessionItem): Session {
  const {
    PK: _PK,
    SK: _SK,
    GSI1PK: _GSI1PK,
    GSI1SK: _GSI1SK,
    GSI2PK: _GSI2PK,
    GSI2SK: _GSI2SK,
    GSI3PK: _GSI3PK,
    GSI3SK: _GSI3SK,
    entityType: _entityType,
    ttl: _ttl,
    ...session
  } = item;
  return session;
}
