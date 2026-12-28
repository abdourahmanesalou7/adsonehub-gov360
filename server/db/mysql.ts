import mysql from 'mysql2/promise';
import type {
  ApplicationPayment,
  ApplicationType,
  AuditEntry,
  CitizenApplication,
  Ministry,
  PlatformUser,
  Procedure,
  ServiceCategory,
} from '../../src/types/domain.ts';

export interface MysqlSyncSnapshot {
  ministries: Ministry[];
  categories: ServiceCategory[];
  users: PlatformUser[];
  userCredentials: Record<string, string>;
  procedures: Procedure[];
  applicationTypes: ApplicationType[];
  applications: CitizenApplication[];
  payments: ApplicationPayment[];
  auditLogs: AuditEntry[];
  aiSettings: {
    strictGrounding: boolean;
    requireHumanValidationForPublic: boolean;
    outdatedThresholdDays: number;
    activeModel: string;
    demoWatermarkEnabled: boolean;
  };
}

export interface MysqlBridgeStatus {
  driver: 'mysql' | 'json';
  mysqlConfigured: boolean;
  mysqlConnected: boolean;
  host?: string;
  port?: number;
  database?: string;
  tableCount?: number;
  lastSyncedAt?: string;
  lastError?: string;
}

let pool: mysql.Pool | null = null;
let status: MysqlBridgeStatus = {
  driver: 'json',
  mysqlConfigured: false,
  mysqlConnected: false,
};
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncing = false;
let pendingSnapshot: MysqlSyncSnapshot | null = null;

function isMysqlEnabled(): boolean {
  const driver = (process.env.DB_DRIVER || '').trim().toLowerCase();
  if (driver === 'json') return false;
  if (driver === 'mysql') return true;
  return Boolean(process.env.MYSQL_HOST?.trim());
}

function toMysqlDateTime(value?: string): string {
  const fallback = new Date().toISOString().slice(0, 19).replace('T', ' ');
  if (!value) return fallback;
  const cleaned = value.trim().replace('T', ' ').slice(0, 19);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(cleaned)) return cleaned;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(cleaned)) return `${cleaned}:00`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return `${cleaned} 00:00:00`;
  return fallback;
}

function toMysqlDate(value?: string): string {
  const fallback = new Date().toISOString().slice(0, 10);
  if (!value) return fallback;
  const d = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : fallback;
}

export function getMysqlStatus(): MysqlBridgeStatus {
  return { ...status };
}

export async function initMysqlBridge(
  getSnapshot: () => MysqlSyncSnapshot
): Promise<MysqlBridgeStatus> {
  if (!isMysqlEnabled()) {
    status = {
      driver: 'json',
      mysqlConfigured: false,
      mysqlConnected: false,
    };
    return getMysqlStatus();
  }

  const host = (process.env.MYSQL_HOST || '127.0.0.1').trim();
  const port = Number(process.env.MYSQL_PORT || '3306') || 3306;
  const user = (process.env.MYSQL_USER || 'root').trim();
  const password = process.env.MYSQL_PASSWORD ?? '';
  const database = (process.env.MYSQL_DATABASE || 'ads_gov360').trim();

  status = {
    driver: 'json',
    mysqlConfigured: true,
    mysqlConnected: false,
    host,
    port,
    database,
  };

  try {
    pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 6,
      charset: 'utf8mb4',
      connectTimeout: 4000,
    });

    const [rows] = await pool.execute(
      'SELECT COUNT(*) AS nb_tables FROM information_schema.tables WHERE table_schema = ?',
      [database]
    );
    const tableCount = Number((rows as { nb_tables: number }[])[0]?.nb_tables || 0);

    status = {
      driver: 'mysql',
      mysqlConfigured: true,
      mysqlConnected: true,
      host,
      port,
      database,
      tableCount,
    };

    console.log(
      `[ADS GOV360] Base MySQL connectée (${host}:${port}/${database} · ${tableCount} tables)`
    );

    if (tableCount > 0) {
      await syncSnapshotToMysql(getSnapshot());
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Connexion MySQL impossible';
    pool = null;
    status = {
      driver: 'json',
      mysqlConfigured: true,
      mysqlConnected: false,
      host,
      port,
      database,
      lastError: msg,
    };
    console.warn(
      `[ADS GOV360] MySQL indisponible (${host}:${port}/${database}) — mode secours JSON actif : ${msg}`
    );
  }

  return getMysqlStatus();
}

export function scheduleMysqlSync(snapshot: MysqlSyncSnapshot): void {
  if (!pool || !status.mysqlConnected) return;
  pendingSnapshot = snapshot;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    void flushPendingMysqlSync();
  }, 250);
}

async function flushPendingMysqlSync(): Promise<void> {
  if (syncing || !pendingSnapshot || !pool) return;
  const snap = pendingSnapshot;
  pendingSnapshot = null;
  syncing = true;
  try {
    await syncSnapshotToMysql(snap);
  } catch (err) {
    status.lastError = err instanceof Error ? err.message : 'Erreur de synchronisation MySQL';
  } finally {
    syncing = false;
    if (pendingSnapshot) {
      void flushPendingMysqlSync();
    }
  }
}

async function syncSnapshotToMysql(snap: MysqlSyncSnapshot): Promise<void> {
  if (!pool) return;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Ministries
    for (const m of snap.ministries) {
      await conn.execute(
        `INSERT INTO ministries
          (id, code, name, acronym, sector, description, address, contact, website, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          code = VALUES(code),
          name = VALUES(name),
          acronym = VALUES(acronym),
          sector = VALUES(sector),
          description = VALUES(description),
          address = VALUES(address),
          contact = VALUES(contact),
          website = VALUES(website),
          data_origin = VALUES(data_origin)`,
        [
          m.id,
          m.code,
          m.name,
          m.acronym,
          m.sector,
          m.description,
          m.address,
          m.contact,
          m.website,
          m.dataOrigin === 'official_verified' ? 'official_verified' : 'demo',
        ]
      );
    }

    // 2. Service categories
    for (let i = 0; i < snap.categories.length; i++) {
      const c = snap.categories[i];
      await conn.execute(
        `INSERT INTO service_categories (id, slug, label, description, sort_order)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          slug = VALUES(slug),
          label = VALUES(label),
          description = VALUES(description),
          sort_order = VALUES(sort_order)`,
        [c.id, c.slug, c.label, c.description, i + 1]
      );
    }

    // 3. Users (with salted password hash kept strictly server-side)
    const validMinIds = new Set(snap.ministries.map((m) => m.id));
    for (const u of snap.users) {
      const isGlobal = u.ministryId === 'all' || !validMinIds.has(u.ministryId);
      const ministryId = isGlobal ? null : u.ministryId;
      const hash = snap.userCredentials[u.id] || null;
      await conn.execute(
        `INSERT INTO users
          (id, full_name, email, password_hash, role, ministry_id, is_global_scope, active, last_active_at, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          full_name = VALUES(full_name),
          password_hash = COALESCE(VALUES(password_hash), password_hash),
          role = VALUES(role),
          ministry_id = VALUES(ministry_id),
          is_global_scope = VALUES(is_global_scope),
          active = VALUES(active),
          last_active_at = VALUES(last_active_at)`,
        [
          u.id,
          u.fullName,
          u.email,
          hash,
          u.role,
          ministryId,
          isGlobal ? 1 : 0,
          u.active ? 1 : 0,
          toMysqlDateTime(u.lastActiveAt),
          'demo',
        ]
      );
    }

    // 4. Procedures
    for (const p of snap.procedures) {
      if (!validMinIds.has(p.ministryId)) continue;
      await conn.execute(
        `INSERT INTO procedures
          (id, code, title, category_id, ministry_id, summary, eligibility_json, required_docs_json, steps_json,
           cost_label, delay_label, address, contact, official_links, document_refs, tags_json,
           reliability_status, data_origin, last_verified_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          title = VALUES(title),
          ministry_id = VALUES(ministry_id),
          summary = VALUES(summary),
          eligibility_json = VALUES(eligibility_json),
          required_docs_json = VALUES(required_docs_json),
          steps_json = VALUES(steps_json),
          cost_label = VALUES(cost_label),
          delay_label = VALUES(delay_label),
          address = VALUES(address),
          contact = VALUES(contact),
          reliability_status = VALUES(reliability_status),
          last_verified_at = VALUES(last_verified_at)`,
        [
          p.id,
          p.code,
          p.title,
          p.categoryId,
          p.ministryId,
          p.summary,
          JSON.stringify(p.eligibility),
          JSON.stringify(p.requiredDocuments),
          JSON.stringify(p.steps),
          p.costLabel,
          p.delayLabel,
          p.address,
          p.contact,
          JSON.stringify(p.officialLinks || []),
          JSON.stringify(p.documentRefs || []),
          JSON.stringify(p.tags || []),
          p.reliabilityStatus,
          p.dataOrigin === 'official_verified' ? 'official_verified' : 'demo',
          toMysqlDate(p.lastVerifiedAt),
        ]
      );
    }

    // 5. Application types
    const validTypeIds = new Set<string>();
    for (const t of snap.applicationTypes) {
      if (!validMinIds.has(t.ministryId)) continue;
      validTypeIds.add(t.id);
      await conn.execute(
        `INSERT INTO application_types
          (id, code, category_id, ministry_id, title, short_title, description,
           fee_amount_xof, fee_disclaimer, indicative_delay_label,
           eligibility_summary, required_docs_json, pickup_location, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          ministry_id = VALUES(ministry_id),
          title = VALUES(title),
          short_title = VALUES(short_title),
          description = VALUES(description),
          fee_amount_xof = VALUES(fee_amount_xof),
          pickup_location = VALUES(pickup_location),
          required_docs_json = VALUES(required_docs_json)`,
        [
          t.id,
          t.code,
          t.categoryId,
          t.ministryId,
          t.title,
          t.shortTitle,
          t.description,
          t.demoFeeAmountXof,
          t.feeDisclaimer,
          t.indicativeDelayLabel,
          JSON.stringify(t.eligibilitySummary),
          JSON.stringify(t.requiredDocs),
          t.pickupLocation,
          'demo',
        ]
      );
    }

    // 6. Applications
    for (const a of snap.applications) {
      if (!validMinIds.has(a.ministryId) || !validTypeIds.has(a.typeId)) continue;
      await conn.execute(
        `INSERT INTO applications
          (id, reference_code, type_id, ministry_id, status,
           applicant_full_name, applicant_birth_date, applicant_birth_place, applicant_nationality,
           applicant_email, applicant_phone, applicant_address, applicant_id_number,
           criteria_answers_json, fee_amount_xof, currency,
           complement_request_note, citizen_complement_response, decision_note,
           data_origin, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          ministry_id = VALUES(ministry_id),
          status = VALUES(status),
          criteria_answers_json = VALUES(criteria_answers_json),
          complement_request_note = VALUES(complement_request_note),
          citizen_complement_response = VALUES(citizen_complement_response),
          decision_note = VALUES(decision_note),
          updated_at = VALUES(updated_at)`,
        [
          a.id,
          a.referenceCode,
          a.typeId,
          a.ministryId,
          a.status,
          a.applicant.fullName,
          toMysqlDate(a.applicant.birthDate),
          a.applicant.birthPlace,
          a.applicant.nationality,
          a.applicant.email,
          a.applicant.phone,
          a.applicant.address,
          a.applicant.idNumber,
          JSON.stringify(a.criteriaAnswers || {}),
          a.feeAmountXof,
          a.currency || 'XOF',
          a.complementRequestNote || null,
          a.citizenComplementResponse || null,
          a.decisionNote || null,
          'demo',
          toMysqlDateTime(a.createdAt),
          toMysqlDateTime(a.updatedAt),
        ]
      );
    }

    // 7. Payments (only MyNita / AmanaTa / Carte Bancaire)
    const validAppIds = new Set(snap.applications.map((a) => a.id));
    for (const p of snap.payments) {
      if (!validAppIds.has(p.applicationId)) continue;
      if (p.method !== 'mynita' && p.method !== 'amanata' && p.method !== 'carte_bancaire') {
        continue;
      }
      await conn.execute(
        `INSERT INTO payments
          (id, receipt_number, application_id, reference_code, amount_xof, currency,
           method, payer_masked_ref, status, idempotency_key, provider_transaction_id,
           is_demo_transaction, note, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          status = VALUES(status),
          provider_transaction_id = COALESCE(VALUES(provider_transaction_id), provider_transaction_id),
          note = VALUES(note)`,
        [
          p.id,
          p.receiptNumber,
          p.applicationId,
          p.referenceCode,
          p.amountXof,
          p.currency || 'XOF',
          p.method,
          p.payerPhoneOrCardLast4,
          p.status,
          p.idempotencyKey,
          p.gatewayRef || null,
          p.isDemoTransaction ? 1 : 0,
          p.note.slice(0, 250),
          toMysqlDateTime(p.paidAt),
        ]
      );
    }

    // 8. Audit logs (latest 100 entries)
    for (const log of snap.auditLogs.slice(0, 100)) {
      await conn.execute(
        `INSERT IGNORE INTO audit_logs
          (id, occurred_at, actor_name, actor_role, ministry_id, action, target, classification, outcome)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          log.id,
          toMysqlDateTime(log.timestamp),
          log.actorName,
          log.actorRole,
          log.ministryId || 'all',
          log.action.slice(0, 235),
          log.target.slice(0, 235),
          log.classification || null,
          log.outcome === 'refuse' ? 'refuse' : 'autorise',
        ]
      );
    }

    // 9. AI settings singleton
    await conn.execute(
      `INSERT INTO ai_settings
        (id, strict_grounding, require_human_validation_public, outdated_threshold_days, active_model, demo_watermark_enabled)
       VALUES (1, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        strict_grounding = VALUES(strict_grounding),
        require_human_validation_public = VALUES(require_human_validation_public),
        outdated_threshold_days = VALUES(outdated_threshold_days),
        active_model = VALUES(active_model),
        demo_watermark_enabled = VALUES(demo_watermark_enabled)`,
      [
        snap.aiSettings.strictGrounding ? 1 : 0,
        snap.aiSettings.requireHumanValidationForPublic ? 1 : 0,
        snap.aiSettings.outdatedThresholdDays,
        snap.aiSettings.activeModel,
        snap.aiSettings.demoWatermarkEnabled ? 1 : 0,
      ]
    );

    await conn.commit();
    status.lastSyncedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    status.lastError = undefined;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
