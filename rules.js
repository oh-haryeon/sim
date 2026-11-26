// Copied from templates/합격기준표.md. Check top to bottom; the first rule that trips gives the reason.
// Rows with the same order (6) share one reason.
window.RULES = [
  { order: 1, col: "crack",        label: "깨짐·긁힘", unit: "0 또는 1", cond: "0 (1 이면 걸림)", reason: "crack",      reasonLabel: "깨짐·긁힘",       trips: v => v === 1 },
  { order: 2, col: "rc_ohm",       label: "접촉저항",   unit: "Ω",        cond: "15 이하",          reason: "open_short", reasonLabel: "접촉저항 초과",   trips: v => v > 15 },
  { order: 3, col: "ioff_na",      label: "누설전류",   unit: "nA",       cond: "10 이하",          reason: "leakage",    reasonLabel: "누설전류 초과",   trips: v => v > 10 },
  { order: 4, col: "vth_v",        label: "문턱전압",   unit: "V",        cond: "0.38 이상 0.52 이하", reason: "vth_shift", reasonLabel: "문턱전압 범위 밖", trips: v => v < 0.38 || v > 0.52 },
  { order: 5, col: "particle_cnt", label: "먼지 개수",  unit: "개",       cond: "4 이하",           reason: "particle",   reasonLabel: "먼지 많음",       trips: v => v > 4 },
  { order: 6, col: "idsat_ma",     label: "포화전류",   unit: "mA",       cond: "0.92 이상",        reason: "parametric", reasonLabel: "기타 측정값",     trips: v => v < 0.92 },
  { order: 6, col: "ox_thk_nm",    label: "산화막 두께", unit: "nm",       cond: "2.85 이상 3.15 이하", reason: "parametric", reasonLabel: "기타 측정값",   trips: v => v < 2.85 || v > 3.15 },
];
// Pass limits per measurement column, same numbers as the table above (used as reference lines in the charts).
window.LIMITS = {
  rc_ohm:       { hi: 15 },
  ioff_na:      { hi: 10 },
  vth_v:        { lo: 0.38, hi: 0.52 },
  particle_cnt: { hi: 4 },
  idsat_ma:     { lo: 0.92 },
  ox_thk_nm:    { lo: 2.85, hi: 3.15 },
};
window.REASONS = [
  { key: "crack",      label: "깨짐·긁힘" },
  { key: "open_short", label: "접촉저항 초과" },
  { key: "leakage",    label: "누설전류 초과" },
  { key: "vth_shift",  label: "문턱전압 범위 밖" },
  { key: "particle",   label: "먼지 많음" },
  { key: "parametric", label: "기타 측정값" },
];
