// Side-pot computation and even-split helpers.
// See plan doc for the worked example this was validated against.
(function (PN) {

function computeSidePots(players) {
  const contributed = players
    .filter((p) => p.totalCommittedThisHand > 0)
    .map((p) => ({
      id: p.id,
      committed: p.totalCommittedThisHand,
      folded: p.status === 'folded',
      isAllIn: p.status === 'all-in',
    }));

  if (contributed.length === 0) return [];

  const allInLevels = [...new Set(
    contributed.filter((p) => !p.folded && p.isAllIn).map((p) => p.committed),
  )].sort((a, b) => a - b);

  const pots = [];
  let prevLevel = 0;

  for (const level of allInLevels) {
    const amount = contributed.reduce(
      (sum, p) => sum + Math.max(0, Math.min(p.committed, level) - prevLevel),
      0,
    );
    if (amount > 0) {
      const eligiblePlayerIds = contributed
        .filter((p) => !p.folded && p.committed >= level)
        .map((p) => p.id);
      pots.push({ amount, eligiblePlayerIds, capAmount: level });
    }
    prevLevel = level;
  }

  const topAmount = contributed.reduce(
    (sum, p) => sum + Math.max(0, p.committed - prevLevel),
    0,
  );
  if (topAmount > 0) {
    const eligiblePlayerIds = contributed
      .filter((p) => !p.folded && p.committed > prevLevel)
      .map((p) => p.id);
    pots.push({ amount: topAmount, eligiblePlayerIds, capAmount: null });
  }

  // After a manually skipped street, whoever is left may not have paid into a
  // pot everyone else folded. They still win it.
  const stillIn = players.filter((p) => p.status === 'active' || p.status === 'all-in').map((p) => p.id);

  return pots.map((p, i) => {
    const eligiblePlayerIds = p.eligiblePlayerIds.length ? p.eligiblePlayerIds : stillIn;
    return {
      id: i === 0 ? 'main' : `side${i}`,
      ...p,
      eligiblePlayerIds,
      autoReturn: eligiblePlayerIds.length === 1,
    };
  });
}

// Splits `amount` evenly among winnerIds (in chipUnit increments), giving
// any odd-chip remainder to players in seat order starting left of the
// dealer button.
function splitPotEvenly(amount, winnerIds, players, dealerButtonIndex, chipUnit = 1) {
  const n = winnerIds.length;
  if (n === 0) return {};
  const unit = chipUnit > 0 ? chipUnit : 1;
  const base = Math.floor(amount / n / unit) * unit;
  let remainder = amount - base * n;

  const seatOf = (id) => players.find((p) => p.id === id)?.seatIndex ?? 0;
  const total = players.length || 1;
  const distanceFromDealer = (id) => {
    const diff = seatOf(id) - dealerButtonIndex;
    return ((diff % total) + total) % total;
  };
  const ordered = [...winnerIds].sort((a, b) => distanceFromDealer(a) - distanceFromDealer(b));

  const amounts = Object.fromEntries(winnerIds.map((id) => [id, base]));
  let i = 0;
  while (remainder > 0 && ordered.length > 0) {
    amounts[ordered[i % n]] += unit;
    remainder -= unit;
    i += 1;
  }
  return amounts;
}

PN.computeSidePots = computeSidePots;
PN.splitPotEvenly = splitPotEvenly;

})(window.PN = window.PN || {});
