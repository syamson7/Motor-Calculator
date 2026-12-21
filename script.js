'use strict';

/* ---------- Helpers ---------- */
const PI = Math.PI;
const SQ3 = Math.sqrt(3);

// Format a number to 6 significant figures; scientific notation for very large/small values.
function fmt(x) {
  if (typeof x === 'string') return x;
  if (!isFinite(x)) return '—';
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e7 || a < 1e-4)) return x.toExponential(4);
  return String(Number(x.toPrecision(6)));
}

const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };

// Input definition: key, label, unit, options {zero: allow 0, max/min: limits, int: whole number, even: even integer, options: dropdown list}
const inp = (k, l, u, o = {}) => ({ k, l, u, ...o });

// Reusable inputs
const VDC = inp('vdc', 'DC bus voltage', 'V');
const NOP = inp('n', 'Operating (loaded) speed', 'RPM');
const EFF = inp('eff', 'Overall efficiency', '%', { max: 100 });
const PIN = inp('pin', 'DC input power', 'W');
const POUT = inp('pout', 'Mechanical output power', 'W');
const FREQ = inp('f', 'Electrical frequency', 'Hz');
const POLES = inp('p', 'Number of poles', 'poles', { even: true });

/* ---------- Calculator modules ---------- */
const MODULES = [
  {
    id: 'noload', title: 'No-load speed',
    intro: 'Estimated no-load speed from the DC bus voltage and the back-EMF constant Ke.',
    modes: [
      {
        name: 'From BEMF',
        formula: ['Ke = E<sub>LL,RMS</sub> / N<sub>BEMF</sub>', 'N<sub>0</sub> = V<sub>DC</sub> / Ke'],
        inputs: [VDC, inp('ell', 'Induced line-to-line RMS BEMF', 'V'), inp('nb', 'Speed at which BEMF is calculated', 'RPM')],
        calc: v => {
          const ke = v.ell / v.nb, n0 = v.vdc / ke;
          return {
            res: [['Ke', ke, 'V/RPM'], ['Estimated no-load speed', n0, 'RPM']],
            steps: [`Ke = ${fmt(v.ell)} V ÷ ${fmt(v.nb)} RPM = ${fmt(ke)} V/RPM`,
                    `N₀ = ${fmt(v.vdc)} V ÷ ${fmt(ke)} V/RPM = ${fmt(n0)} RPM`]
          };
        }
      },
      {
        name: 'From Ke',
        formula: ['N<sub>0</sub> = V<sub>DC</sub> / Ke'],
        inputs: [VDC, inp('ke', 'Ke (line-to-line RMS)', 'V/RPM')],
        calc: v => {
          const n0 = v.vdc / v.ke;
          return {
            res: [['Ke', v.ke, 'V/RPM'], ['Estimated no-load speed', n0, 'RPM']],
            steps: [`N₀ = ${fmt(v.vdc)} V ÷ ${fmt(v.ke)} V/RPM = ${fmt(n0)} RPM`]
          };
        }
      }
    ],
    notes: [
      'Empirical estimate: the DC bus voltage is divided directly by Ke. No inverter modulation index or voltage conversion factor is applied.',
      'Ke must be based on line-to-line RMS BEMF. Mixing phase or peak values gives a wrong result.',
      'This is not synchronous speed. For a given Ke, no-load speed depends on supply voltage, not on frequency or pole count.',
      'Actual no-load speed is slightly lower because of friction, windage and iron losses.'
    ]
  },

  {
    id: 'torque', title: 'Torque',
    intro: 'Torque, mechanical output power or speed. Power is in watts and torque in Nm.',
    modes: [
      {
        name: 'Torque',
        formula: ['T = 60 × P / (2π × N)'],
        inputs: [POUT, NOP],
        calc: v => {
          const t = 60 * v.pout / (2 * PI * v.n);
          return { res: [['Torque', t, 'Nm']], steps: [`T = 60 × ${fmt(v.pout)} W ÷ (2π × ${fmt(v.n)} RPM) = ${fmt(t)} Nm`] };
        }
      },
      {
        name: 'Output power',
        formula: ['P = 2π × N × T / 60'],
        inputs: [inp('t', 'Shaft torque', 'Nm'), NOP],
        calc: v => {
          const p = 2 * PI * v.n * v.t / 60;
          return { res: [['Mechanical output power', p, 'W']], steps: [`P = 2π × ${fmt(v.n)} RPM × ${fmt(v.t)} Nm ÷ 60 = ${fmt(p)} W`] };
        }
      },
      {
        name: 'Speed',
        formula: ['N = 60 × P / (2π × T)'],
        inputs: [POUT, inp('t', 'Shaft torque', 'Nm')],
        calc: v => {
          const n = 60 * v.pout / (2 * PI * v.t);
          return { res: [['Operating speed', n, 'RPM']], steps: [`N = 60 × ${fmt(v.pout)} W ÷ (2π × ${fmt(v.t)} Nm) = ${fmt(n)} RPM`] };
        }
      }
    ],
    notes: [
      'Use operating (loaded) speed, not no-load speed, when calculating torque from output power.',
      'Rated output power and rated speed give rated torque.',
      'Use mechanical shaft output power in watts, not electrical input power.'
    ]
  },

  {
    id: 'power', title: 'Mechanical output power',
    intro: 'Exact relationship between shaft torque, operating speed and mechanical output power (SI units).',
    modes: [
      {
        name: 'Power',
        formula: ['P<sub>out</sub> = 2π × N × T / 60'],
        inputs: [inp('t', 'Shaft torque', 'Nm'), NOP],
        calc: v => {
          const p = 2 * PI * v.n * v.t / 60;
          return {
            res: [['Mechanical output power', p, 'W'], ['Mechanical output power', p / 1000, 'kW']],
            steps: [`ω = 2π × ${fmt(v.n)} RPM ÷ 60 = ${fmt(2 * PI * v.n / 60)} rad/s`, `P = ${fmt(2 * PI * v.n / 60)} rad/s × ${fmt(v.t)} Nm = ${fmt(p)} W`]
          };
        }
      },
      {
        name: 'Torque',
        formula: ['T = 60 × P<sub>out</sub> / (2π × N)'],
        inputs: [POUT, NOP],
        calc: v => {
          const t = 60 * v.pout / (2 * PI * v.n);
          return { res: [['Shaft torque', t, 'Nm']], steps: [`T = 60 × ${fmt(v.pout)} W ÷ (2π × ${fmt(v.n)} RPM) = ${fmt(t)} Nm`] };
        }
      },
      {
        name: 'Speed',
        formula: ['N = 60 × P<sub>out</sub> / (2π × T)'],
        inputs: [POUT, inp('t', 'Shaft torque', 'Nm')],
        calc: v => {
          const n = 60 * v.pout / (2 * PI * v.t);
          return { res: [['Operating speed', n, 'RPM']], steps: [`N = 60 × ${fmt(v.pout)} W ÷ (2π × ${fmt(v.t)} Nm) = ${fmt(n)} RPM`] };
        }
      }
    ],
    notes: [
      'Mechanical output power is the useful power delivered at the motor shaft.',
      'Use the shaft torque and the operating speed at the same load point.'
    ]
  },

  {
    id: 'input', title: 'Input power and efficiency',
    intro: 'DC input power, mechanical output power and overall efficiency (DC bus to shaft).',
    modes: [
      {
        name: 'DC input power',
        formula: ['P<sub>in</sub> = V<sub>DC</sub> × I<sub>DC</sub>'],
        inputs: [VDC, inp('idc', 'DC bus current', 'A')],
        calc: v => {
          const p = v.vdc * v.idc;
          return { res: [['DC input power', p, 'W']], steps: [`P_in = ${fmt(v.vdc)} V × ${fmt(v.idc)} A = ${fmt(p)} W`] };
        }
      },
      {
        name: 'Output power',
        formula: ['P<sub>out</sub> = P<sub>in</sub> × η'],
        inputs: [PIN, EFF],
        calc: v => {
          const p = v.pin * v.eff / 100;
          return {
            res: [['Mechanical output power', p, 'W'], ['Total losses', v.pin - p, 'W']],
            steps: [`η = ${fmt(v.eff)} % ÷ 100 = ${fmt(v.eff / 100)}`, `P_out = ${fmt(v.pin)} W × ${fmt(v.eff / 100)} = ${fmt(p)} W`]
          };
        }
      },
      {
        name: 'Efficiency',
        formula: ['η = P<sub>out</sub> / P<sub>in</sub> × 100'],
        inputs: [POUT, PIN],
        calc: v => {
          if (v.pout > v.pin) return { warning: 'Mechanical output power is greater than DC input power. Check that output is shaft power and input is DC electrical power.' };
          const e = v.pout / v.pin * 100;
          return {
            res: [['Overall efficiency', e, '%'], ['Total losses', v.pin - v.pout, 'W']],
            steps: [`η = ${fmt(v.pout)} W ÷ ${fmt(v.pin)} W × 100 = ${fmt(e)} %`]
          };
        }
      }
    ],
    notes: [
      'Efficiency here is overall (DC bus to shaft): it includes inverter and motor losses.',
      'Input power is electrical; output power is mechanical. Do not interchange them.'
    ]
  },

  {
    id: 'dccurrent', title: 'DC bus current',
    intro: 'Average current drawn from the DC supply. This is not motor phase current.',
    modes: [
      {
        name: 'From input power',
        formula: ['I<sub>DC</sub> = P<sub>in</sub> / V<sub>DC</sub>'],
        inputs: [PIN, VDC],
        calc: v => {
          const i = v.pin / v.vdc;
          return { res: [['DC bus current', i, 'A']], steps: [`I_DC = ${fmt(v.pin)} W ÷ ${fmt(v.vdc)} V = ${fmt(i)} A`] };
        }
      },
      {
        name: 'From output power',
        formula: ['I<sub>DC</sub> = P<sub>out</sub> / (V<sub>DC</sub> × η)'],
        inputs: [POUT, VDC, EFF],
        calc: v => {
          const pin = v.pout / (v.eff / 100), i = pin / v.vdc;
          return {
            res: [['DC bus current', i, 'A'], ['DC input power', pin, 'W']],
            steps: [`P_in = ${fmt(v.pout)} W ÷ ${fmt(v.eff / 100)} = ${fmt(pin)} W`, `I_DC = ${fmt(pin)} W ÷ ${fmt(v.vdc)} V = ${fmt(i)} A`]
          };
        }
      }
    ],
    notes: [
      'DC bus current is the current from the battery or DC supply into the inverter.',
      'Motor phase current is different and depends on waveform, power factor and modulation. Do not use this formula for phase current.',
      'Efficiency must be the overall DC-to-shaft value when starting from mechanical output power.'
    ]
  },

  {
    id: 'bemf', title: 'BEMF and Ke',
    intro: 'Line-to-line RMS back-EMF and the back-EMF constant from a simulation, test or customer value.',
    modes: [
      {
        name: 'BEMF and Ke',
        formula: ['Phase RMS: E<sub>LL,RMS</sub> = √3 × E<sub>ph,RMS</sub>', 'Line-to-line RMS: E<sub>LL,RMS</sub> = entered value', 'Ke = E<sub>LL,RMS</sub> / N'],
        note: 'The √3 factor is used only for a phase-to-neutral RMS value with a balanced sinusoidal waveform. For trapezoidal or distorted waveforms, calculate line-to-line RMS from the actual phase waveforms and enter it as line-to-line RMS.',
        inputs: [
          inp('conv', 'BEMF voltage convention', '', { options: ['Not specified', 'Phase-to-neutral RMS', 'Line-to-line RMS'] }),
          inp('wave', 'BEMF waveform', '', { options: ['Sinusoidal (balanced)', 'Trapezoidal or distorted'] }),
          inp('e', 'BEMF voltage', 'V RMS'),
          inp('nb', 'Speed at which BEMF is calculated', 'RPM')
        ],
        calc: v => {
          if (v.conv === 'Not specified')
            return { warning: 'Confirm whether the BEMF voltage is phase-to-neutral RMS or line-to-line RMS before calculating Ke. Customer data often does not say, and the two differ by √3 for sinusoidal waveforms.' };
          const phase = v.conv === 'Phase-to-neutral RMS';
          if (phase && v.wave !== 'Sinusoidal (balanced)')
            return { warning: 'The √3 conversion is not valid for trapezoidal or distorted waveforms. Calculate line-to-line RMS from the actual phase waveforms, then enter it with the Line-to-line RMS convention.' };
          const ell = phase ? SQ3 * v.e : v.e, ke = ell / v.nb;
          const res = [['Voltage convention', v.conv, '']];
          if (phase) res.push(['Phase RMS BEMF', v.e, 'V']);
          res.push(['Line-to-line RMS BEMF', ell, 'V'], ['Ke', ke, 'V/RPM'], ['Ke', ke * 1000, 'V/krpm']);
          return {
            res,
            steps: [
              phase ? `E_LL = √3 × ${fmt(v.e)} V = ${fmt(ell)} V (balanced sinusoidal waveform)` : `E_LL = ${fmt(v.e)} V (entered as line-to-line RMS, no conversion)`,
              `Ke = ${fmt(ell)} V ÷ ${fmt(v.nb)} RPM = ${fmt(ke)} V/RPM`,
              `Ke = ${fmt(ke)} × 1000 = ${fmt(ke * 1000)} V/krpm`
            ]
          };
        }
      }
    ],
    notes: [
      'Never assume the convention of a customer-supplied BEMF value. Confirm it first.',
      'All voltages are RMS. Peak or peak-to-peak values must be converted before entry.',
      'Use the actual speed of the Maxwell or Motor-CAD simulation, whether it is a no-load or an operating point.',
      'Ke from this module feeds directly into the No-load speed calculator.'
    ]
  },

  {
    id: 'winding', title: 'Winding factor',
    intro: 'Fundamental winding factor of a three-phase winding from stator slots and rotor poles.',
    modes: [
      {
        name: 'Winding factor',
        formula: ['q = Q / (3 × 2p)', 'K<sub>p</sub> = sin(y / τ × 90°), τ = Q / 2p', 'K<sub>w</sub> = |Σ coil EMF phasors| / (2 × coils per phase)', 'K<sub>d</sub> = K<sub>w</sub> / K<sub>p</sub>'],
        note: 'Assumed winding: three-phase, double-layer, 60° phase belts (star of slots). Coil pitch: one slot (tooth coils) when the pole pitch is under 2 slots; full pitch when q is a whole number. Other combinations need a designer-chosen coil pitch and are not calculated.',
        inputs: [inp('q', 'Stator slots', 'slots', { int: true, min: 3 }), POLES],
        calc: v => windingFactor(v.q, v.p)
      }
    ],
    notes: [
      'Q is the number of stator slots and 2p the number of rotor poles.',
      'Kd is the distribution factor and Kp the pitch factor of the fundamental. Kw = Kd × Kp.',
      'Integral-slot results assume full pitch. A short-pitched winding has a lower Kp.',
      'Single-layer windings and skew are not covered. Skew factor is a separate multiplier.'
    ]
  },

  {
    id: 'induction', title: 'Induction motor',
    intro: 'Synchronous speed, rotor speed and output power for induction motors only.',
    modes: [
      {
        name: 'Output power',
        formula: ['N<sub>s</sub> = 120 × f / P', 'N<sub>r</sub> = N<sub>s</sub> × (1 − s/100)', 'P<sub>out</sub> = 2π × N<sub>r</sub> × T / 60'],
        inputs: [FREQ, POLES, inp('s', 'Slip', '%', { zero: true, max: 100 }), inp('t', 'Rotor torque', 'Nm')],
        calc: v => {
          const ns = 120 * v.f / v.p, nr = ns * (1 - v.s / 100), p = 2 * PI * nr * v.t / 60;
          return {
            res: [['Synchronous speed', ns, 'RPM'], ['Rotor speed', nr, 'RPM'], ['Mechanical output power', p, 'W']],
            steps: [`Ns = 120 × ${fmt(v.f)} Hz ÷ ${v.p} = ${fmt(ns)} RPM`, `Nr = ${fmt(ns)} × (1 − ${fmt(v.s)}/100) = ${fmt(nr)} RPM`, `P = 2π × ${fmt(nr)} RPM × ${fmt(v.t)} Nm ÷ 60 = ${fmt(p)} W`]
          };
        }
      },
      {
        name: 'Torque',
        formula: ['N<sub>r</sub> = (120 × f / P) × (1 − s/100)', 'T = 60 × P<sub>out</sub> / (2π × N<sub>r</sub>)'],
        inputs: [FREQ, POLES, inp('s', 'Slip', '%', { zero: true, max: 99.999 }), POUT],
        calc: v => {
          const ns = 120 * v.f / v.p, nr = ns * (1 - v.s / 100), t = 60 * v.pout / (2 * PI * nr);
          return {
            res: [['Synchronous speed', ns, 'RPM'], ['Rotor speed', nr, 'RPM'], ['Rotor torque', t, 'Nm']],
            steps: [`Ns = 120 × ${fmt(v.f)} Hz ÷ ${v.p} = ${fmt(ns)} RPM`, `Nr = ${fmt(ns)} × (1 − ${fmt(v.s)}/100) = ${fmt(nr)} RPM`, `T = 60 × ${fmt(v.pout)} W ÷ (2π × ${fmt(nr)} RPM) = ${fmt(t)} Nm`]
          };
        }
      },
      {
        name: 'Slip',
        formula: ['N<sub>s</sub> = 120 × f / P', 's = (N<sub>s</sub> − N<sub>r</sub>) / N<sub>s</sub> × 100'],
        inputs: [FREQ, POLES, inp('nr', 'Rotor speed', 'RPM', { zero: true })],
        calc: v => {
          const ns = 120 * v.f / v.p;
          if (v.nr > ns) return { warning: `Rotor speed is above synchronous speed (${fmt(ns)} RPM). That is generator operation; this module covers motoring only.` };
          const s = (ns - v.nr) / ns * 100;
          return {
            res: [['Synchronous speed', ns, 'RPM'], ['Slip', s, '%']],
            steps: [`Ns = 120 × ${fmt(v.f)} Hz ÷ ${v.p} = ${fmt(ns)} RPM`, `s = (${fmt(ns)} − ${fmt(v.nr)}) ÷ ${fmt(ns)} × 100 = ${fmt(s)} %`]
          };
        }
      }
    ],
    notes: [
      'For induction motors only. BLDC and PMSM machines run at synchronous speed and have no slip.',
      'P is the number of poles, not pole pairs.',
      'Rotor torque × rotor speed gives the power developed at the rotor. Subtract friction and windage for shaft power.'
    ]
  },

  { id: 'convert', title: 'Unit converter', converter: true,
    intro: 'Convert common engineering quantities. Select the quantity, then the source and target units.',
    notes: [
      'HP is mechanical horsepower: 1 HP = 745.7 W.',
      'Torque: 1 Nm = 1 000 mNm = 10⁶ µNm = 10⁹ nNm.',
      '1 RPM = 2π/60 rad/s ≈ 0.10472 rad/s.',
      '1 T = 10 000 Gauss.'
    ]
  }
];

// Fundamental winding factor by star of slots (three-phase, double-layer, 60° phase belts)
function windingFactor(Q, poles) {
  const p = poles / 2, tau = Q / poles, t = gcd(Q, p);
  if (Q % 3 !== 0) return { warning: `${Q} slots is not divisible by 3, so a balanced three-phase winding is not possible.` };
  if ((Q / t) % 3 !== 0) return { warning: `${Q} slots with ${poles} poles cannot form a balanced three-phase winding: Q / (3 × GCD(Q, p)) is not a whole number.` };
  const g = gcd(Q, 3 * poles), qTxt = (3 * poles / g === 1) ? `${Q / g}` : `${Q / g}/${3 * poles / g}`;
  let y, pitchTxt;
  if (tau < 2) { y = 1; pitchTxt = 'one slot (tooth coils, concentrated winding)'; }
  else if (Number.isInteger(Q / (3 * poles))) { y = tau; pitchTxt = `${y} slots (full pitch)`; }
  else return { warning: `q = ${qTxt} gives a distributed fractional-slot winding. Its coil pitch and coil layout are design choices that slots and poles alone do not fix, so no winding factor is given. Calculate it from the actual winding layout.` };

  // Electrical angle of slot i in degrees = i × p × 360 / Q; integer arithmetic avoids boundary errors
  const a = 2 * PI * p / Q, counts = [0, 0, 0];
  let re = 0, im = 0, n = 0;
  for (let i = 0; i < Q; i++) {
    const belt = Math.floor((((i * p * 360) % (360 * Q)) + 30 * Q) % (360 * Q) / (60 * Q)); // 0 A+, 1 C−, 2 B+, 3 A−, 4 C+, 5 B−
    const phase = [0, 2, 1, 0, 2, 1][belt];
    counts[phase]++;
    if (phase === 0) {
      const sign = belt === 0 ? 1 : -1;
      re += sign * (Math.cos(i * a) - Math.cos((i + y) * a));
      im += sign * (Math.sin(i * a) - Math.sin((i + y) * a));
      n++;
    }
  }
  if (counts[0] !== counts[1] || counts[1] !== counts[2]) return { warning: 'The coils do not divide equally between the three phases for this combination. Check the slot and pole numbers.' };
  const kw = Math.hypot(re, im) / (2 * n), kp = Math.sin(y / tau * PI / 2), kd = kw / kp;
  if (kw < 1e-6) return { warning: 'The fundamental EMF cancels for this combination, so it is not usable as a winding.' };
  return {
    res: [['Assumed winding', 'Three-phase, double-layer', ''], ['Coil pitch y', y === 1 ? '1 slot' : `${y} slots`, ''], ['Slots per pole per phase q', qTxt, ''],
          ['Distribution factor Kd', kd, ''], ['Pitch factor Kp', kp, ''], ['Winding factor Kw', kw, ''], ['Winding factor', kw * 100, '%']],
    steps: [
      `q = ${Q} ÷ (3 × ${poles}) = ${qTxt}`,
      `Pole pitch τ = ${Q} ÷ ${poles} = ${fmt(tau)} slots; coil pitch y = ${pitchTxt}`,
      `Slot angle = ${p} × 360° ÷ ${Q} = ${fmt(p * 360 / Q)}° electrical`,
      `Kp = sin(${fmt(y)} ÷ ${fmt(tau)} × 90°) = ${fmt(kp)}`,
      `Kw = |Σ phase A coil EMFs| ÷ (2 × ${n} coils) = ${fmt(kw)}`,
      `Kd = Kw ÷ Kp = ${fmt(kw)} ÷ ${fmt(kp)} = ${fmt(kd)}`
    ]
  };
}

// Conversion factors to the SI base unit (the unit with factor 1)
const CONV = {
  'Voltage': { V: 1, mV: 1e-3, kV: 1e3 },
  'Current': { A: 1, mA: 1e-3 },
  'Power': { W: 1, kW: 1e3, HP: 745.699872 },
  'Torque': { Nm: 1, mNm: 1e-3, 'µNm': 1e-6, nNm: 1e-9 },
  'Speed': { RPM: 2 * PI / 60, 'rad/s': 1 },
  'Frequency': { Hz: 1, kHz: 1e3 },
  'Length': { mm: 1e-3, cm: 1e-2, m: 1 },
  'Area': { 'mm²': 1e-6, 'cm²': 1e-4, 'm²': 1 },
  'Magnetic flux density': { T: 1, mT: 1e-3, Gauss: 1e-4 },
  'Resistance': { 'Ω': 1, 'mΩ': 1e-3, 'kΩ': 1e3 },
  'Inductance': { H: 1, mH: 1e-3, 'µH': 1e-6 }
};

function convert(value, qty, from, to) {
  const f = CONV[qty];
  return value * f[from] / f[to];
}

// Validate raw string inputs against definitions. Returns {values, errors, bad}.
function validate(defs, raw) {
  const values = {}, errors = [], bad = [];
  for (const d of defs) {
    const s = String(raw[d.k] ?? '').trim();
    if (d.options) {
      if (d.options.includes(s)) values[d.k] = s; else { errors.push(`Select ${d.l}.`); bad.push(d.k); }
      continue;
    }
    let msg = '';
    const x = Number(s);
    if (s === '') msg = `Enter a value for ${d.l}.`;
    else if (!isFinite(x)) msg = `${d.l} must be a number.`;
    else if (d.zero ? x < 0 : x <= 0) msg = `${d.l} must be ${d.zero ? 'zero or greater' : 'greater than zero'}.`;
    else if (d.max !== undefined && x > d.max) msg = `${d.l} must not exceed ${d.max}${d.u === '%' ? ' %' : ''}.`;
    else if (d.int && !Number.isInteger(x)) msg = `${d.l} must be a whole number.`;
    else if (d.min !== undefined && x < d.min) msg = `${d.l} must be at least ${d.min}.`;
    else if (d.even && (!Number.isInteger(x) || x % 2 !== 0)) msg = `${d.l} must be an even whole number (2, 4, 6…).`;
    if (msg) { errors.push(msg); bad.push(d.k); } else values[d.k] = x;
  }
  return { values, errors, bad };
}

/* ---------- User interface ---------- */
if (typeof document !== 'undefined') {
  const $ = s => document.querySelector(s);
  const main = $('#main'), navList = $('#navList'), side = $('#sidebar'), menuBtn = $('#menuBtn');

  navList.innerHTML = MODULES.map(m => `<li><a href="#${m.id}">${m.title}</a></li>`).join('');

  const notesHTML = m => `<section class="notes"><h2>Engineering notes</h2><ul>${m.notes.map(n => `<li>${n}</li>`).join('')}</ul></section>`;
  const actionsHTML = `<div class="actions"><button type="button" id="calcBtn" class="primary">Calculate</button><button type="button" id="clearBtn">Clear</button></div><div id="out" aria-live="polite"></div>`;
  const showErrors = (errs, cls = 'errors') => { $('#out').innerHTML = `<ul class="${cls}">${errs.map(e => `<li>${e}</li>`).join('')}</ul>`; };
  const showResults = r => {
    $('#out').innerHTML =
      `<div class="results">${r.res.map(([l, x, u]) => `<div class="res"><span>${l}</span><strong>${fmt(x)}</strong><em>${u}</em></div>`).join('')}</div>` +
      `<h2>Calculation steps</h2><ol class="steps">${r.steps.map(s => `<li>${s}</li>`).join('')}</ol>`;
  };

  function drawCalc(m, mi) {
    const md = m.modes[mi];
    main.innerHTML = `<h1>${m.title}</h1><p class="intro">${m.intro}</p>` +
      (m.modes.length > 1 ? `<div class="modes" role="tablist" aria-label="Calculate">${m.modes.map((x, i) =>
        `<button type="button" role="tab" aria-selected="${i === mi}" data-mode="${i}">${x.name}</button>`).join('')}</div>` : '') +
      `<div class="formula">${md.formula.map(f => `<div>${f}</div>`).join('')}</div>` +
      (md.note ? `<p class="mode-note">${md.note}</p>` : '') +
      `<div class="fields">${md.inputs.map(d => d.options
        ? `<label class="field"><span>${d.l}</span><span class="sel" id="box-${d.k}"><select id="in-${d.k}">${d.options.map(o => `<option>${o}</option>`).join('')}</select></span></label>`
        : `<label class="field"><span>${d.l}</span><span class="box" id="box-${d.k}">` +
          `<input type="text" inputmode="decimal" autocomplete="off" id="in-${d.k}"><em>${d.u}</em></span></label>`).join('')}</div>` +
      actionsHTML + notesHTML(m);

    main.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => drawCalc(m, +b.dataset.mode)));
    $('#calcBtn').addEventListener('click', () => {
      const raw = {};
      md.inputs.forEach(d => { raw[d.k] = $('#in-' + d.k).value; });
      const { values, errors, bad } = validate(md.inputs, raw);
      md.inputs.forEach(d => $('#box-' + d.k).classList.toggle('bad', bad.includes(d.k)));
      if (errors.length) return showErrors(errors);
      const r = md.calc(values);
      r.warning ? showErrors([r.warning], 'warn') : showResults(r);
    });
    $('#clearBtn').addEventListener('click', () => {
      md.inputs.forEach(d => { const el = $('#in-' + d.k); d.options ? (el.selectedIndex = 0) : (el.value = ''); $('#box-' + d.k).classList.remove('bad'); });
      $('#out').innerHTML = '';
    });
  }

  function drawConverter(m) {
    const opts = arr => arr.map(x => `<option>${x}</option>`).join('');
    main.innerHTML = `<h1>${m.title}</h1><p class="intro">${m.intro}</p><div class="fields">` +
      `<label class="field"><span>Quantity</span><select id="cq">${opts(Object.keys(CONV))}</select></label>` +
      `<label class="field"><span>Value</span><span class="box" id="box-cv"><input type="text" inputmode="decimal" autocomplete="off" id="cv"></span></label>` +
      `<label class="field"><span>From</span><select id="cf"></select></label>` +
      `<label class="field"><span>To</span><select id="ct"></select></label></div>` + actionsHTML + notesHTML(m);

    const fillUnits = () => {
      const units = Object.keys(CONV[$('#cq').value]);
      $('#cf').innerHTML = opts(units);
      $('#ct').innerHTML = opts(units);
      $('#ct').selectedIndex = 1;
      $('#out').innerHTML = '';
    };
    fillUnits();
    $('#cq').addEventListener('change', fillUnits);
    $('#calcBtn').addEventListener('click', () => {
      const s = $('#cv').value.trim(), x = Number(s);
      const err = s === '' ? 'Enter a value to convert.' : !isFinite(x) ? 'Value must be a number.' : '';
      $('#box-cv').classList.toggle('bad', !!err);
      if (err) return showErrors([err]);
      const q = $('#cq').value, from = $('#cf').value, to = $('#ct').value;
      const base = Object.keys(CONV[q]).find(u => CONV[q][u] === 1);
      const r = convert(x, q, from, to);
      showResults({
        res: [['Result', r, to]],
        steps: [`${fmt(x)} ${from} × ${fmt(CONV[q][from])} = ${fmt(x * CONV[q][from])} ${base}`,
                `${fmt(x * CONV[q][from])} ${base} ÷ ${fmt(CONV[q][to])} = ${fmt(r)} ${to}`]
      });
    });
    $('#clearBtn').addEventListener('click', () => { $('#cv').value = ''; $('#box-cv').classList.remove('bad'); $('#out').innerHTML = ''; });
  }

  function route() {
    const m = MODULES.find(x => x.id === location.hash.slice(1)) || MODULES[0];
    navList.querySelectorAll('a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + m.id));
    navList.querySelectorAll('a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
    m.converter ? drawConverter(m) : drawCalc(m, 0);
    document.title = `${m.title} – Motor Engineering Calculator`;
    side.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  // Enter key runs the calculation
  main.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('#calcBtn').click(); }
  });
  menuBtn.addEventListener('click', () => {
    const open = side.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  window.addEventListener('hashchange', route);
  route();
}

// Allow testing in Node.js (ignored by the browser)
if (typeof module !== 'undefined') module.exports = { MODULES, CONV, convert, validate, fmt };
