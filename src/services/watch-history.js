function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function roundPercent(value) {
  return Math.round(value * 10) / 10;
}

function buildRecentPrices(observations, currentPrice) {
  return [...observations.map((entry) => entry.price), currentPrice].slice(-4);
}

function countTrailingDrops(prices) {
  let count = 0;
  for (let index = prices.length - 1; index > 0; index -= 1) {
    if (prices[index] < prices[index - 1]) {
      count += 1;
      continue;
    }
    break;
  }
  return count;
}

function buildHistorySummary({
  observationCount,
  previousPrice,
  deltaFromPrevious,
  deltaPercent,
  minPrice,
  maxPrice,
  atHistoricalLow,
  consecutiveDrops
}) {
  if (previousPrice === null) {
    return "首次进入监控，暂无历史价格。";
  }

  const parts = [`近 ${observationCount} 次观察`];
  if (deltaFromPrevious > 0) {
    parts.push(`较上次降 ${deltaFromPrevious} (${deltaPercent}%)`);
  } else if (deltaFromPrevious < 0) {
    parts.push(`较上次涨 ${Math.abs(deltaFromPrevious)} (${Math.abs(deltaPercent)}%)`);
  } else {
    parts.push("较上次持平");
  }

  parts.push(`区间 ${minPrice} - ${maxPrice}`);
  if (atHistoricalLow) {
    parts.push("当前处于历史低位");
  }
  if (consecutiveDrops >= 2) {
    parts.push(`连续 ${consecutiveDrops} 次降价`);
  }

  return `${parts.join("，")}。`;
}

export function buildPriceHistorySignal(item, runs = []) {
  const observations = runs
    .map((run) => {
      const matched = (run.snapshot ?? []).find((entry) => entry.itemId === item.itemId);
      if (!matched) {
        return null;
      }

      return {
        runAt: run.runAt,
        price: matched.price
      };
    })
    .filter(Boolean)
    .sort((left, right) => new Date(left.runAt) - new Date(right.runAt));

  const previousPrice = observations.length > 0 ? observations[observations.length - 1].price : null;
  const allPrices = [...observations.map((entry) => entry.price), item.price];
  const observationCount = allPrices.length;
  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  const avgPreviousPrice = observations.length > 0
    ? average(observations.map((entry) => entry.price))
    : item.price;
  const deltaFromPrevious = previousPrice === null ? 0 : previousPrice - item.price;
  const deltaPercent = previousPrice === null || previousPrice === 0
    ? 0
    : roundPercent((deltaFromPrevious / previousPrice) * 100);
  const recentPrices = buildRecentPrices(observations, item.price);
  const consecutiveDrops = countTrailingDrops([...observations.map((entry) => entry.price), item.price]);
  const atHistoricalLow = item.price <= minPrice;

  let score = 50;
  let level = "no-history";
  let label = "历史不足";

  if (previousPrice === null) {
    score = 58;
    level = "first-seen";
    label = "首次进入监控";
  } else if (deltaFromPrevious > 0) {
    score += clamp(deltaPercent * 2.4, 6, 24);
    level = "price-drop";
    label = `较上次降价 ${deltaFromPrevious}`;
  } else if (deltaFromPrevious < 0) {
    score -= clamp(Math.abs(deltaPercent) * 2.1, 6, 22);
    level = "rebound";
    label = `较上次涨价 ${Math.abs(deltaFromPrevious)}`;
  } else if (atHistoricalLow) {
    score += 8;
    level = "stable-low";
    label = "维持历史低位";
  } else {
    level = "stable";
    label = "价格基本稳定";
  }

  if (atHistoricalLow && previousPrice !== null) {
    score += 8;
  }
  if (consecutiveDrops >= 2) {
    score += 6;
  }
  if (observations.length >= 3 && item.price > avgPreviousPrice * 1.04) {
    score -= 8;
  }

  return {
    score: Math.round(clamp(score, 20, 95)),
    level,
    label,
    summary: buildHistorySummary({
      observationCount,
      previousPrice,
      deltaFromPrevious,
      deltaPercent,
      minPrice,
      maxPrice,
      atHistoricalLow,
      consecutiveDrops
    }),
    observationCount,
    previousPrice,
    minPrice,
    maxPrice,
    avgPreviousPrice: Math.round(avgPreviousPrice),
    deltaFromPrevious,
    deltaPercent,
    consecutiveDrops,
    atHistoricalLow,
    recentPrices
  };
}

export function buildWatchPriorityScore(assessment) {
  const historyScore = assessment.priceHistory?.score ?? 50;
  return Math.round(assessment.opportunity.score * 0.82 + historyScore * 0.18);
}

