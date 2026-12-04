import assert from 'node:assert';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { simulate, DEFAULT_ANNUAL_RATE_PCT } = require('./engine.js');

// Scénario par défaut identique au classeur Excel "Simulateur crédit agricole saba.xlsx"
const defaultSeasonality = Array(73).fill('L');
const res = simulate({
  montant: 4000,
  annualRatePct: DEFAULT_ANNUAL_RATE_PCT,
  moisDecaissement: '2026-12',
  typeEcheancier: 'Flexible',
  echeanceM: 150,
  echeanceL: 270,
  echeanceH: 2500,
  seasonality: defaultSeasonality
});

assert.strictEqual(res.summary.dureeCalculee, 18, 'K4 Durée calculée doit être 18');
assert(Math.abs(res.summary.classicPMT - 268.217981236982) < 1e-6, 'K5 PMT classique');
assert(Math.abs(res.totals.classicCapital - 4000) < 1e-6, 'E86 Total capital classique');
assert(Math.abs(res.totals.classicInterest - 827.9236622656548) < 1e-6, 'F86 Total intérêts classique');
assert(Math.abs(res.totals.classicInstallment - 4827.92366226569) < 1e-6, 'G86 Total échéances classique');
assert(Math.abs(res.totals.flexCapital - 4000) < 1e-6, 'I86 Total capital flexible');
assert(Math.abs(res.totals.flexInterest - 821.6394764133121) < 1e-6, 'J86 Total intérêts flexible');
assert(Math.abs(res.totals.flexInstallment - 4821.639476413312) < 1e-6, 'K86 Total échéances flexible');
assert.strictEqual(res.summary.isCapitalFullyRepaid, true);
assert.strictEqual(res.summary.alertMessage, '');

// Vérifier ligne 18 (index 17)
const r18 = res.rows[17];
assert.strictEqual(r18.dateLabel, 'juin-28');
assert(Math.abs(r18.flexEncours - 226.96401764972808) < 1e-6);
assert(Math.abs(r18.flexCapital - 226.96401764972734) < 1e-6);
assert(Math.abs(r18.flexInterest - 4.675458763584398) < 1e-6);
assert(Math.abs(r18.flexInstallment - 231.63947641331174) < 1e-6);

// Vérifier scénario avec saisonnalité mixte (M, L, H) — récolte agricole
const harvestSeasonality = Array.from({ length: 73 }, (_, idx) => {
  const m = (idx % 12) + 1;
  if (m === 6 || m === 7) return 'H'; // Mois de récolte (juin, juil)
  if (m === 1 || m === 2) return 'M'; // Mois creux
  return 'L';
});
const resHarvest = simulate({
  montant: 10000,
  annualRatePct: DEFAULT_ANNUAL_RATE_PCT,
  moisDecaissement: '2026-12',
  typeEcheancier: 'Flexible',
  echeanceM: 150,
  echeanceL: 350,
  echeanceH: 2500,
  seasonality: harvestSeasonality
});
assert.strictEqual(resHarvest.summary.isCapitalFullyRepaid, true);
assert(resHarvest.summary.dureeCalculee < 30);

// Vérifier alerte si échéances trop faibles (non-remboursement sur 73 mois)
const resInsufficient = simulate({
  montant: 10000,
  annualRatePct: DEFAULT_ANNUAL_RATE_PCT,
  moisDecaissement: '2026-12',
  typeEcheancier: 'Flexible',
  echeanceM: 50,
  echeanceL: 50,
  echeanceH: 50,
  seasonality: defaultSeasonality
});
assert.strictEqual(resInsufficient.summary.isCapitalFullyRepaid, false);
assert.strictEqual(
  resInsufficient.summary.alertMessage,
  "Plan d'amortissement ne permettant pas de rembourser la totalité du capital engagé"
);

// Vérifier cas limite: mois 1 avec échéance H supérieure au montant
const resOneShot = simulate({
  montant: 1000,
  annualRatePct: DEFAULT_ANNUAL_RATE_PCT,
  moisDecaissement: '2026-12',
  typeEcheancier: 'Flexible',
  echeanceM: 150,
  echeanceL: 270,
  echeanceH: 2500,
  seasonality: Array(73).fill('H')
});
assert.strictEqual(resOneShot.summary.dureeCalculee, 1);
assert(Math.abs(resOneShot.totals.flexCapital - 1000) < 1e-6);
assert(Math.abs(resOneShot.rows[0].flexInterest - 20.6) < 1e-6);

console.log('ALL ENGINE TESTS PASSED!');
