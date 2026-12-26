import type { PaymentMethod, PaymentProviderConfig } from '../../src/types/domain.ts';

export const PAYMENT_PROVIDERS: {
  id: PaymentMethod;
  name: string;
  operator: string;
  channel: 'mobile_money' | 'carte' | 'tresor';
  envKeyName: string;
  webhookPath: string;
  settlementCycle: string;
}[] = [
  {
    id: 'airtel_money_demo',
    name: 'Airtel Money Niger',
    operator: 'Airtel Niger',
    channel: 'mobile_money',
    envKeyName: 'AIRTEL_MONEY_API_KEY',
    webhookPath: '/api/payments/webhook/airtel_money_demo',
    settlementCycle: 'J+1 ouvré',
  },
  {
    id: 'moov_money_demo',
    name: 'Moov Money (Flooz)',
    operator: 'Moov Africa Niger',
    channel: 'mobile_money',
    envKeyName: 'MOOV_MONEY_API_KEY',
    webhookPath: '/api/payments/webhook/moov_money_demo',
    settlementCycle: 'J+1 ouvré',
  },
  {
    id: 'zamani_cash_demo',
    name: 'Zamani Cash',
    operator: 'Zamani Telecom',
    channel: 'mobile_money',
    envKeyName: 'ZAMANI_CASH_API_KEY',
    webhookPath: '/api/payments/webhook/zamani_cash_demo',
    settlementCycle: 'J+1 ouvré',
  },
  {
    id: 'carte_bancaire_demo',
    name: 'Cartes Bancaires (GIM-UEMOA / Visa / Mastercard)',
    operator: 'Passerelle Interbancaire Régionale',
    channel: 'carte',
    envKeyName: 'GIM_UEMOA_MERCHANT_KEY',
    webhookPath: '/api/payments/webhook/carte_bancaire_demo',
    settlementCycle: 'J+2 ouvrés',
  },
  {
    id: 'tresor_quittance_demo',
    name: 'Trésor Public — Quittance électronique',
    operator: 'Direction Générale du Trésor',
    channel: 'tresor',
    envKeyName: 'TRESOR_PUBLIC_API_KEY',
    webhookPath: '/api/payments/webhook/tresor_quittance_demo',
    settlementCycle: 'Temps réel (compte Trésor)',
  },
];

export function getPaymentProvidersStatus(): PaymentProviderConfig[] {
  const webhookSecretConfigured = Boolean(process.env.PAYMENT_WEBHOOK_SECRET?.trim());
  return PAYMENT_PROVIDERS.map((p) => {
    const apiConfigured = Boolean(process.env[p.envKeyName]?.trim());
    return {
      id: p.id,
      name: p.name,
      operator: p.operator,
      channel: p.channel,
      status: apiConfigured && webhookSecretConfigured ? 'actif_production' : 'pret_integration',
      apiConfigured,
      webhookConfigured: webhookSecretConfigured,
      webhookPath: p.webhookPath,
      envKeyName: p.envKeyName,
      settlementCycle: p.settlementCycle,
    };
  });
}
