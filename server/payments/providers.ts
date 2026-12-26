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
    id: 'mynita',
    name: 'MyNita',
    operator: 'NITA Transfert d’Argent Niger',
    channel: 'mobile_money',
    envKeyName: 'MYNITA_API_KEY',
    webhookPath: '/api/payments/webhook/mynita',
    settlementCycle: 'J+1 ouvré',
  },
  {
    id: 'amanata',
    name: 'AmanaTa',
    operator: 'Amana Transfert d’Argent Niger',
    channel: 'mobile_money',
    envKeyName: 'AMANATA_API_KEY',
    webhookPath: '/api/payments/webhook/amanata',
    settlementCycle: 'J+1 ouvré',
  },
  {
    id: 'carte_bancaire',
    name: 'Carte Bancaire (GIM-UEMOA / Visa / Mastercard)',
    operator: 'Passerelle Interbancaire Régionale',
    channel: 'carte',
    envKeyName: 'GIM_UEMOA_MERCHANT_KEY',
    webhookPath: '/api/payments/webhook/carte_bancaire',
    settlementCycle: 'J+2 ouvrés',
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
