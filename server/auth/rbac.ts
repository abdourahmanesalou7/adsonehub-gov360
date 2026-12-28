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

export function parseSessionContext(headers: Record<string, string | string[] | undefined>): ActiveSessionContext {
  // Prefer cryptographically verified Bearer session token when present
  const verified = verifyAuthToken(headers['authorization']);
  if (verified) {
    return buildContextFromToken(verified);
  }

  const rawRole = String(headers['x-gov360-role'] || 'citoyen') as UserRole;
  const validRoles: UserRole[] = [
    'citoyen',
    'redacteur',
    'validateur',
    'admin_ministeriel',
    'decideur',
    'superadmin',
  ];
  const role: UserRole = validRoles.includes(rawRole) ? rawRole : 'citoyen';
  const ministryId = String(headers['x-gov360-ministry'] || (role === 'superadmin' || role === 'decideur' ? 'all' : 'min-int'));
  const rawHeader = String(headers['x-gov360-user'] || '');
  let decodedName = rawHeader;
  try {
    decodedName = decodeURIComponent(rawHeader);
  } catch {
    decodedName = rawHeader;
  }
  const userName = decodedName.trim() ? decodedName.slice(0, 80) : getDefaultUserName(role);

  return {
    userName,
    role,
    ministryId: role === 'superadmin' || role === 'decideur' ? 'all' : ministryId,
    clearanceLabel: extractClearanceLabel(role),
    authenticated: false,
    authMethod: 'workspace_profile',
  };
}

function getDefaultUserName(role: UserRole): string {
  switch (role) {
    case 'citoyen':
      return 'Citoyen visiteur';
    case 'redacteur':
      return 'Agent rédacteur';
    case 'validateur':
      return 'Chef de service validateur';
    case 'admin_ministeriel':
      return 'Administrateur ministériel';
    case 'decideur':
      return 'Responsable décisionnel';
    case 'superadmin':
      return 'Superadministrateur ADS';
  }
}
