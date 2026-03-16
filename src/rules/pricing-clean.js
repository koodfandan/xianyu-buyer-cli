function quantile(sortedValues, percentile) {
  if (sortedValues.length === 0) {
    return 0;
  }

  const index = (sortedValues.length - 1) * percentile;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) {
    return sortedValues[lower];
  }

  const weight = index - lower;
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
}

function trimOutliers(values) {
  if (values.length < 10) {
    return values;
  }

  const start = Math.floor(values.length * 0.1);
  const end = Math.ceil(values.length * 0.9);
  return values.slice(start, end);
}

function comparableTo(target, candidate) {
  if (target.normalizedFields.brand !== candidate.normalizedFields.brand) {
    return false;
  }

  if (target.normalizedFields.model !== candidate.normalizedFields.model) {
    return false;
  }

  if (
    target.normalizedFields.capacity !== "unknown" &&
    candidate.normalizedFields.capacity !== "unknown" &&
    target.normalizedFields.capacity !== candidate.normalizedFields.capacity
  ) {
    return false;
  }

  return true;
}

export function buildPriceBaseline(target, universe) {
  const comparable = universe.filter((candidate) => comparableTo(target, candidate));
  const rawPrices = comparable.map((candidate) => candidate.price).sort((left, right) => left - right);
  const prices = trimOutliers(rawPrices);
  const sampleSize = prices.length;

  if (sampleSize === 0) {
    return {
      sampleSize: 0,
      priceLevel: "unknown",
      priceRange: [0, 0],
      median: 0,
      p25: 0,
      p75: 0,
      iqr: 0,
      weak: true
    };
  }

  const p25 = quantile(prices, 0.25);
  const median = quantile(prices, 0.5);
  const p75 = quantile(prices, 0.75);
  const iqr = p75 - p25;
  const lower = p25 - 0.25 * iqr;
  const upper = p75 + 0.25 * iqr;
  const extremeLower = p25 - 0.75 * iqr;

  let priceLevel = "\u5408\u7406";
  if (target.price < lower) {
    priceLevel = "\u504f\u4f4e";
  } else if (target.price > upper) {
    priceLevel = "\u504f\u9ad8";
  }

  return {
    sampleSize,
    priceLevel,
    priceRange: [Math.round(p25), Math.round(p75)],
    median: Math.round(median),
    p25: Math.round(p25),
    p75: Math.round(p75),
    iqr: Math.round(iqr),
    lower,
    upper,
    extremeLower,
    weak: sampleSize < 10
  };
}
