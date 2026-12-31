import type { ActiveSessionContext, AppView, UserRole } from '../types/domain';

export function isStaffRole(role: UserRole): boolean {
  return role !== 'citoyen';
}

export function canAccessAdmin(ctx: ActiveSessionContext): boolean {
  if (!ctx.authenticated) return false;
  return (
    ctx.role === 'redacteur' ||
    ctx.role === 'validateur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin'
  );
}

export function canAccessIntelligence(ctx: ActiveSessionContext): boolean {
  if (!ctx.authenticated) return false;
  return (
    ctx.role === 'decideur' ||
    ctx.role === 'admin_ministeriel' ||
    ctx.role === 'superadmin'
  );
}

export function canAccessSuperadmin(ctx: ActiveSessionContext): boolean {
  if (!ctx.authenticated) return false;
  return ctx.role === 'superadmin';
}

export function canManageUsers(ctx: ActiveSessionContext): boolean {
  if (!ctx.authenticated) return false;
  return ctx.role === 'admin_ministeriel' || ctx.role === 'superadmin';
}

export function canAccessView(ctx: ActiveSessionContext, view: AppView): boolean {
  switch (view) {
    case 'portal':
    case 'services':
    case 'demandes':
    case 'assistant':
      return true;
    case 'admin':
      return canAccessAdmin(ctx);
    case 'intelligence':
      return canAccessIntelligence(ctx);
    case 'superadmin':
      return canAccessSuperadmin(ctx);
  }
}

export function getAllowedViews(ctx: ActiveSessionContext): { id: AppView; label: string }[] {
  const items: { id: AppView; label: string }[] = [
    { id: 'portal', label: 'Accueil' },
    { id: 'services', label: 'Services' },
    { id: 'demandes', label: 'Demandes' },
    { id: 'assistant', label: 'Assistant' },
  ];
  if (canAccessAdmin(ctx)) {
    items.push({ id: 'admin', label: 'Admin' });
  }
  if (canAccessIntelligence(ctx)) {
    items.push({ id: 'intelligence', label: 'Intelligence' });
  }
  return items;
}

export function getDefaultHomeView(ctx: ActiveSessionContext): AppView {
  if (!ctx.authenticated) return 'portal';
  switch (ctx.role) {
    case 'superadmin':
      return 'superadmin';
    case 'decideur':
      return 'intelligence';
    case 'admin_ministeriel':
    case 'validateur':
    case 'redacteur':
      return 'admin';
    case 'citoyen':
    default:
      return 'portal';
  }
}

export function getSpaceLabel(view: AppView): {
  title: string;
  subtitle: string;
  requiredProfiles: string;
} {
  switch (view) {
    case 'admin':
      return {
        title: 'Espace administrateur ministériel',
        subtitle:
          "La gestion des demandes, l'instruction, la vérification documentaire et les services ministériels sont strictement réservés aux agents et administrateurs authentifiés.",
        requiredProfiles: 'Rédacteur, Validateur, Administrateur ministériel ou Superadmin',
      };
    case 'intelligence':
      return {
        title: 'Espace Intelligence décisionnelle',
        subtitle:
          'Les tableaux de bord stratégiques, indicateurs nationaux et notes exécutives sont réservés aux profils décisionnels autorisés.',
        requiredProfiles: 'Décideur, Administrateur ministériel (périmètre isolé) ou Superadmin',
      };
    case 'superadmin':
      return {
        title: 'Console centrale Superadmin',
        subtitle:
          "L'administration des ministères, utilisateurs, rôles, permissions, paramètres globaux et journaux d'audit est exclusivement réservée au Superadministrateur authentifié.",
        requiredProfiles: 'Superadministrateur uniquement',
      };
    default:
      return {
        title: 'Espace réservé',
        subtitle: 'Veuillez vous connecter avec un compte habilité.',
        requiredProfiles: 'Compte autorisé',
      };
  }
}
