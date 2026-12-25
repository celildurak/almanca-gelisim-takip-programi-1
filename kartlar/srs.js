// Aralıklı tekrar zamanlaması (SM-2 ailesi). Yan etkisiz fonksiyonlar.
const SRS = (() => {
  const MIN = 60000, STEPS = [1, 10], RELEARN = [10], MAX = 36500;
  const dayStart = (t, plus = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime(); };
  const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / 864e5);
  // r: 1 tekrar, 2 zor, 3 iyi, 4 kolay. rnd: 0..1 arası, aynı gün eklenen kartları dağıtır.
  function schedule(c, r, now, rnd = 0.5) {
    const n = { ...c, reps: (c.reps || 0) + 1 };
    const wait = m => { n.due = now + m * MIN; };
    const review = ivl => { n.st = 'review'; n.step = 0; n.ivl = Math.min(MAX, ivl); n.due = dayStart(now, n.ivl); };
    const fuzz = i => i < 4 ? i : Math.round(i * (0.95 + rnd * 0.1));
    if (c.st !== 'review') {
      const re = c.st === 'relearn', steps = re ? RELEARN : STEPS, s = Math.min(c.step || 0, steps.length - 1);
      if (!re) n.st = 'learn';
      if (r === 1) { n.step = 0; wait(steps[0]); }
      else if (r === 2) { n.step = s; wait(s === 0 ? (steps.length > 1 ? (steps[0] + steps[1]) / 2 : steps[0] * 1.5) : steps[s]); }
      else if (r === 3) { if (s + 1 < steps.length) { n.step = s + 1; wait(steps[s + 1]); } else review(re ? Math.max(1, c.ivl || 1) : 1); }
      else review(re ? Math.max(1, c.ivl || 1) + 1 : 4);
      return n;
    }
    const ivl = Math.max(1, c.ivl || 1), e = c.ease || 2.5, late = Math.max(0, daysBetween(c.due, now));
    if (r === 1) { n.lapses = (c.lapses || 0) + 1; n.ease = Math.max(1.3, e - 0.2); n.ivl = 1; n.st = 'relearn'; n.step = 0; wait(RELEARN[0]); return n; }
    const hard = Math.max(ivl + 1, Math.round(ivl * 1.2));
    const good = Math.max(hard + 1, Math.round((ivl + late / 2) * e));
    const easy = Math.max(good + 1, Math.round((ivl + late) * e * 1.3));
    if (r === 2) { n.ease = Math.max(1.3, e - 0.15); review(hard); }
    else if (r === 3) review(fuzz(good));
    else { n.ease = e + 0.15; review(fuzz(easy)); }
    return n;
  }
  function label(n, now) {
    const f = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
    if (n.st !== 'review') return Math.max(1, Math.round((n.due - now) / MIN)) + ' dk';
    const d = n.ivl;
    return d < 30 ? d + ' gün' : d < 365 ? f(d / 30) + ' ay' : f(d / 365) + ' yıl';
  }
  return { schedule, label, dayStart, daysBetween };
})();
if (typeof module !== 'undefined') module.exports = SRS;
