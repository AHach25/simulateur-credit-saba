/**
 * Moteur de calcul financier — Simulateur Crédit Agricole Saba
 * Reproduit fidèlement les formules de la feuille "Echéancier" du classeur Excel.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SabaFinance = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_MONTHS = 73; // Lignes 13 à 85 dans Excel
  const DEFAULT_ANNUAL_RATE_PCT = 24.72; // =24.72/12/100 => 2.06% mensuel
  const EPSILON = 1e-6;

  /**
   * Ajoute `months` mois à une date YYYY-MM (équivalent Excel EDATE).
   * Retourne { year, month, label, iso }.
   */
  function addMonths(yearMonth, offset) {
    const [yStr, mStr] = String(yearMonth).split('-');
    const baseYear = parseInt(yStr, 10) || 2026;
    const baseMonth = parseInt(mStr, 10) || 12; // 1..12
    const totalMonths = (baseYear * 12 + (baseMonth - 1)) + offset;
    const year = Math.floor(totalMonths / 12);
    const month = (totalMonths % 12) + 1;
    const monthNames = [
      'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
      'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'
    ];
    const yy = String(year).slice(-2);
    return {
      year,
      month,
      iso: `${year}-${String(month).padStart(2, '0')}`,
      label: `${monthNames[month - 1]}-${yy}`
    };
  }

  /**
   * Calcule la mensualité constante (équivalent Excel -PMT(rate, nper, pv, 0, 0)).
   */
  function calcPMT(monthlyRate, periods, principal) {
    if (periods <= 0 || principal <= 0) return 0;
    if (Math.abs(monthlyRate) < 1e-12) {
      return principal / periods;
    }
    const factor = Math.pow(1 + monthlyRate, periods);
    return principal * (factor * monthlyRate) / (factor - 1);
  }

  /**
   * Retourne l'échéance cible selon le code saisonnalité (M, L, H).
   */
  function getSeasonalInstallment(code, echeanceM, echeanceL, echeanceH) {
    if (code === 'M') return echeanceM;
    if (code === 'L') return echeanceL;
    if (code === 'H') return echeanceH;
    return 0;
  }

  /**
   * Simule l'échéancier complet (Flexible + Classique + Détails L-O + KPIs).
   * @param {Object} params
   * @param {number} params.montant - Montant du crédit (E6)
   * @param {number} params.annualRatePct - Taux annuel en % (défaut 24.72 -> E7 = 2.06%)
   * @param {string} params.moisDecaissement - Format 'YYYY-MM' (E8)
   * @param {'Flexible'|'Classique'} params.typeEcheancier - Type choisi (E9)
   * @param {number} params.echeanceM - Échéance Moyenne (K6)
   * @param {number} params.echeanceL - Échéance Basse (K7)
   * @param {number} params.echeanceH - Échéance Haute (K8)
   * @param {Array<'M'|'L'|'H'>} params.seasonality - Tableau de longueur <= 73 (B13:B85)
   */
  function simulate(params) {
    const montant = Math.max(0, Number(params.montant) || 0);
    const annualRatePct = Number.isFinite(Number(params.annualRatePct))
      ? Math.max(0, Number(params.annualRatePct))
      : DEFAULT_ANNUAL_RATE_PCT;
    const monthlyRate = annualRatePct / 12 / 100; // E7
    const moisDecaissement = params.moisDecaissement || '2026-12';
    const typeEcheancier = params.typeEcheancier === 'Classique' ? 'Classique' : 'Flexible';
    const echeanceM = Math.max(0, Number(params.echeanceM) || 0);
    const echeanceL = Math.max(0, Number(params.echeanceL) || 0);
    const echeanceH = Math.max(0, Number(params.echeanceH) || 0);

    const rawSeasonality = Array.isArray(params.seasonality) ? params.seasonality : [];
    const seasonality = [];
    for (let i = 0; i < MAX_MONTHS; i++) {
      const code = rawSeasonality[i];
      seasonality.push(code === 'M' || code === 'L' || code === 'H' ? code : 'L');
    }

    // 1. Calcul des détails internes (L, M, N, O) et de l'échéancier flexible (H, I, J, K)
    const flexRows = [];
    let calcOutstanding = montant; // L
    let flexEncours = montant;     // H
    let sumFlexCapital = 0;        // SUM(I)
    let sumCalcPrincipal = 0;      // SUM(M)
    let flexFullyPaid = montant === 0;
    let capitalShortfall = false;

    for (let i = 0; i < MAX_MONTHS; i++) {
      const monthNum = i + 1; // C13:C85
      const dateInfo = addMonths(moisDecaissement, monthNum); // A13:A85
      const code = seasonality[i];

      // O: Installment calculation
      const targetInstallment = getSeasonalInstallment(code, echeanceM, echeanceL, echeanceH);

      // L: Outstanding calculation
      if (i === 0) {
        calcOutstanding = montant;
      } else {
        const prev = flexRows[i - 1];
        const nextL = prev.calcOutstanding - prev.calcPrincipal;
        calcOutstanding = nextL <= 0 ? 0 : nextL;
      }

      // N: Interest calculation
      const calcInterest = calcOutstanding === 0 ? 0 : calcOutstanding * monthlyRate;

      // M: Principal calculation
      const calcPrincipal = calcInterest === 0 ? 0 : targetInstallment - calcInterest;

      // H: Flexible Encours
      if (i === 0) {
        flexEncours = montant;
      } else {
        const prev = flexRows[i - 1];
        flexEncours = prev.flexEncours - prev.flexCapital;
        if (Math.abs(flexEncours) < 1e-9) flexEncours = 0;
      }

      // I: Flexible Capital
      let flexCapital = 0;
      if (i === 0) {
        // Note: dans Excel I13 = M13. On borne à montant si jamais l'échéance M1 dépasse montant + intérêts.
        flexCapital = Math.min(calcPrincipal, montant);
      } else {
        if (Math.abs(sumFlexCapital - montant) < 1e-7 || sumFlexCapital >= montant) {
          flexCapital = 0;
        } else {
          const remainingByM = montant - sumCalcPrincipal;
          flexCapital = remainingByM >= calcPrincipal ? calcPrincipal : remainingByM;
        }
      }

      // J: Flexible Intérêts
      const flexInterest = flexEncours === 0 ? 0 : flexEncours * monthlyRate;

      // K: Flexible Échéance
      const flexInstallment = flexCapital + flexInterest;

      sumFlexCapital += flexCapital;
      sumCalcPrincipal += calcPrincipal;

      if (Math.abs(sumFlexCapital - montant) < 1e-6 && montant > 0) {
        flexFullyPaid = true;
      }

      // Détecte si l'échéance est inférieure aux intérêts (amortissement négatif)
      if (!flexFullyPaid && flexEncours > EPSILON && calcPrincipal < -EPSILON) {
        capitalShortfall = true;
      }

      flexRows.push({
        monthNum,
        dateIso: dateInfo.iso,
        dateLabel: dateInfo.label,
        seasonCode: code,
        // Détails L-O
        calcOutstanding,
        calcPrincipal,
        calcInterest,
        targetInstallment,
        // Flexible H-K
        flexEncours,
        flexCapital,
        flexInterest,
        flexInstallment
      });
    }

    // K4: Durée calculée = COUNTIF(K13:K85, ">1")
    const dureeCalculee = flexRows.filter(r => r.flexInstallment > 1).length;

    // Dernier mois actif (utile si des échéances <= 1 ou 0 existent en différé)
    let lastActiveMonth = 0;
    for (let i = flexRows.length - 1; i >= 0; i--) {
      if (flexRows[i].flexInstallment > 0.01 || Math.abs(flexRows[i].flexCapital) > 0.01) {
        lastActiveMonth = i + 1;
        break;
      }
    }

    // K5: Échéance classique constante = -PMT(E7, K4, E6, , 0)
    const classicPMT = calcPMT(monthlyRate, dureeCalculee, montant);

    // 2. Calcul de l'échéancier classique (D, E, F, G)
    const rows = [];
    let classicEncours = montant;

    for (let i = 0; i < MAX_MONTHS; i++) {
      const f = flexRows[i];
      if (i === 0) {
        classicEncours = montant;
      } else {
        const prev = rows[i - 1];
        classicEncours = prev.classicEncours - prev.classicCapital;
        if (Math.abs(classicEncours) < 1e-9) classicEncours = 0;
      }

      const isActiveClassic = f.monthNum <= dureeCalculee && dureeCalculee > 0;
      const classicInstallment = isActiveClassic ? classicPMT : 0;
      const classicInterest = isActiveClassic ? classicEncours * monthlyRate : 0;
      const classicCapital = isActiveClassic ? classicInstallment - classicInterest : 0;

      rows.push({
        ...f,
        classicEncours,
        classicCapital,
        classicInterest,
        classicInstallment
      });
    }

    // Totaux (ligne 86)
    const totals = rows.reduce((acc, r) => {
      acc.classicCapital += r.classicCapital;
      acc.classicInterest += r.classicInterest;
      acc.classicInstallment += r.classicInstallment;
      acc.flexCapital += r.flexCapital;
      acc.flexInterest += r.flexInterest;
      acc.flexInstallment += r.flexInstallment;
      acc.calcPrincipal += r.calcPrincipal;
      acc.calcInterest += r.calcInterest;
      acc.targetInstallment += r.targetInstallment;
      return acc;
    }, {
      classicCapital: 0,
      classicInterest: 0,
      classicInstallment: 0,
      flexCapital: 0,
      flexInterest: 0,
      flexInstallment: 0,
      calcPrincipal: 0,
      calcInterest: 0,
      targetInstallment: 0
    });

    // G10: Alerte si le capital total remboursé != montant engagé
    const isCapitalFullyRepaid = montant === 0 || Math.abs(totals.flexCapital - montant) < 0.01;
    const alertMessage = !isCapitalFullyRepaid
      ? "Plan d'amortissement ne permettant pas de rembourser la totalité du capital engagé"
      : '';

    // H5:H8: Différence Vs Normal (par rapport à K6 = Échéance Moyenne)
    const diffVsNormal = (val) => (val === 0 || echeanceM === 0 ? 0 : (val - echeanceM) / echeanceM);

    const lastFlexRow = rows.find(r => r.monthNum === (lastActiveMonth || dureeCalculee));
    const interestDelta = totals.flexInterest - totals.classicInterest;

    return {
      inputs: {
        montant,
        annualRatePct,
        monthlyRate,
        moisDecaissement,
        typeEcheancier,
        echeanceM,
        echeanceL,
        echeanceH,
        seasonality
      },
      summary: {
        dureeCalculee,
        lastActiveMonth,
        classicPMT,
        diffClassiqueVsNormal: diffVsNormal(classicPMT),
        diffMVsNormal: diffVsNormal(echeanceM),
        diffLVsNormal: diffVsNormal(echeanceL),
        diffHVsNormal: diffVsNormal(echeanceH),
        isCapitalFullyRepaid,
        hasNegativeAmortization: capitalShortfall,
        alertMessage,
        endDateLabel: lastFlexRow ? lastFlexRow.dateLabel : '-',
        interestDelta,
        remainingAfter73: Math.max(0, montant - totals.flexCapital)
      },
      totals,
      rows
    };
  }

  return {
    MAX_MONTHS,
    DEFAULT_ANNUAL_RATE_PCT,
    addMonths,
    calcPMT,
    simulate
  };
}));
