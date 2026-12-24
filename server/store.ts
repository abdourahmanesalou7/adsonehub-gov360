import type {
  ActiveSessionContext,
  AuditEntry,
  ClassificationLevel,
  ContentReport,
  GovDocument,
  IntelligenceOverview,
  LanguageCode,
  Ministry,
  PeriodFilter,
  PlatformUser,
  Procedure,
  ServiceCategory,
  SourceRegistryItem,
  UnansweredQuery,
  UserRole,
  ValidationStatus,
} from '../src/types/domain.ts';
import {
  SEED_AUDIT,
  SEED_DOCUMENTS,
  SEED_MINISTRIES,
  SEED_PROCEDURES,
  SEED_REPORTS,
  SEED_USERS,
  SERVICE_CATEGORIES,
} from './data/seed.ts';

function isWithinPeriod(dateStr: string, period: PeriodFilter): boolean {
  if (period === 'all') return true;
  const target = new Date(dateStr.slice(0, 10)).getTime();
  if (Number.isNaN(target)) return true;
  const days = period === '30d' ? 30 : period === '90d' ? 90 : 365;
  const now = new Date('2026-12-24').getTime();
  return now - target <= days * 24 * 60 * 60 * 1000;
}

class Gov360Store {
  ministries: Ministry[] = [...SEED_MINISTRIES];
  categories: ServiceCategory[] = [...SERVICE_CATEGORIES];
  procedures: Procedure[] = [...SEED_PROCEDURES];
  documents: GovDocument[] = [...SEED_DOCUMENTS];
  reports: ContentReport[] = [...SEED_REPORTS];
  auditLogs: AuditEntry[] = [...SEED_AUDIT];
  users: PlatformUser[] = [...SEED_USERS];
  unansweredQueries: UnansweredQuery[] = [];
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
    if (this.auditLogs.length > 250) {
      this.auditLogs.pop();
    }
  }

  recordUnansweredQuery(params: {
    question: string;
    role: UserRole;
    language: LanguageCode;
  }): void {
    const trimmed = params.question.trim().slice(0, 220);
    if (!trimmed) return;
    this.unansweredQueries.unshift({
      id: `uq-${Date.now()}`,
      question: trimmed,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
      role: params.role,
      language: params.language,
      status: 'a_documenter',
    });
    if (this.unansweredQueries.length > 50) {
      this.unansweredQueries.pop();
    }
  }

  getSourcesRegistry(): SourceRegistryItem[] {
    const procSources: SourceRegistryItem[] = this.procedures.map((p) => ({
      id: p.id,
      uid: p.code,
      title: p.title,
      sourceType: 'procedure',
      ministryName: p.ministryName,
      classification: 'public',
      validationStatus: 'publie',
      reliabilityStatus: p.reliabilityStatus,
      lastVerifiedAt: p.lastVerifiedAt,
      dataOrigin: p.dataOrigin,
    }));
    const docSources: SourceRegistryItem[] = this.documents.map((d) => ({
      id: d.id,
      uid: d.uid,
      title: d.title,
      sourceType: 'document',
      ministryName: d.ministryName,
      classification: d.classification,
      validationStatus: d.validationStatus,
      reliabilityStatus: d.reliabilityStatus,
      lastVerifiedAt: d.updatedAt,
      dataOrigin: d.dataOrigin,
    }));
    return [...procSources, ...docSources];
  }

  getIntelligenceOverview(
    ctx: ActiveSessionContext,
    period: PeriodFilter = 'all'
  ): IntelligenceOverview {
    const baseDocs =
      ctx.role === 'superadmin' || ctx.role === 'decideur'
        ? this.documents
        : this.documents.filter((d) => d.ministryId === ctx.ministryId);

    const scopedDocs = baseDocs.filter((d) => isWithinPeriod(d.updatedAt, period));
    const scopedProcs = this.procedures.filter((p) =>
      isWithinPeriod(p.lastVerifiedAt, period)
    );
    const scopedReports = this.reports.filter((r) =>
      isWithinPeriod(r.createdAt, period)
    );
    const scopedAudit = this.auditLogs.filter((a) =>
      isWithinPeriod(a.timestamp, period)
    );
    const scopedUnanswered = this.unansweredQueries.filter((u) =>
      isWithinPeriod(u.timestamp, period)
    );

    const byMinistry = this.ministries.map((m) => {
      const mDocs = scopedDocs.filter((d) => d.ministryId === m.id);
      const publishedDocs = mDocs.filter((d) => d.validationStatus === 'publie').length;
      const pendingDocs = mDocs.filter(
        (d) => d.validationStatus === 'brouillon' || d.validationStatus === 'en_revision'
      ).length;
      const outdatedDocs = mDocs.filter((d) => d.reliabilityStatus === 'outdated').length;
      const coveragePct =
        mDocs.length > 0 ? Math.round((publishedDocs / mDocs.length) * 100) : 0;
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

    const byReliability = (
      ['official_verified', 'unverified_demo', 'outdated', 'unavailable'] as const
    ).map((status) => ({
      status,
      label: reliabilityLabels[status],
      count:
        scopedDocs.filter((d) => d.reliabilityStatus === status).length +
        scopedProcs.filter((p) => p.reliabilityStatus === status).length,
    }));

    const byClassification = (
      ['public', 'interne', 'confidentiel', 'acces_restreint'] as const
    ).map((level) => ({
      level,
      label: classLabels[level],
      count: scopedDocs.filter((d) => d.classification === level).length,
    }));

    const emptyCats = this.categories.filter(
      (cat) => !this.procedures.some((p) => p.categoryId === cat.id)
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
        issue:
          'Les coûts officiels vérifiés et références budgétaires ne sont pas encore rattachés aux fiches.',
        priority: 'haute' as const,
        ministryName: 'Transverse (tous ministères)',
      },
      ...(emptyCats.length > 0
        ? [
            {
              id: 'gap-cats-empty',
              category: 'Couverture sectorielle',
              issue: `${emptyCats.length} domaine(s) sans fiche détaillée : ${emptyCats
                .map((c) => c.label)
                .join(', ')}.`,
              priority: 'moyenne' as const,
              ministryName: 'Ministères sectoriels',
            },
          ]
        : []),
      {
        id: 'gap-lang-nat',
        category: 'Langues nationales',
        issue:
          'Glossaires officiels Haoussa, Zarma, Kanouri et Tamasheq en attente de validation linguistique.',
        priority: 'moyenne' as const,
        ministryName: 'Transverse (tous ministères)',
      },
    ];

    return {
      period,
      totals: {
        procedures: scopedProcs.length,
        documents: scopedDocs.length,
        publishedPublic: scopedDocs.filter(
          (d) => d.classification === 'public' && d.validationStatus === 'publie'
        ).length,
        pendingValidation: scopedDocs.filter(
          (d) => d.validationStatus === 'brouillon' || d.validationStatus === 'en_revision'
        ).length,
        outdatedItems:
          scopedDocs.filter((d) => d.reliabilityStatus === 'outdated').length +
          scopedProcs.filter((p) => p.reliabilityStatus === 'outdated').length,
        openReports: scopedReports.filter((r) => r.status !== 'resolu').length,
        confidentialProtected: scopedDocs.filter(
          (d) =>
            d.classification === 'confidentiel' || d.classification === 'acces_restreint'
        ).length,
        unansweredCount: scopedUnanswered.length,
      },
      byMinistry,
      byReliability,
      byClassification,
      unansweredQueries: scopedUnanswered,
      openReports: scopedReports.filter((r) => r.status !== 'resolu'),
      informationGaps,
      recentAudit: scopedAudit.slice(0, 12),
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
