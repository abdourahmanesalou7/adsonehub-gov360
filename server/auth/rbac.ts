import type {
  ActiveSessionContext,
  ClassificationLevel,
  GovDocument,
  UserRole,
} from '../../src/types/domain.ts';
import { buildContextFromToken, extractClearanceLabel, verifyAuthToken } from './security.ts';

const CLASSIFICATION_RANK: Record<ClassificationLevel, number> = {
  public: 0,
  interne: 1,
  confidentiel: 2,
  acces_restreint: 3,
};

export function getMaxClassificationForRole(role: UserRole): number {
  switch (role) {
    case 'citoyen':
      return CLASSIFICATION_RANK.public;
    case 'redacteur':
      return CLASSIFICATION_RANK.interne;
    case 'validateur':
    case 'decideur':
      return CLASSIFICATION_RANK.confidentiel;
    case 'admin_ministeriel':
    case 'superadmin':
      return CLASSIFICATION_RANK.acces_restreint;
  }
}

export function canReadDocument(
  ctx: ActiveSessionContext,
  doc: GovDocument,
): boolean {
  const rank = CLASSIFICATION_RANK[doc.classification];
  const maxRank = getMaxClassificationForRole(ctx.role);

  // Public published documents are accessible to everyone
  if (doc.classification === 'public' && doc.validationStatus === 'publie') {
    return true;
  }

  // Citizens can strictly only read public published items
  if (ctx.role === 'citoyen') {
    return false;
  }

  // Superadmin & Decideur have transverse visibility up to their clearance
  if (ctx.role === 'superadmin') {
    return true;
  }
  if (ctx.role === 'decideur') {
    return rank <= maxRank;
  }

  // Ministerial isolation: never access non-public docs from another ministry
  if (ctx.ministryId !== 'all' && doc.ministryId !== ctx.ministryId) {
    return false;
  }

  return rank <= maxRank;
}

export function canManageWorkflow(role: UserRole): boolean {
  return (
    role === 'validateur' ||
    role === 'admin_ministeriel' ||
    role === 'superadmin'
  );
}

export function canPublishPublicly(role: UserRole): boolean {
  return (
    role === 'validateur' ||
    role === 'admin_ministeriel' ||
    role === 'superadmin'
  );
}

export function canCreateDocument(role: UserRole): boolean {
  return (
    role === 'redacteur' ||
    role === 'validateur' ||
    role === 'admin_ministeriel' ||
    role === 'superadmin'
  );
}

export function canAccessApplication(
  ctx: ActiveSessionContext,
  app: { ministryId: string; coManagingMinistryIds?: string[] },
): boolean {
  if (ctx.role === 'superadmin' || ctx.role === 'decideur') {
    return true;
  }
  if (ctx.role === 'citoyen') {
    return false;
  }
  if (ctx.ministryId === 'all') {
    return true;
  }
  if (app.ministryId === ctx.ministryId) {
    return true;
  }
  return Boolean(app.coManagingMinistryIds?.includes(ctx.ministryId));
}

export function isStaffRole(role: UserRole): boolean {
  return role !== 'citoyen';
}

export function canAccessAdmin(role: UserRole): boolean {
  return (
    role === 'redacteur' ||
    role === 'validateur' ||
    role === 'admin_ministeriel' ||
    role === 'superadmin'
  );
}

export function canAccessIntelligence(role: UserRole): boolean {
  return (
    role === 'decideur' ||
    role === 'admin_ministeriel' ||
    role === 'superadmin'
  );
}

export function canAccessSuperadmin(role: UserRole): boolean {
  return role === 'superadmin';
}

export function canManageUsers(role: UserRole): boolean {
  return role === 'admin_ministeriel' || role === 'superadmin';
}

export function isApplicationOwner(
  ctx: ActiveSessionContext,
  app: { applicant: { email: string } },
  verifiedEmail?: string,
): boolean {
  const targetEmail = (app.applicant?.email || '').trim().toLowerCase();
  if (!targetEmail) return false;
  if (ctx.authenticated && ctx.userEmail && ctx.userEmail.trim().toLowerCase() === targetEmail) {
    return true;
  }
  const qEmail = (verifiedEmail || '').trim().toLowerCase();
  return qEmail.length > 0 && qEmail === targetEmail;
}

export function parseSessionContext(headers: Record<string, string | string[] | undefined>): ActiveSessionContext {
  // STRICT SECURITY: Privileges are granted ONLY from a cryptographically verified Bearer token.
  // Unsigned client headers (x-gov360-role / x-gov360-ministry / x-gov360-user) can never elevate rights.
  const verified = verifyAuthToken(headers['authorization']);
  if (verified) {
    return buildContextFromToken(verified);
  }

  return {
    userName: 'Citoyen visiteur',
    role: 'citoyen',
    ministryId: 'public',
    clearanceLabel: extractClearanceLabel('citoyen'),
    authenticated: false,
    authMethod: 'workspace_profile',
  };
}

