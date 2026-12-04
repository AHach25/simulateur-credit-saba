(function () {
  'use strict';

  const { MAX_MONTHS, DEFAULT_ANNUAL_RATE_PCT, addMonths, simulate } = window.SabaFinance;
  const STORAGE_KEY = 'saba_credit_sim_v1';

  const MONTH_LABELS = [
    'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
    'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'
  ];

  function createExcelDefaults() {
    return {
      montant: 4000,
      annualRatePct: DEFAULT_ANNUAL_RATE_PCT,
      customRateEnabled: false,
      moisDecaissement: '2026-12',
      typeEcheancier: 'Flexible',
      echeanceM: 150,
      echeanceL: 270,
      echeanceH: 2500,
      seasonality: Array(MAX_MONTHS).fill('L'),
      annualCycle: Array(12).fill('L'),
      clientName: '',
      clientActivity: '',
      viewMode: 'both',
      showCalcDetails: false,
      showAll73: false
    };
  }

  let state = loadState();
  let lastResult = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createExcelDefaults();
      const parsed = JSON.parse(raw);
      const defaults = createExcelDefaults();
      return {
        ...defaults,
        ...parsed,
        seasonality: Array.isArray(parsed.seasonality) && parsed.seasonality.length === MAX_MONTHS
          ? parsed.seasonality
          : defaults.seasonality,
        annualCycle: Array.isArray(parsed.annualCycle) && parsed.annualCycle.length === 12
          ? parsed.annualCycle
          : defaults.annualCycle
      };
    } catch {
      return createExcelDefaults();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  // DOM References
  const els = {
    inputMontant: document.getElementById('inputMontant'),
    inputDecaissementMonth: document.getElementById('inputDecaissementMonth'),
    inputDecaissementYear: document.getElementById('inputDecaissementYear'),
    btnPrevMonth: document.getElementById('btnPrevMonth'),
    btnNextMonth: document.getElementById('btnNextMonth'),
    inputType: document.getElementById('inputType'),
    toggleCustomRate: document.getElementById('toggleCustomRate'),
    inputAnnualRate: document.getElementById('inputAnnualRate'),
    rateInputWrap: document.getElementById('rateInputWrap'),
    displayMonthlyRate: document.getElementById('displayMonthlyRate'),
    inputEcheanceM: document.getElementById('inputEcheanceM'),
    inputEcheanceL: document.getElementById('inputEcheanceL'),
    inputEcheanceH: document.getElementById('inputEcheanceH'),
    valClassicPmt: document.getElementById('valClassicPmt'),
    diffClassic: document.getElementById('diffClassic'),
    diffM: document.getElementById('diffM'),
    diffL: document.getElementById('diffL'),
    diffH: document.getElementById('diffH'),
    btnCopyClassicToM: document.getElementById('btnCopyClassicToM'),
    annualCycleGrid: document.getElementById('annualCycleGrid'),
    btnApplyCycle: document.getElementById('btnApplyCycle'),
    inputClientName: document.getElementById('inputClientName'),
    inputClientActivity: document.getElementById('inputClientActivity'),
    alertBanner: document.getElementById('alertBanner'),
    alertText: document.getElementById('alertText'),
    kpiDuree: document.getElementById('kpiDuree'),
    kpiEndDate: document.getElementById('kpiEndDate'),
    kpiClassicPmt: document.getElementById('kpiClassicPmt'),
    kpiClassicTotal: document.getElementById('kpiClassicTotal'),
    kpiFlexInterest: document.getElementById('kpiFlexInterest'),
    kpiInterestDiff: document.getElementById('kpiInterestDiff'),
    kpiFlexCapital: document.getElementById('kpiFlexCapital'),
    kpiStatusText: document.getElementById('kpiStatusText'),
    kpiStatusCard: document.getElementById('kpiStatusCard'),
    chartContainer: document.getElementById('chartContainer'),
    scheduleHead: document.getElementById('scheduleHead'),
    scheduleBody: document.getElementById('scheduleBody'),
    scheduleFoot: document.getElementById('scheduleFoot'),
    toggleCalcDetails: document.getElementById('toggleCalcDetails'),
    toggleAll73: document.getElementById('toggleAll73'),
    btnResetExcel: document.getElementById('btnResetExcel'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    btnPrint: document.getElementById('btnPrint'),
    printMetaLine: document.getElementById('printMetaLine'),
    printClientInfo: document.getElementById('printClientInfo')
  };

  // Formatters
  const fmtNum = (n, decimals = 2) => {
    const val = Math.abs(n) < 1e-9 ? 0 : n;
    return val.toLocaleString('fr-FR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  };

  const fmtPct = (ratio, decimals = 1, signed = false) => {
    const pct = ratio * 100;
    const prefix = signed && pct > 0.0001 ? '+' : '';
    return `${prefix}${pct.toLocaleString('fr-FR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })} %`;
  };

  function syncInputsFromState() {
    els.inputMontant.value = state.montant;
    const [decYear, decMonth] = String(state.moisDecaissement || '2026-12').split('-');
    els.inputDecaissementMonth.value = (decMonth || '12').padStart(2, '0');
    els.inputDecaissementYear.value = parseInt(decYear, 10) || 2026;
    els.inputType.value = state.typeEcheancier;
    els.toggleCustomRate.checked = Boolean(state.customRateEnabled);
    els.inputAnnualRate.disabled = !state.customRateEnabled;
    els.rateInputWrap.classList.toggle('input-yellow', Boolean(state.customRateEnabled));
    els.inputAnnualRate.value = state.annualRatePct;
    els.inputEcheanceM.value = state.echeanceM;
    els.inputEcheanceL.value = state.echeanceL;
    els.inputEcheanceH.value = state.echeanceH;
    els.inputClientName.value = state.clientName || '';
    els.inputClientActivity.value = state.clientActivity || '';
    els.toggleCalcDetails.checked = Boolean(state.showCalcDetails);
    els.toggleAll73.checked = Boolean(state.showAll73);

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === state.viewMode);
    });
  }

  function renderAnnualCycleGrid() {
    els.annualCycleGrid.innerHTML = '';
    state.annualCycle.forEach((code, idx) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cycle-cell';
      cell.title = `Cliquer pour changer la saisonnalité de ${MONTH_LABELS[idx]}`;
      cell.innerHTML = `
        <span class="cycle-month-name">${MONTH_LABELS[idx]}</span>
        <span class="season-pill season-${code}">${code}</span>
      `;
      cell.addEventListener('click', () => {
        const order = ['L', 'H', 'M'];
        const next = order[(order.indexOf(state.annualCycle[idx]) + 1) % order.length];
        state.annualCycle[idx] = next;
        saveState();
        renderAnnualCycleGrid();
      });
      els.annualCycleGrid.appendChild(cell);
    });
  }

  function updateAndRender() {
    saveState();
    const res = simulate(state);
    lastResult = res;

    // Rate display
    els.displayMonthlyRate.textContent = fmtPct(res.inputs.monthlyRate, 2, false);

    // Tiers summary
    els.valClassicPmt.textContent = fmtNum(res.summary.classicPMT);
    els.diffClassic.textContent = `${fmtPct(res.summary.diffClassiqueVsNormal, 1, true)} vs Normal`;
    els.diffM.textContent = `${fmtPct(res.summary.diffMVsNormal, 1, true)} vs Normal`;
    els.diffL.textContent = `${fmtPct(res.summary.diffLVsNormal, 1, true)} vs Normal`;
    els.diffH.textContent = `${fmtPct(res.summary.diffHVsNormal, 1, true)} vs Normal`;

    // Alert Banner (G10)
    if (!res.summary.isCapitalFullyRepaid) {
      els.alertBanner.classList.remove('hidden');
      els.alertText.textContent = `${res.summary.alertMessage} — Capital restant non remboursé après 73 mois : ${fmtNum(res.summary.remainingAfter73)}. Augmentez les échéances M/L/H ou ajustez la saisonnalité.`;
    } else if (res.summary.hasNegativeAmortization) {
      els.alertBanner.classList.remove('hidden');
      els.alertText.textContent = "Attention : sur au moins un mois, l'échéance saisie est inférieure aux intérêts dus (capitalisation des intérêts). Le prêt reste soldé dans les 73 mois.";
    } else {
      els.alertBanner.classList.add('hidden');
    }

    // KPI Cards
    els.kpiDuree.textContent = `${res.summary.dureeCalculee} mois`;
    els.kpiEndDate.textContent = `Dernière échéance : ${res.summary.endDateLabel}`;
    els.kpiClassicPmt.textContent = fmtNum(res.summary.classicPMT);
    els.kpiClassicTotal.textContent = `Total versé : ${fmtNum(res.totals.classicInstallment)}`;
    els.kpiFlexInterest.textContent = fmtNum(res.totals.flexInterest);

    const delta = res.summary.interestDelta;
    const deltaLabel = delta < -0.005
      ? `${fmtNum(delta)} (économie vs Classique)`
      : delta > 0.005
        ? `+${fmtNum(delta)} (surcoût vs Classique)`
        : 'Identique au Classique';
    els.kpiInterestDiff.textContent = deltaLabel;

    els.kpiFlexCapital.textContent = fmtNum(res.totals.flexCapital);
    if (res.summary.isCapitalFullyRepaid) {
      els.kpiStatusText.textContent = res.inputs.montant > 0 ? '100 % amorti' : 'Montant nul';
      els.kpiStatusCard.classList.add('kpi-ok');
      els.kpiStatusCard.classList.remove('kpi-danger');
    } else {
      const pctPaid = res.inputs.montant > 0 ? (res.totals.flexCapital / res.inputs.montant) : 0;
      els.kpiStatusText.textContent = `Partiel (${fmtPct(pctPaid, 1)})`;
      els.kpiStatusCard.classList.remove('kpi-ok');
      els.kpiStatusCard.classList.add('kpi-danger');
    }

    renderChart(res);
    renderTable(res);
    updatePrintHeader(res);
  }

  function renderChart(res) {
    const activeCount = Math.max(1, Math.min(MAX_MONTHS, res.summary.lastActiveMonth || res.summary.dureeCalculee || 12));
    const slice = res.rows.slice(0, activeCount);

    const width = 820;
    const height = 240;
    const padL = 56;
    const padR = 56;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxInstallment = Math.max(
      10,
      ...slice.map(r => Math.max(r.flexInstallment, r.classicInstallment))
    );
    const maxEncours = Math.max(10, res.inputs.montant, ...slice.map(r => r.flexEncours));

    const stepX = plotW / slice.length;
    const barW = Math.max(3, Math.min(18, stepX * 0.38));

    let gridLines = '';
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      const val = maxInstallment * (1 - i / 4);
      gridLines += `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e5ece8" stroke-dasharray="3 3" />`;
      gridLines += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#5a6d62">${Math.round(val)}</text>`;
    }

    let bars = '';
    let encoursPoints = '';
    let xLabels = '';
    const labelEvery = slice.length > 36 ? 6 : slice.length > 18 ? 3 : slice.length > 12 ? 2 : 1;

    slice.forEach((r, idx) => {
      const cx = padL + stepX * idx + stepX / 2;

      // Classic bar (slate)
      const hClassic = (r.classicInstallment / maxInstallment) * plotH;
      const yClassic = padT + plotH - hClassic;
      bars += `<rect x="${cx - barW - 1}" y="${yClassic}" width="${barW}" height="${Math.max(0, hClassic)}" rx="2" fill="#94a3b8" opacity="0.75">
        <title>${r.dateLabel} (Mois ${r.monthNum}) — Classique: ${fmtNum(r.classicInstallment)}</title>
      </rect>`;

      // Flexible bar (emerald)
      const hFlex = (r.flexInstallment / maxInstallment) * plotH;
      const yFlex = padT + plotH - hFlex;
      bars += `<rect x="${cx + 1}" y="${yFlex}" width="${barW}" height="${Math.max(0, hFlex)}" rx="2" fill="#0f6b47">
        <title>${r.dateLabel} (Mois ${r.monthNum}, ${r.seasonCode}) — Flexible: ${fmtNum(r.flexInstallment)} | Encours: ${fmtNum(r.flexEncours)}</title>
      </rect>`;

      // Encours point
      const yEnc = padT + plotH - (r.flexEncours / maxEncours) * plotH;
      encoursPoints += `${idx === 0 ? 'M' : 'L'}${cx.toFixed(1)},${yEnc.toFixed(1)} `;

      if (idx % labelEvery === 0 || idx === slice.length - 1) {
        xLabels += `<text x="${cx}" y="${height - 10}" text-anchor="middle" font-size="10" fill="#5a6d62">${r.dateLabel}</text>`;
      }
    });

    // Right axis labels for Encours
    const rightAxis = `
      <text x="${width - padR + 8}" y="${padT + 4}" font-size="10" fill="#b45309">${fmtNum(maxEncours, 0)}</text>
      <text x="${width - padR + 8}" y="${padT + plotH + 4}" font-size="10" fill="#b45309">0</text>
    `;

    els.chartContainer.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="Graphique comparatif des échéances et encours">
        ${gridLines}
        ${bars}
        <path d="${encoursPoints}" fill="none" stroke="#d97706" stroke-width="2.2" stroke-linejoin="round" />
        ${xLabels}
        ${rightAxis}
      </svg>
    `;
  }

  function renderTable(res) {
    const view = state.viewMode;
    const showClassic = view === 'both' || view === 'classic';
    const showFlex = view === 'both' || view === 'flexible';
    const showCalc = Boolean(state.showCalcDetails);

    // Header
    let groupRow = `<th colspan="3" class="grp-base">Calendrier &amp; Saisonnalité</th>`;
    let colRow = `
      <th class="left">Date</th>
      <th class="center">Sais. (B)</th>
      <th class="center">Mois</th>
    `;

    if (showClassic) {
      groupRow += `<th colspan="4" class="grp-classic">Échéancier Classique (D–G)</th>`;
      colRow += `
        <th>Encours</th>
        <th>Capital</th>
        <th>Intérêts</th>
        <th>Échéance</th>
      `;
    }
    if (showFlex) {
      groupRow += `<th colspan="4" class="grp-flex">Échéancier Flexible (H–K)</th>`;
      colRow += `
        <th>Encours</th>
        <th>Capital</th>
        <th>Intérêts</th>
        <th>Échéance</th>
      `;
    }
    if (showCalc) {
      groupRow += `<th colspan="4" class="grp-calc">Détails Calcul (L–O)</th>`;
      colRow += `
        <th>Outstanding</th>
        <th>Principal</th>
        <th>Interest</th>
        <th>Cible</th>
      `;
    }

    els.scheduleHead.innerHTML = `
      <tr class="group-row">${groupRow}</tr>
      <tr class="col-row">${colRow}</tr>
    `;

    // Visible rows
    const activeLimit = Math.max(res.summary.dureeCalculee, res.summary.lastActiveMonth, 1);
    const visibleRows = state.showAll73
      ? res.rows
      : res.rows.slice(0, Math.min(MAX_MONTHS, activeLimit + 1));

    const frag = document.createDocumentFragment();
    visibleRows.forEach((r) => {
      const tr = document.createElement('tr');
      const isInactive = r.monthNum > activeLimit;
      const isFinal = r.monthNum === activeLimit && res.summary.isCapitalFullyRepaid && res.inputs.montant > 0;
      if (isInactive) tr.classList.add('row-inactive');
      if (isFinal) tr.classList.add('row-final');

      // Seasonality select cell
      const tdDate = `<td class="left">${r.dateLabel}</td>`;
      const tdSeason = document.createElement('td');
      tdSeason.className = 'center';
      const sel = document.createElement('select');
      sel.className = `season-select season-${r.seasonCode}`;
      sel.setAttribute('aria-label', `Saisonnalité mois ${r.monthNum}`);
      ['M', 'L', 'H'].forEach(optVal => {
        const opt = document.createElement('option');
        opt.value = optVal;
        opt.textContent = optVal;
        if (optVal === r.seasonCode) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', (e) => {
        state.seasonality[r.monthNum - 1] = e.target.value;
        updateAndRender();
      });
      tdSeason.appendChild(sel);

      let htmlAfter = `<td class="center">${r.monthNum}</td>`;

      if (showClassic) {
        htmlAfter += `
          <td>${fmtNum(r.classicEncours)}</td>
          <td>${fmtNum(r.classicCapital)}</td>
          <td>${fmtNum(r.classicInterest)}</td>
          <td><strong>${fmtNum(r.classicInstallment)}</strong></td>
        `;
      }
      if (showFlex) {
        const capClass = r.flexCapital < -0.005 ? 'neg-val' : '';
        htmlAfter += `
          <td>${fmtNum(r.flexEncours)}</td>
          <td class="${capClass}">${fmtNum(r.flexCapital)}</td>
          <td>${fmtNum(r.flexInterest)}</td>
          <td><strong>${fmtNum(r.flexInstallment)}</strong></td>
        `;
      }
      if (showCalc) {
        const pClass = r.calcPrincipal < -0.005 ? 'neg-val' : '';
        htmlAfter += `
          <td>${fmtNum(r.calcOutstanding)}</td>
          <td class="${pClass}">${fmtNum(r.calcPrincipal)}</td>
          <td>${fmtNum(r.calcInterest)}</td>
          <td>${fmtNum(r.targetInstallment)}</td>
        `;
      }

      tr.innerHTML = tdDate;
      tr.appendChild(tdSeason);
      tr.insertAdjacentHTML('beforeend', htmlAfter);
      frag.appendChild(tr);
    });

    els.scheduleBody.innerHTML = '';
    els.scheduleBody.appendChild(frag);

    // Footer totals (Row 86)
    let footHtml = `<td class="left" colspan="3">TOTAL (${activeLimit} mois actifs)</td>`;
    if (showClassic) {
      footHtml += `
        <td>—</td>
        <td>${fmtNum(res.totals.classicCapital)}</td>
        <td>${fmtNum(res.totals.classicInterest)}</td>
        <td>${fmtNum(res.totals.classicInstallment)}</td>
      `;
    }
    if (showFlex) {
      footHtml += `
        <td>—</td>
        <td>${fmtNum(res.totals.flexCapital)}</td>
        <td>${fmtNum(res.totals.flexInterest)}</td>
        <td>${fmtNum(res.totals.flexInstallment)}</td>
      `;
    }
    if (showCalc) {
      footHtml += `
        <td>—</td>
        <td>${fmtNum(res.totals.calcPrincipal)}</td>
        <td>${fmtNum(res.totals.calcInterest)}</td>
        <td>${fmtNum(res.totals.targetInstallment)}</td>
      `;
    }
    els.scheduleFoot.innerHTML = `<tr>${footHtml}</tr>`;
  }

  function updatePrintHeader(res) {
    const today = new Date().toLocaleDateString('fr-FR');
    els.printMetaLine.textContent =
      `Édité le ${today} — Montant : ${fmtNum(res.inputs.montant)} | Taux annuel : ${fmtNum(res.inputs.annualRatePct, 2)} % | Type : ${res.inputs.typeEcheancier}`;
    const name = (state.clientName || '').trim();
    const act = (state.clientActivity || '').trim();
    els.printClientInfo.innerHTML = `
      ${name ? `<div><strong>Client :</strong> ${escapeHtml(name)}</div>` : ''}
      ${act ? `<div><strong>Activité :</strong> ${escapeHtml(act)}</div>` : ''}
    `;
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function exportCsv() {
    if (!lastResult) return;
    const res = lastResult;
    const lines = [];
    lines.push(['Simulateur Crédit Agricole Saba', `Type: ${res.inputs.typeEcheancier}`].join(';'));
    if (state.clientName) lines.push(['Client', state.clientName, 'Activité', state.clientActivity || ''].join(';'));
    lines.push([
      'Montant', res.inputs.montant,
      'Taux mensuel (%)', (res.inputs.monthlyRate * 100).toFixed(4),
      'Décaissement', res.inputs.moisDecaissement,
      'Durée calculée', res.summary.dureeCalculee
    ].join(';'));
    lines.push([
      'Échéance Moyenne (M)', res.inputs.echeanceM,
      'Échéance Basse (L)', res.inputs.echeanceL,
      'Échéance Haute (H)', res.inputs.echeanceH,
      'Échéance Classique', res.summary.classicPMT.toFixed(2)
    ].join(';'));
    lines.push('');
    lines.push([
      'Date', 'Saisonnalité', 'Mois',
      'Classique Encours', 'Classique Capital', 'Classique Intérêts', 'Classique Échéance',
      'Flexible Encours', 'Flexible Capital', 'Flexible Intérêts', 'Flexible Échéance'
    ].join(';'));

    res.rows.forEach(r => {
      lines.push([
        r.dateLabel, r.seasonCode, r.monthNum,
        r.classicEncours.toFixed(2), r.classicCapital.toFixed(2), r.classicInterest.toFixed(2), r.classicInstallment.toFixed(2),
        r.flexEncours.toFixed(2), r.flexCapital.toFixed(2), r.flexInterest.toFixed(2), r.flexInstallment.toFixed(2)
      ].join(';'));
    });

    lines.push([
      'TOTAL', '', '',
      '', res.totals.classicCapital.toFixed(2), res.totals.classicInterest.toFixed(2), res.totals.classicInstallment.toFixed(2),
      '', res.totals.flexCapital.toFixed(2), res.totals.flexInterest.toFixed(2), res.totals.flexInstallment.toFixed(2)
    ].join(';'));

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `echeancier-saba-${res.inputs.moisDecaissement}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Event Wiring
  function bindEvents() {
    els.inputMontant.addEventListener('input', () => {
      state.montant = Math.max(0, Number(els.inputMontant.value) || 0);
      updateAndRender();
    });

    function updateDisbursementFromFields() {
      const m = els.inputDecaissementMonth.value || '12';
      const y = Math.min(2099, Math.max(2000, parseInt(els.inputDecaissementYear.value, 10) || 2026));
      state.moisDecaissement = `${y}-${m}`;
      updateAndRender();
    }

    els.inputDecaissementMonth.addEventListener('change', updateDisbursementFromFields);
    els.inputDecaissementYear.addEventListener('input', updateDisbursementFromFields);
    els.inputDecaissementYear.addEventListener('change', () => {
      const y = Math.min(2099, Math.max(2000, parseInt(els.inputDecaissementYear.value, 10) || 2026));
      els.inputDecaissementYear.value = y;
      updateDisbursementFromFields();
    });

    els.btnPrevMonth.addEventListener('click', () => {
      const shifted = addMonths(state.moisDecaissement, -1);
      state.moisDecaissement = shifted.iso;
      syncInputsFromState();
      updateAndRender();
    });

    els.btnNextMonth.addEventListener('click', () => {
      const shifted = addMonths(state.moisDecaissement, 1);
      state.moisDecaissement = shifted.iso;
      syncInputsFromState();
      updateAndRender();
    });

    els.inputType.addEventListener('change', () => {
      state.typeEcheancier = els.inputType.value;
      updateAndRender();
    });

    els.toggleCustomRate.addEventListener('change', () => {
      state.customRateEnabled = els.toggleCustomRate.checked;
      if (!state.customRateEnabled) {
        state.annualRatePct = DEFAULT_ANNUAL_RATE_PCT;
        els.inputAnnualRate.value = DEFAULT_ANNUAL_RATE_PCT;
      }
      els.inputAnnualRate.disabled = !state.customRateEnabled;
      els.rateInputWrap.classList.toggle('input-yellow', state.customRateEnabled);
      updateAndRender();
    });

    els.inputAnnualRate.addEventListener('input', () => {
      if (state.customRateEnabled) {
        state.annualRatePct = Math.max(0, Number(els.inputAnnualRate.value) || 0);
        updateAndRender();
      }
    });

    els.inputEcheanceM.addEventListener('input', () => {
      state.echeanceM = Math.max(0, Number(els.inputEcheanceM.value) || 0);
      updateAndRender();
    });

    els.inputEcheanceL.addEventListener('input', () => {
      state.echeanceL = Math.max(0, Number(els.inputEcheanceL.value) || 0);
      updateAndRender();
    });

    els.inputEcheanceH.addEventListener('input', () => {
      state.echeanceH = Math.max(0, Number(els.inputEcheanceH.value) || 0);
      updateAndRender();
    });

    els.btnCopyClassicToM.addEventListener('click', () => {
      if (!lastResult) return;
      const classicRounded = Number(lastResult.summary.classicPMT.toFixed(2));
      state.echeanceM = classicRounded;
      els.inputEcheanceM.value = classicRounded;
      updateAndRender();
    });

    els.btnApplyCycle.addEventListener('click', () => {
      const tempRes = simulate(state);
      tempRes.rows.forEach((r, idx) => {
        const calMonth = parseInt(r.dateIso.split('-')[1], 10) - 1; // 0..11
        state.seasonality[idx] = state.annualCycle[calMonth] || 'L';
      });
      updateAndRender();
    });

    document.querySelectorAll('[data-fill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.fill;
        state.seasonality = Array(MAX_MONTHS).fill(code);
        state.annualCycle = Array(12).fill(code);
        renderAnnualCycleGrid();
        updateAndRender();
      });
    });

    els.inputClientName.addEventListener('input', () => {
      state.clientName = els.inputClientName.value;
      saveState();
      if (lastResult) updatePrintHeader(lastResult);
    });

    els.inputClientActivity.addEventListener('input', () => {
      state.clientActivity = els.inputClientActivity.value;
      saveState();
      if (lastResult) updatePrintHeader(lastResult);
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.dataset.view;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        updateAndRender();
      });
    });

    els.toggleCalcDetails.addEventListener('change', () => {
      state.showCalcDetails = els.toggleCalcDetails.checked;
      updateAndRender();
    });

    els.toggleAll73.addEventListener('change', () => {
      state.showAll73 = els.toggleAll73.checked;
      updateAndRender();
    });

    els.btnResetExcel.addEventListener('click', () => {
      state = createExcelDefaults();
      syncInputsFromState();
      renderAnnualCycleGrid();
      updateAndRender();
    });

    els.btnExportCsv.addEventListener('click', exportCsv);
    els.btnPrint.addEventListener('click', () => window.print());
  }

  // Init
  syncInputsFromState();
  renderAnnualCycleGrid();
  bindEvents();
  updateAndRender();
})();
