/* 1099 Self-Employment & Quarterly Estimated Tax Calculator (2026) — pure math + UI binding
 *
 * Federal figures verified December 2026:
 *  - Brackets & standard deduction: IRS Rev. Proc. 2025-32 (IR-2025-103) for tax year 2026
 *      Single: 10% to $12,400 · 12% to $50,400 · 22% to $105,700 · 24% to $201,775 · 32% to $256,225 · 35% to $640,600 · 37% above
 *      MFJ:    10% to $24,800 · 12% to $100,800 · 22% to $211,400 · 24% to $403,550 · 32% to $512,450 · 35% to $768,700 · 37% above
 *      HoH:    10% to $17,700 · 12% to $67,450 · 22% to $105,700 · 24% to $201,750 · 32% to $256,200 · 35% to $640,600 · 37% above
 *      Standard deduction: $16,100 single · $32,200 MFJ · $24,150 HoH
 *  - SE tax: 15.3% = 12.4% Social Security on 92.35% of net profit up to the $184,500 wage base (SSA 2026) + 2.9% Medicare, no cap
 *  - Additional Medicare 0.9% over $200,000 (single/HoH) or $250,000 (MFJ)
 *  - QBI deduction: 20% (§199A), 2026 threshold $201,750 single/HoH, $403,500 MFJ; OBBBA 2026 minimum deduction $400 when QBI >= $1,000
 *  - Quarterly due dates (2026 Form 1040-ES): Apr 15, Jun 15, Sep 15, 2026 and Jan 15, 2027; safe harbor 90% current-year or 100%/110% prior-year
 * State brackets: Tax Foundation "State Individual Income Tax Rates and Brackets, 2026" (Feb 17, 2026)
 * with California (FTB 2026 schedules) and New York (IT-201-I 2026) replaced by the states' official 2026 figures.
 */
(function () {
  'use strict';
  var SHC = (window.SHC = window.SHC || {});
  var R = SHC.round2;
  var fmt = SHC.fmt;

  var T19 = {
    YEAR: 2026,
    SS_WAGE_BASE: 184500,
    SE_FACTOR: 0.9235,
    SS_RATE: 0.124,
    MEDICARE_RATE: 0.029,
    ADDL_RATE: 0.009,
    SE_MIN_PROFIT: 400,
    FED: {
      single: [[0, 0.10], [12400, 0.12], [50400, 0.22], [105700, 0.24], [201775, 0.32], [256225, 0.35], [640600, 0.37]],
      mfj: [[0, 0.10], [24800, 0.12], [100800, 0.22], [211400, 0.24], [403550, 0.32], [512450, 0.35], [768700, 0.37]],
      hoh: [[0, 0.10], [17700, 0.12], [67450, 0.22], [105700, 0.24], [201750, 0.32], [256200, 0.35], [640600, 0.37]]
    },
    STD: { single: 16100, mfj: 32200, hoh: 24150 },
    ADDL_THRESHOLD: { single: 200000, hoh: 200000, mfj: 250000 },
    QBI_THRESHOLD: { single: 201750, hoh: 201750, mfj: 403500 },
    QBI_MIN_DEDUCTION: 400,
    QBI_MIN_QBI: 1000,
    DUE_DATES: ['April 15, 2026', 'June 15, 2026', 'September 15, 2026', 'January 15, 2027'],
    LOCAL_NOTE: {
      AL: 'Alabama has local city/county income taxes in some areas.',
      IN: 'Indiana counties levy local income tax (about 0.35%–2.9%).',
      IA: 'Iowa has local income taxes in some areas.',
      KY: 'Kentucky has occupational license taxes in some cities.',
      MD: 'Maryland counties add local income tax (about 2.4%–3.2%).',
      MI: 'Michigan cities may levy a local income tax (e.g., Detroit 2.4%).',
      MO: 'Missouri has local earnings taxes in some cities (e.g., St. Louis 1%).',
      NY: 'New York City residents add 3.078%–3.876% city tax; Yonkers adds a surcharge.',
      OH: 'Ohio cities levy local income tax — often about 1.5%–2.75%.',
      OR: 'Oregon has a Portland-area local income tax in some districts.',
      PA: 'Pennsylvania has local earned income tax (commonly 1%–3.5%).'
    }
  };

  T19.STATES = {"AL":{"name":"Alabama","s":[[0.02,0],[0.04,500],[0.05,3000]],"m":[[0.02,0],[0.04,1000],[0.05,6000]],"sdS":3000,"sdC":8500,"peS":1500,"peC":3000},"AK":{"name":"Alaska","none":true},"AZ":{"name":"Arizona","s":[[0.025,0]],"m":[[0.025,0]],"sdS":8350,"sdC":16700,"peS":0,"peC":0},"AR":{"name":"Arkansas","s":[[0.02,0],[0.039,4600]],"m":[[0.02,0],[0.039,4600]],"sdS":2470,"sdC":4940,"peS":0,"peC":0},"CA":{"name":"California","s":[[0.01,0],[0.02,11456],[0.04,27157],[0.06,42861],[0.08,59498],[0.093,75197],[0.103,384109],[0.113,460927],[0.123,768213]],"m":[[0.01,0],[0.02,22912],[0.04,54314],[0.06,85722],[0.08,118996],[0.093,150394],[0.103,768218],[0.113,921854],[0.123,1536426]],"h":[[0.01,0],[0.02,22927],[0.04,54316],[0.06,70018],[0.08,86654],[0.093,102356],[0.103,522385],[0.113,626864],[0.123,1044771]],"sdS":5900,"sdC":11800,"sdH":11800,"peS":0,"peC":0,"bhs":1},"CO":{"name":"Colorado","s":[[0.044,0]],"m":[[0.044,0]],"sdS":16100,"sdC":32200,"peS":0,"peC":0},"CT":{"name":"Connecticut","s":[[0.02,0],[0.045,10000],[0.055,50000],[0.06,100000],[0.065,200000],[0.069,250000],[0.0699,500000]],"m":[[0.02,0],[0.045,20000],[0.055,100000],[0.06,200000],[0.065,400000],[0.069,500000],[0.0699,1000000]],"sdS":0,"sdC":0,"peS":15000,"peC":24000},"DE":{"name":"Delaware","s":[[0.022,2000],[0.039,5000],[0.048,10000],[0.052,20000],[0.0555,25000],[0.066,60000]],"m":[[0.022,2000],[0.039,5000],[0.048,10000],[0.052,20000],[0.0555,25000],[0.066,60000]],"sdS":3250,"sdC":6500,"peS":0,"peC":0},"FL":{"name":"Florida","none":true},"GA":{"name":"Georgia","s":[[0.0519,0]],"m":[[0.0519,0]],"sdS":12000,"sdC":24000,"peS":0,"peC":0},"HI":{"name":"Hawaii","s":[[0.014,0],[0.032,9600],[0.055,14400],[0.064,19200],[0.068,24000],[0.072,36000],[0.076,48000],[0.079,125000],[0.0825,175000],[0.09,225000],[0.1,275000],[0.11,325000]],"m":[[0.014,0],[0.032,19200],[0.055,28800],[0.064,38400],[0.068,48000],[0.072,72000],[0.076,96000],[0.079,250000],[0.0825,350000],[0.09,450000],[0.1,550000],[0.11,650000]],"sdS":4400,"sdC":8800,"peS":1144,"peC":2288},"ID":{"name":"Idaho","s":[[0.053,4811]],"m":[[0.053,9622]],"sdS":16100,"sdC":32200,"peS":0,"peC":0},"IL":{"name":"Illinois","s":[[0.0495,0]],"m":[[0.0495,0]],"sdS":0,"sdC":0,"peS":2925,"peC":5850},"IN":{"name":"Indiana","s":[[0.0295,0]],"m":[[0.0295,0]],"sdS":0,"sdC":0,"peS":1000,"peC":2000},"IA":{"name":"Iowa","s":[[0.038,0]],"m":[[0.038,0]],"sdS":16100,"sdC":32200,"peS":0,"peC":0},"KS":{"name":"Kansas","s":[[0.052,0],[0.0558,23000]],"m":[[0.052,0],[0.0558,46000]],"sdS":3605,"sdC":8240,"peS":9160,"peC":18320},"KY":{"name":"Kentucky","s":[[0.035,0]],"m":[[0.035,0]],"sdS":3360,"sdC":3360,"peS":0,"peC":0},"LA":{"name":"Louisiana","s":[[0.03,0]],"m":[[0.03,0]],"sdS":12875,"sdC":25750,"peS":0,"peC":0},"ME":{"name":"Maine","s":[[0.058,0],[0.0675,27399],[0.0715,64849]],"m":[[0.058,0],[0.0675,54849],[0.0715,129749]],"sdS":8350,"sdC":16700,"peS":5300,"peC":10600},"MD":{"name":"Maryland","s":[[0.02,0],[0.03,1000],[0.04,2000],[0.0475,3000],[0.05,100000],[0.0525,125000],[0.055,150000],[0.0575,250000],[0.0625,500000],[0.065,1000000]],"m":[[0.02,0],[0.03,1000],[0.04,2000],[0.0475,3000],[0.05,150000],[0.0525,175000],[0.055,225000],[0.0575,300000],[0.0625,600000],[0.065,1200000]],"sdS":3350,"sdC":6700,"peS":3200,"peC":6400},"MA":{"name":"Massachusetts","s":[[0.05,0],[0.09,1083150]],"m":[[0.05,0],[0.09,1083150]],"sdS":0,"sdC":0,"peS":4400,"peC":8800},"MI":{"name":"Michigan","s":[[0.0425,0]],"m":[[0.0425,0]],"sdS":0,"sdC":0,"peS":5900,"peC":11800},"MN":{"name":"Minnesota","s":[[0.0535,0],[0.068,33310],[0.0785,109430],[0.0985,203150]],"m":[[0.0535,0],[0.068,48700],[0.0785,193480],[0.0985,337930]],"sdS":15300,"sdC":30600,"peS":0,"peC":0},"MS":{"name":"Mississippi","s":[[0.04,10000]],"m":[[0.04,10000]],"sdS":2300,"sdC":4600,"peS":6000,"peC":12000},"MO":{"name":"Missouri","s":[[0.02,1348],[0.025,2696],[0.03,4044],[0.035,5392],[0.04,6740],[0.045,8088],[0.047,9436]],"m":[[0.02,1348],[0.025,2696],[0.03,4044],[0.035,5392],[0.04,6740],[0.045,8088],[0.047,9436]],"sdS":16100,"sdC":32200,"peS":0,"peC":0},"MT":{"name":"Montana","s":[[0.047,0],[0.0565,47500]],"m":[[0.047,0],[0.0565,95000]],"sdS":16100,"sdC":32200,"peS":0,"peC":0},"NE":{"name":"Nebraska","s":[[0.0246,0],[0.0351,4130],[0.0455,24760]],"m":[[0.0246,0],[0.0351,8250],[0.0455,49530]],"sdS":8850,"sdC":17700,"peS":0,"peC":0},"NV":{"name":"Nevada","none":true},"NH":{"name":"New Hampshire","none":true},"NJ":{"name":"New Jersey","s":[[0.014,0],[0.0175,20000],[0.035,35000],[0.05525,40000],[0.0637,75000],[0.0897,500000],[0.1075,1000000]],"m":[[0.014,0],[0.0175,20000],[0.0245,50000],[0.035,70000],[0.05525,80000],[0.0637,150000],[0.0897,500000],[0.1075,1000000]],"sdS":0,"sdC":0,"peS":1000,"peC":2000},"NM":{"name":"New Mexico","s":[[0.015,0],[0.032,5500],[0.043,16500],[0.047,33500],[0.049,66500],[0.059,210000]],"m":[[0.015,0],[0.032,8000],[0.043,25000],[0.047,50000],[0.049,100000],[0.059,315000]],"sdS":16100,"sdC":32200,"peS":0,"peC":0},"NY":{"name":"New York","s":[[0.039,0],[0.044,8500],[0.0515,11700],[0.054,13900],[0.059,80650],[0.0685,215400],[0.0965,1077550],[0.103,5000000],[0.109,25000000]],"m":[[0.039,0],[0.044,17150],[0.0515,23600],[0.054,27900],[0.059,161550],[0.0685,323200],[0.0965,2155350],[0.103,5000000],[0.109,25000000]],"sdS":8000,"sdC":16050,"peS":0,"peC":0,"h":[[0.039,0],[0.044,12800],[0.0515,17650],[0.054,20900],[0.059,107650],[0.0685,269300],[0.0965,1616450],[0.103,5000000],[0.109,25000000]],"sdH":11200},"NC":{"name":"North Carolina","s":[[0.0399,0]],"m":[[0.0399,0]],"sdS":12750,"sdC":25500,"peS":0,"peC":0},"ND":{"name":"North Dakota","s":[[0.0195,48475],[0.025,244825]],"m":[[0.0195,80975],[0.025,298075]],"sdS":16100,"sdC":32200,"peS":0,"peC":0},"OH":{"name":"Ohio","s":[[0.0275,26050]],"m":[[0.0275,26050]],"sdS":0,"sdC":0,"peS":2400,"peC":4800},"OK":{"name":"Oklahoma","s":[[0.025,3750],[0.035,4900],[0.045,7200]],"m":[[0.025,7500],[0.035,9800],[0.045,14400]],"sdS":6350,"sdC":12700,"peS":1000,"peC":2000},"OR":{"name":"Oregon","s":[[0.0475,0],[0.0675,4550],[0.0875,11400],[0.099,125000]],"m":[[0.0475,0],[0.0675,9100],[0.0875,22800],[0.099,250000]],"sdS":2910,"sdC":5820,"peS":0,"peC":0},"PA":{"name":"Pennsylvania","s":[[0.0307,0]],"m":[[0.0307,0]],"sdS":0,"sdC":0,"peS":0,"peC":0},"RI":{"name":"Rhode Island","s":[[0.0375,0],[0.0475,82050],[0.0599,186450]],"m":[[0.0375,0],[0.0475,82050],[0.0599,186450]],"sdS":11200,"sdC":22400,"peS":5250,"peC":10500},"SC":{"name":"South Carolina","s":[[0.0,0],[0.03,3640],[0.06,18230]],"m":[[0.0,0],[0.03,3640],[0.06,18230]],"sdS":8350,"sdC":16700,"peS":0,"peC":0},"SD":{"name":"South Dakota","none":true},"TN":{"name":"Tennessee","none":true},"TX":{"name":"Texas","none":true},"UT":{"name":"Utah","s":[[0.045,0]],"m":[[0.045,0]],"sdS":0,"sdC":0,"peS":0,"peC":0},"VT":{"name":"Vermont","s":[[0.0335,0],[0.066,49400],[0.076,119700],[0.0875,249700]],"m":[[0.0335,0],[0.066,82500],[0.076,199450],[0.0875,304000]],"sdS":7650,"sdC":15300,"peS":5300,"peC":10600},"VA":{"name":"Virginia","s":[[0.02,0],[0.03,3000],[0.05,5000],[0.0575,17000]],"m":[[0.02,0],[0.03,3000],[0.05,5000],[0.0575,17000]],"sdS":8750,"sdC":17500,"peS":930,"peC":1860},"WA":{"name":"Washington","none":true,"note":"no tax on wages or self-employment income (7%/9% capital-gains tax only, above $278,000)"},"WV":{"name":"West Virginia","s":[[0.0222,0],[0.0296,10000],[0.0333,25000],[0.0444,40000],[0.0482,60000]],"m":[[0.0222,0],[0.0296,10000],[0.0333,25000],[0.0444,40000],[0.0482,60000]],"sdS":0,"sdC":0,"peS":2000,"peC":4000},"WI":{"name":"Wisconsin","s":[[0.035,0],[0.044,15110],[0.053,51950],[0.0765,332720]],"m":[[0.035,0],[0.044,20150],[0.053,69260],[0.0765,443630]],"sdS":13960,"sdC":25840,"peS":700,"peC":1400},"WY":{"name":"Wyoming","none":true},"DC":{"name":"District of Columbia","s":[[0.04,0],[0.06,10000],[0.065,40000],[0.085,60000],[0.0925,250000],[0.0975,500000],[0.1075,1000000]],"m":[[0.04,0],[0.06,10000],[0.065,40000],[0.085,60000],[0.0925,250000],[0.0975,500000],[0.1075,1000000]],"sdS":16100,"sdC":32200,"peS":0,"peC":0}};

  function addlThreshold(filing) { return T19.ADDL_THRESHOLD[filing] || T19.ADDL_THRESHOLD.single; }
  function stdDeduction(filing) { return T19.STD[filing] || T19.STD.single; }
  function qbiThreshold(filing) { return T19.QBI_THRESHOLD[filing] || T19.QBI_THRESHOLD.single; }

  /* Federal bracket table: entries are [floor, rate] */
  T19.federalBracketTax = function (taxable, filing) {
    var br = T19.FED[filing] || T19.FED.single;
    var tax = 0;
    for (var i = 0; i < br.length; i++) {
      var lo = br[i][0], r = br[i][1];
      var hi = i + 1 < br.length ? br[i + 1][0] : Infinity;
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * r;
    }
    return tax;
  };

  /* State bracket tables from the compiled data are [rate, floor] pairs */
  T19.bracketTaxRT = function (taxable, brackets) {
    if (!brackets || !brackets.length || taxable <= 0) return 0;
    var tax = 0;
    for (var i = 0; i < brackets.length; i++) {
      var r = brackets[i][0], lo = brackets[i][1];
      var hi = i + 1 < brackets.length ? brackets[i + 1][1] : Infinity;
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * r;
    }
    return tax;
  };

  /* State income tax estimate for a filing status and AGI-level income */
  T19.stateTax = function (stateCode, filing, income) {
    var st = T19.STATES[stateCode];
    if (!st || st.none) return { tax: 0, taxable: 0, topRate: 0, noTax: true };
    var brackets = filing === 'mfj' ? st.m : (filing === 'hoh' ? (st.h || st.s) : st.s);
    var sd = filing === 'mfj' ? (st.sdC || 0) : (filing === 'hoh' ? (st.sdH != null ? st.sdH : (st.sdS || 0)) : (st.sdS || 0));
    var pe = filing === 'mfj' ? (st.peC || 0) : (st.peS || 0);
    var taxable = Math.max(0, income - sd - pe);
    var tax = T19.bracketTaxRT(taxable, brackets);
    var topRate = 0;
    for (var i = 0; i < (brackets || []).length; i++) {
      if (taxable > brackets[i][1]) topRate = Math.max(topRate, brackets[i][0]);
    }
    var bhs = 0;
    if (st.bhs && taxable > 1000000) { bhs = (taxable - 1000000) * 0.01; tax += bhs; topRate = Math.max(topRate, 0.133); }
    return { tax: R(tax), taxable: R(taxable), topRate: topRate, noTax: false, bhs: R(bhs) };
  };

  T19.calc = function (input) {
    var profit = SHC.toNumber(input.profit, NaN);
    var state = input.state || 'CA';
    var filing = input.filing || 'single';
    var w2 = SHC.toNumber(input.w2Wages, 0);
    var localPct = SHC.toNumber(input.localPct, 0);
    var priorTaxIn = input.priorTax === '' || input.priorTax === null || input.priorTax === undefined ? null : SHC.toNumber(input.priorTax, NaN);
    var priorHigh = input.priorAgiHigh === true || input.priorAgiHigh === 'true' || input.priorAgiHigh === 'yes';
    var res = { ok: true, errors: [], warnings: [] };

    if (isNaN(profit) || profit < 0) res.errors.push('Enter your net self-employment profit for 2026 (Schedule C net profit, after business expenses).');
    else if (profit > 10000000) res.errors.push('Profits above $10,000,000 are outside this calculator’s range.');
    if (isNaN(w2) || w2 < 0) res.errors.push('W-2 wages cannot be negative.');
    else if (w2 > 10000000) res.errors.push('W-2 wages above $10,000,000 are outside this calculator’s range.');
    if (isNaN(localPct) || localPct < 0 || localPct > 15) res.errors.push('Local income tax must be between 0% and 15%.');
    if (priorTaxIn !== null && (isNaN(priorTaxIn) || priorTaxIn < 0)) res.errors.push('Last year’s total tax must be $0 or more — or leave it blank.');
    if (!T19.STATES[state]) res.errors.push('Choose a state from the list.');

    res.profit = isFinite(profit) ? profit : 0;
    res.state = state; res.filing = filing;
    res.w2Wages = isFinite(w2) ? w2 : 0;
    res.localPct = isFinite(localPct) ? localPct : 0;
    res.priorTax = priorTaxIn;
    res.priorAgiHigh = priorHigh;
    if (res.errors.length) { res.ok = false; return res; }

    var p = res.profit, w = res.w2Wages;
    var seApplies = p >= T19.SE_MIN_PROFIT;
    var seBase = seApplies ? p * T19.SE_FACTOR : 0;
    var ssRoom = Math.max(0, T19.SS_WAGE_BASE - w);
    var ssTax = T19.SS_RATE * Math.min(seBase, ssRoom);
    var medicare = T19.MEDICARE_RATE * seBase;
    var addlBase = Math.max(0, w + seBase - addlThreshold(filing));
    var addlMedicare = T19.ADDL_RATE * addlBase;
    var seTax = R(ssTax + medicare + addlMedicare);
    var halfSE = R(seTax / 2);

    var agi = R(w + p - halfSE);
    var stdDed = stdDeduction(filing);
    var taxableBeforeQBI = R(Math.max(0, agi - stdDed));
    var qbi = R(Math.max(0, p - halfSE));
    var qbiLimit = R(0.2 * taxableBeforeQBI);
    var qbiDed = R(Math.min(0.2 * qbi, qbiLimit));
    if (qbi >= T19.QBI_MIN_QBI) {
      qbiDed = R(Math.max(qbiDed, Math.min(T19.QBI_MIN_DEDUCTION, qbi, qbiLimit)));
    }
    var qbiAboveThreshold = taxableBeforeQBI > qbiThreshold(filing);
    var taxable = R(Math.max(0, taxableBeforeQBI - qbiDed));
    var fedTax = R(T19.federalBracketTax(taxable, filing));

    var st = T19.stateTax(state, filing, agi);
    var stateTax = st.tax;
    var localTax = R(agi * res.localPct / 100);
    var totalTax = R(seTax + fedTax + stateTax + localTax);
    var effectiveRate = p > 0 ? totalTax / p * 100 : 0;
    var takeHome = R(agi - fedTax - stateTax - localTax);
    var takeHomePct = p > 0 ? takeHome / p * 100 : 0;

    var requiredAnnual;
    var safeHarborMode;
    if (res.priorTax !== null && res.priorTax > 0) {
      var priorMult = priorHigh ? 1.10 : 1.00;
      var priorHarbor = priorMult * res.priorTax;
      var currentHarbor = 0.90 * totalTax;
      if (priorHarbor < currentHarbor) { requiredAnnual = priorHarbor; safeHarborMode = 'prior'; }
      else { requiredAnnual = currentHarbor; safeHarborMode = 'current'; }
    } else {
      requiredAnnual = 0.90 * totalTax;
      safeHarborMode = 'current';
    }
    requiredAnnual = R(requiredAnnual);
    var perQuarter = R(requiredAnnual / 4);

    res.seApplies = seApplies;
    res.seBase = R(seBase); res.ssTax = R(ssTax); res.medicare = R(medicare); res.addlMedicare = R(addlMedicare);
    res.seTax = seTax; res.halfSE = halfSE;
    res.agi = agi; res.stdDed = stdDed; res.taxableBeforeQBI = taxableBeforeQBI;
    res.qbi = qbi; res.qbiDed = qbiDed; res.qbiAboveThreshold = qbiAboveThreshold;
    res.taxable = taxable; res.fedTax = fedTax;
    res.stateName = st.noTax ? (T19.STATES[state].name || state) : T19.STATES[state].name;
    res.stateTax = stateTax; res.stateTaxable = st.taxable; res.stateTopRate = st.topRate; res.stateNoTax = !!st.noTax;
    res.localTax = localTax;
    res.totalTax = totalTax; res.effectiveRate = effectiveRate; res.effectiveOnAgi = agi > 0 ? totalTax / agi * 100 : 0;
    res.takeHome = takeHome; res.takeHomePct = takeHomePct;
    res.requiredAnnual = requiredAnnual; res.perQuarter = perQuarter; res.safeHarborMode = safeHarborMode;
    res.fedBracket = (function () {
      var br = T19.FED[filing] || T19.FED.single, m = 0;
      for (var i = 0; i < br.length; i++) if (taxable > br[i][0]) m = br[i][1];
      return m;
    })();

    if (!seApplies && p > 0) {
      res.warnings.push('Net earnings under $400 are not subject to self-employment tax, so the SE tax is $0. You still owe income tax on the profit.');
    }
    if (qbiAboveThreshold) {
      res.warnings.push('Your taxable income is above the 2026 QBI threshold ($201,750 single/HoH, $403,500 MFJ). The 20% QBI deduction shown is an upper limit — above the threshold it can be limited by W-2 wages, UBIA or the SSTB rules (phase-in to $276,750 / $553,500). Ask a CPA before relying on it.');
    }
    if (res.stateNoTax) {
      res.warnings.push(res.stateName + ' has no state income tax on wages and self-employment income' + (state === 'WA' ? ' (Washington taxes long-term capital gains only)' : '') + '. Your state income tax is $0.');
    }
    if (T19.LOCAL_NOTE[state]) {
      res.warnings.push(T19.LOCAL_NOTE[state] + ' Local tax is not included in the state figure — add your local rate under ‘Advanced’ if it applies.');
    }
    if (p > 80000) {
      res.warnings.push('At this profit level an S-corporation election can cut self-employment tax. Run your numbers in the <a href="../s-corp-vs-llc-tax-calculator/">S-Corp vs LLC Tax Calculator</a>.');
    }
    if (res.w2Wages > 0) {
      res.warnings.push('Your W-2 wages count toward the $184,500 Social Security wage base and your AGI, so the SE tax and income tax above combine both jobs. W-2 withholding is not counted here.');
    }
    if (res.priorTax !== null && res.priorTax > 0 && res.priorAgiHigh) {
      res.warnings.push('Because your 2025 AGI was over $150,000, the prior-year safe harbor is 110% of your 2025 tax, not 100%.');
    }
    return res;
  };

  /* ---------- UI ---------- */
  function init() {
    var root = document.getElementById('t19-tool');
    if (!root) return;
    var $ = function (id) { return document.getElementById(id); };
    var els = {
      profit: $('t19-profit'), state: $('t19-state'), filing: $('t19-filing'),
      w2: $('t19-w2'), local: $('t19-local'), priorTax: $('t19-prior-tax'), priorAgi: $('t19-prior-agi'),
      alerts: $('t19-out-alerts'), hero: $('t19-out-hero'), stats: $('t19-out-stats'),
      breakdown: $('t19-out-breakdown'), quarterly: $('t19-out-quarterly'), compare: $('t19-out-compare')
    };
    function readInput() {
      return {
        profit: els.profit.value, state: els.state.value, filing: els.filing.value,
        w2Wages: els.w2.value, localPct: els.local.value,
        priorTax: els.priorTax.value, priorAgiHigh: els.priorAgi.value === 'yes'
      };
    }
    function row(k, v, cls, small, extraClass) {
      return '<li' + (extraClass ? ' class="' + extraClass + '"' : '') + '><span class="k">' + k + (small ? '<small>' + small + '</small>' : '') + '</span><span class="v ' + (cls || '') + '">' + v + '</span></li>';
    }
    function stat(k, v, s, accent) {
      return '<div class="stat' + (accent ? ' accent' : '') + '"><p class="k">' + k + '</p><p class="v">' + v + '</p>' + (s ? '<p class="s">' + s + '</p>' : '') + '</div>';
    }
    function callout(type, html) {
      var icons = {
        error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
        warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>'
      };
      return '<div class="callout ' + type + '">' + icons[type] + '<p>' + html + '</p></div>';
    }
    function pct(rate) { return fmt.num(rate * 100, 1) + '%'; }
    function usdForInput(v) {
      if (v === null || v === undefined || isNaN(v) || v <= 0) return '';
      return fmt.usd(v);
    }

    function render(res) {
      var alerts = '';
      res.errors.forEach(function (e) { alerts += callout('error', e); });
      res.warnings.forEach(function (w) { alerts += callout('warn', w); });
      els.alerts.innerHTML = alerts;

      if (!res.ok) {
        els.hero.innerHTML = '<p class="result-label">Estimated 2026 total tax</p><p class="result-value">—</p><p class="result-sub">Fix the inputs above to see your tax and quarterly payments.</p>';
        els.stats.innerHTML = ''; els.breakdown.innerHTML = ''; els.quarterly.innerHTML = ''; els.compare.innerHTML = '';
        return;
      }

      els.hero.innerHTML =
        '<p class="result-label">Estimated 2026 total tax on your 1099 profit</p>' +
        '<p class="result-value">' + fmt.usd(res.totalTax, 0) + '</p>' +
        '<p class="result-sub">' + fmt.usd(res.seTax) + ' self-employment tax + ' + fmt.usd(res.fedTax) + ' federal income tax + ' + fmt.usd(res.stateTax) + ' ' + res.stateName + ' state tax' + (res.localTax > 0 ? ' + ' + fmt.usd(res.localTax) + ' local' : '') + '.<br>Set aside <strong>' + fmt.usd(res.perQuarter, 0) + ' per quarter</strong> — that is ' + fmt.num(res.effectiveRate, 1) + '% of your profit. After-tax take-home: <strong>' + fmt.usd(res.takeHome, 0) + '</strong>.</p>';

      var b = '';
      b += row('Net self-employment profit', fmt.usd(res.profit));
      b += row('Net earnings subject to SE tax', fmt.usd(res.seBase), '', '92.35% of profit (Schedule SE line 4a)');
      b += row('Social Security 12.4%', fmt.usd(res.ssTax), '', 'on 92.35% of profit up to the $184,500 wage base');
      b += row('Medicare 2.9%', fmt.usd(res.medicare), '', 'on all net earnings — no cap');
      if (res.addlMedicare > 0) b += row('Additional Medicare 0.9%', fmt.usd(res.addlMedicare), '', 'on earnings over ' + fmt.int(addlThreshold(res.filing)) + ' (Form 8959)');
      b += row('Self-employment tax', fmt.usd(res.seTax), '', '12.4% + 2.9%' + (res.addlMedicare > 0 ? ' + 0.9%' : ''), 'total');
      b += row('Deduction for half of SE tax', '− ' + fmt.usd(res.halfSE), 'minus', 'above-the-line adjustment to income');
      b += row('Adjusted gross income (AGI)', fmt.usd(res.agi), '', res.w2Wages > 0 ? 'includes ' + fmt.usd(res.w2Wages) + ' of W-2 wages' : 'profit − half of SE tax');
      b += row('Standard deduction', '− ' + fmt.usd(res.stdDed), 'minus', res.filing === 'mfj' ? 'Married filing jointly · 2026' : (res.filing === 'hoh' ? 'Head of household · 2026' : 'Single · 2026'));
      b += row('QBI deduction (20%)', '− ' + fmt.usd(res.qbiDed), 'minus', 'limited to 20% of taxable income' + (res.qbiAboveThreshold ? ' · above threshold, upper-bound estimate' : ''));
      b += row('Taxable income', fmt.usd(res.taxable));
      b += row('Federal income tax', fmt.usd(res.fedTax), '', '2026 brackets · top bracket ' + pct(res.fedBracket));
      b += row(res.stateName + ' state income tax', fmt.usd(res.stateTax), '', res.stateNoTax ? 'no state income tax on this income' : 'taxable ' + fmt.usd(res.stateTaxable) + ' · top rate ' + pct(res.stateTopRate));
      if (res.localTax > 0) b += row('Local income tax', fmt.usd(res.localTax), '', fmt.num(res.localPct, 2) + '% of AGI');
      b += row('Estimated total tax', fmt.usd(res.totalTax), '', fmt.num(res.effectiveRate, 1) + '% of profit', 'total');
      els.breakdown.innerHTML = b;

      var s = '';
      s += stat('Self-employment tax', fmt.usd(res.seTax, 0), fmt.num(res.effectiveRate > 0 ? res.seTax / Math.max(res.profit, 1) * 100 : 0, 1) + '% of profit · 15.3% on 92.35%', true);
      s += stat('Federal income tax', fmt.usd(res.fedTax, 0), 'taxable income ' + fmt.usd(res.taxable, 0) + ' · marginal ' + pct(res.fedBracket));
      s += stat(res.stateName + ' state tax', fmt.usd(res.stateTax, 0), res.stateNoTax ? 'no state income tax' : 'estimate · top rate ' + pct(res.stateTopRate));
      s += stat('Quarterly payment', fmt.usd(res.perQuarter, 0), '4 payments × ' + fmt.usd(res.perQuarter, 0) + ' = ' + fmt.usd(res.requiredAnnual, 0));
      s += stat('QBI deduction', fmt.usd(res.qbiDed, 0), res.qbiAboveThreshold ? 'above 2026 threshold — may be limited' : '20% of qualified business income');
      s += stat('After-tax take-home', fmt.usd(res.takeHome, 0), fmt.num(res.takeHomePct, 1) + '% of profit');
      els.stats.innerHTML = s;

      var q = '<div class="panel-title" style="margin-top:22px"><h3>2026 quarterly estimated tax schedule (Form 1040-ES)</h3></div>' +
        '<div style="overflow-x:auto"><table><thead><tr><th>Installment</th><th>Due date</th><th class="num">Pay at least</th></tr></thead><tbody>';
      for (var i = 0; i < 4; i++) {
        q += '<tr><td>' + (i + 1) + (i === 0 ? 'st' : (i === 1 ? 'nd' : (i === 2 ? 'rd' : 'th'))) + ' quarter</td><td>' + T19.DUE_DATES[i] + '</td><td class="num">' + fmt.usd(res.perQuarter, 0) + '</td></tr>';
      }
      q += '</tbody></table></div>' +
        '<p class="hint">Required annual payment: ' + fmt.usd(res.requiredAnnual, 0) + ' — the smaller of <strong>90% of this year’s tax</strong> (' + fmt.usd(0.9 * res.totalTax, 0) + ')' +
        (res.priorTax !== null && res.priorTax > 0 ? ' and <strong>' + (res.priorAgiHigh ? '110%' : '100%') + ' of your 2025 tax</strong> (' + fmt.usd((res.priorAgiHigh ? 1.1 : 1.0) * res.priorTax, 0) + ').' : '. Enter your 2025 tax under ‘Advanced’ to use the prior-year safe harbor (100%, or 110% if your 2025 AGI was over $150,000).') +
        ' The Jan 15, 2027 payment can be skipped if you file your 2026 return and pay the full balance by February 1, 2027.</p>';
      els.quarterly.innerHTML = q;

      var c = '';
      c += callout('info', '<strong>Your marginal bracket is ' + pct(res.fedBracket) + '.</strong> Every extra $1,000 of 1099 profit costs about ' + fmt.usd(1000 * (res.fedBracket + 0.153 * 0.9235)) + ' in federal income tax and SE tax' + (res.stateNoTax ? '.' : ' before state tax.') + ' That is why setting aside about ' + Math.round(res.effectiveRate) + '% of every payment is the simple safe rule.');
      if (res.safeHarborMode === 'prior') {
        c += callout('info', '<strong>Safe harbor in use:</strong> paying ' + fmt.usd(res.requiredAnnual, 0) + ' (based on last year’s tax) avoids the underpayment penalty even if this year’s actual tax is higher.');
      }
      els.compare.innerHTML = c;
    }

    function update() {
      var res = T19.calc(readInput());
      render(res);
      window.__lastTax1099Result = res;
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    var reset = document.getElementById('t19-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        els.profit.value = '60000'; els.state.value = 'CA'; els.filing.value = 'single';
        els.w2.value = ''; els.local.value = '0'; els.priorTax.value = ''; els.priorAgi.value = 'no';
        update();
      });
    }
    update();
  }

  SHC.TAX1099 = T19;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
