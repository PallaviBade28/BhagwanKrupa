function linearRegression(points) {
  const n = points.length;
  if (!n) return { slope: 0, intercept: 0 };
  const sumX = points.reduce((a, p) => a + p.x, 0);
  const sumY = points.reduce((a, p) => a + p.y, 0);
  const sumXY = points.reduce((a, p) => a + p.x * p.y, 0);
  const sumX2 = points.reduce((a, p) => a + p.x * p.x, 0);
  const denominator = n * sumX2 - sumX * sumX;
  if (!denominator) return { slope: 0, intercept: sumY / n || 0 };
  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function predictMilk(last30Days) {
  const points = last30Days.map((d, i) => ({ x: i + 1, y: Number(d.liters || 0) }));
  const { slope, intercept } = linearRegression(points);
  const predicted = [];
  for (let i = 1; i <= 7; i += 1) {
    const x = points.length + i;
    predicted.push({ dayOffset: i, liters: Math.max(0, slope * x + intercept) });
  }
  const avg7 = (last30Days.slice(-7).reduce((a, p) => a + Number(p.liters || 0), 0) / Math.max(1, Math.min(7, last30Days.length))).toFixed(2);
  const avg30 = (last30Days.reduce((a, p) => a + Number(p.liters || 0), 0) / Math.max(1, last30Days.length)).toFixed(2);
  return {
    predicted,
    stats: {
      avg7: Number(avg7),
      avg30: Number(avg30),
      trend: slope >= 0 ? "increasing" : "decreasing",
      slope
    }
  };
}

module.exports = { predictMilk };
