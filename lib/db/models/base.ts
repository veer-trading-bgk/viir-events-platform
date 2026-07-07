import type { EntityType } from "@/constants/db";

/** Every item in the table carries these. Composed into each entity's item type below rather
 *  than repeated — this is the one place `PK`/`SK`/`entityType` are declared. */
export interface BaseItem {
  PK: string;
  SK: string;
  entityType: EntityType;
}

export interface Gsi1Attributes {
  GSI1PK?: string;
  GSI1SK?: string;
}

export interface Gsi2Attributes {
  GSI2PK?: string;
  GSI2SK?: string;
}

export interface Gsi3Attributes {
  GSI3PK?: string;
  GSI3SK?: string;
}

/** Every GSI attribute is optional at the type level because projection onto a given GSI is
 *  sparse — e.g. only a Registration with a `campaignId` carries `GSI2PK`. */
export type FullItemEnvelope = BaseItem & Gsi1Attributes & Gsi2Attributes & Gsi3Attributes;
