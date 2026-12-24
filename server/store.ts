import type {
  ActiveSessionContext,
  AuditEntry,
  ClassificationLevel,
  ContentReport,
  GovDocument,
  IntelligenceOverview,
  Ministry,
  Procedure,
  ServiceCategory,
  ValidationStatus,
} from '../src/types/domain.ts';
import {
  SEED_AUDIT,
  SEED_DOCUMENTS,
  SEED_MINISTRIES,
  SEED_PROCEDURES,
  SEED_REPORTS,
  SERVICE_CATEGORIES,
} from './data/seed.ts';

class Gov360Store {
  ministries: Ministry[] = [...SEED_MINISTRIES];
  categories: ServiceCategory[] = [...SERVICE_CATEGORIES];
  procedures: Procedure[] = [...SEED_PROCEDURES];
  documents: GovDocument[] = [...SEED_DOCUMENTS];
  reports: ContentReport[] = [...SEED_REPORTS];
  auditLogs: AuditEntry[] = [...SEED_AUDIT];
  aiSettings = {
    strictGrounding: true,
    requireHumanValidationForPublic: true,
    outdatedThresholdDays: 365,
    activeModel: 'gemini-helium',
    demoWatermarkEnabled: true,
  };

  logAudit(entry: Omit<AuditEntry, 'id' | 'timestamp'>): void {
    const now = new Date();
    const timestamp = now.toISOString().replace('T', ' ').slice(0, 19);
    this.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      ...entry,
    });
    if (this.auditLogs.length > 200) {
      this.auditLogs.pop();
    }
  }

  getIntelligenceOverview(ctx: ActiveSessionContext): IntelligenceOverview {
    const scopedDocs =
      ctx.role === 'superadmin' || ctx.role === 'decideur'
        ? this.documents
        : this.documents.filter((d) => d.ministryId === ctx.ministryId);

    const byMinistry = this.ministries.map((m) => {
      const mDocs = this.documents.filter((d) => d.ministryId === m.id);
      const publishedDocs = mDocs.filter((d) => d.validationStatus === 'publie').length;
      const pendingDocs = mDocs.filter(
        (d) => d.validationStatus === 'brouillon' || d.validationStatus === 'en_revision'
      ).length;
      const outdatedDocs = mDocs.filter((d) => d.reliabilityStatus === 'outdated').length;
      const coveragePct = mDocs.length > 0 ? Math.round((publishedDocs / mDocs.length) * 100) : 0;
      return {
        ministryId: m.id,
        acronym: m.acronym,
        name: m.name,
        totalDocs: mDocs.length,
        publishedDocs,
        pendingDocs,
        outdatedDocs,
        coveragePct,
      };
    });

    const reliabilityLabels: Record<string, string> = {
      official_verified: 'Officielle validée',
      unverified_demo: 'Démonstration / à valider',
      outdated: 'Ancienne / à re-vérifier',
      unavailable: 'Indisponible',
    };

    const classLabels: Record<ClassificationLevel, string> = {
      public: 'Public',
      interne: 'Interne',
      confidentiel: 'Confidentiel',
      acces_restreint: 'Accès restreint',
    };

    const byReliability = (['official_verified', 'unverified_demo', 'outdated', 'unavailable'] as const).map(
      (status) => ({
        status,
        label: reliabilityLabels[status],
        count:
          scopedDocs.filter((d) => d.reliabilityStatus === status).length +
          this.procedures.filter((p) => p.reliabilityStatus === status).length,
      })
    );

    const byClassification = (['public', 'interne', 'confidentiel', 'acces_restreint'] as const).map(
      (level) => ({
        level,
        label: classLabels[level],
        count: scopedDocs.filter((d) => d.classification === level).length,
      })
    );

    const informationGaps = [
      ...this.procedures
        .filter((p) => p.reliabilityStatus === 'outdated')
        .map((p) => ({
          id: `gap-p-${p.id}`,
          category: 'Fraîcheur réglementaire',
          issue: `Procédure "${p.title}" non re-vérifiée depuis le ${p.lastVerifiedAt}`,
          priority: 'haute' as const,
          ministryName: p.ministryName,
        })),
      {
        id: 'gap-cost-official',
        category: 'Validation tarifaire',
        issue: 'Les coûts officiels vérifiés et références budgétaires ne sont pas encore rattachés aux fiches.',
        priority: 'haute' as const,
        ministryName: 'Transverse (tous ministères)',
      },
      {
        id: 'gap-lang-nat',
        category: 'Langues nationales',
        issue: 'Glossaires validés Haoussa, Zarma, Kanouri et Tamasheq en attente de validation linguistique.',
        priority: 'moyenne' as const,
        ministryName: 'Transverse (tous ministères)',
      },
      {
        id: 'gap-cats-empty',
        category: 'Couverture sectorielle',
        issue: 'Domaines Agriculture, Transport et Services sociaux à alimenter en fiches détaillées.',
        priority: 'moyenne' as const,
        ministryName: 'Ministères sectoriels',
      },
    ];

    return {
      totals: {
        procedures: this.procedures.length,
        documents: scopedDocs.length,
        publishedPublic: scopedDocs.filter(
          (d) => d.classification === 'public' && d.validationStatus === 'publie'
        ).length,
        pendingValidation: scopedDocs.filter(
          (d) => d.validationStatus === 'brouillon' || d.validationStatus === 'en_revision'
        ).length,
        outdatedItems:
          scopedDocs.filter((d) => d.reliabilityStatus === 'outdated').length +
          this.procedures.filter((p) => p.reliabilityStatus === 'outdated').length,
        openReports: this.reports.filter((r) => r.status !== 'resolu').length,
        confidentialProtected: scopedDocs.filter(
          (d) => d.classification === 'confidentiel' || d.classification === 'acces_restreint'
        ).length,
      },
      byMinistry,
      byReliability,
      byClassification,
      informationGaps,
      recentAudit: this.auditLogs.slice(0, 12),
    };
  }

  transitionDocument(
    id: string,
    targetStatus: ValidationStatus,
    ctx: ActiveSessionContext,
    rejectionReason?: string
  ): GovDocument | null {
    const doc = this.documents.find((d) => d.id === id);
    if (!doc) return null;
    doc.validationStatus = targetStatus;
    doc.updatedAt = new Date().toISOString().slice(0, 10);
    if (targetStatus === 'valide' || targetStatus === 'publie') {
      doc.validatedBy = ctx.userName;
      doc.rejectionReason = undefined;
      if (targetStatus === 'publie') {
        doc.publishedAt = doc.updatedAt;
      }
    }
    if (targetStatus === 'rejete' && rejectionReason) {
      doc.rejectionReason = rejectionReason;
    }
    return doc;
  }
}

export const store = new Gov360Store();
