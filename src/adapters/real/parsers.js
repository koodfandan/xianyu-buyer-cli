function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeIncomingItem(item, sourceType = "real") {
  const itemId = String(item.itemId ?? item.id ?? item.item_id ?? "").trim();
  return {
    itemId,
    url: item.url ?? item.link ?? `https://xianyu.example/items/${itemId}`,
    title: item.title ?? item.subject ?? "unknown title",
    price: Number(item.price ?? item.priceValue ?? item.amount ?? 0),
    description: item.description ?? item.desc ?? "",
    publishTime: item.publishTime ?? item.publish_time ?? item.createdAt ?? new Date().toISOString(),
    sellerName: item.sellerName ?? item.seller ?? item.userName ?? "unknown seller",
    imageCount: Number(item.imageCount ?? item.images?.length ?? item.pictures?.length ?? 0),
    sourceType,
    normalizedFields: item.normalizedFields ?? {}
  };
}

function tryParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function extractNextData(text) {
  const match = text.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  return match ? tryParseJson(match[1]) : null;
}

function collectCandidateItems(payload) {
  if (!payload) {
    return [];
  }

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload.items)) {
    return payload.items;
  }

  if (Array.isArray(payload.data?.items)) {
    return payload.data.items;
  }

  if (Array.isArray(payload.data?.list)) {
    return payload.data.list;
  }

  if (Array.isArray(payload.props?.pageProps?.items)) {
    return payload.props.pageProps.items;
  }

  return [];
}

function extractRegexItems(text) {
  const pattern = /"itemId"\s*:\s*"([^"]+)"[\s\S]{0,300}?"title"\s*:\s*"([^"]+)"[\s\S]{0,300}?"price"\s*:\s*"?(\d+)"?/g;
  const items = [];
  let match = pattern.exec(text);

  while (match) {
    items.push({
      itemId: match[1],
      title: match[2],
      price: Number(match[3]),
      description: "",
      publishTime: new Date().toISOString(),
      sellerName: "unknown seller",
      imageCount: 0
    });
    match = pattern.exec(text);
  }

  return items;
}

export function parseSearchPayloadDetailed(text, sourceType = "real") {
  const directJson = tryParseJson(text);
  const nextData = directJson ? null : extractNextData(text);
  const payload = directJson ?? nextData;
  const candidates = collectCandidateItems(payload);

  if (candidates.length > 0) {
    return {
      method: directJson ? "json" : "next-data",
      items: candidates.map((item) => normalizeIncomingItem(item, sourceType))
    };
  }

  const regexItems = extractRegexItems(text);
  return {
    method: regexItems.length > 0 ? "regex" : "unknown",
    items: regexItems.map((item) => normalizeIncomingItem(item, sourceType))
  };
}

export function parseSearchPayload(text, sourceType = "real") {
  return parseSearchPayloadDetailed(text, sourceType).items;
}

export function parseItemPayloadDetailed(text, ref, sourceType = "real") {
  const directJson = tryParseJson(text);
  if (directJson && !Array.isArray(directJson)) {
    const payload = directJson.item ?? directJson.data?.item ?? directJson.data ?? directJson;
    return {
      method: "json",
      item: normalizeIncomingItem(payload, sourceType)
    };
  }

  const searchResult = parseSearchPayloadDetailed(text, sourceType);
  const [first] = searchResult.items;
  if (first) {
    return {
      method: searchResult.method,
      item: first
    };
  }

  return {
    method: "fallback",
    item: normalizeIncomingItem({
      itemId: ref,
      title: "unknown title",
      price: 0,
      description: "",
      publishTime: new Date().toISOString(),
      sellerName: "unknown seller",
      imageCount: 0
    }, sourceType)
  };
}

export function parseItemPayload(text, ref, sourceType = "real") {
  return parseItemPayloadDetailed(text, ref, sourceType).item;
}

export function summarizeRealSource(config) {
  return {
    useFixtures: Boolean(config.useFixtures),
    fixtureDir: config.fixtureDir,
    hasSearchEndpoint: Boolean(config.searchEndpoint),
    hasItemEndpointTemplate: Boolean(config.itemEndpointTemplate),
    hasCookie: Boolean(config.cookie),
    timeoutMs: config.timeoutMs
  };
}
