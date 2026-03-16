import { AppError } from "../../lib/errors.js";

export async function fetchTextDetailed(url, config) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs ?? 8000);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "user-agent": config.userAgent ?? "xianyu-cli-mvp/0.1",
        cookie: config.cookie ?? ""
      },
      signal: controller.signal
    });

    if (!response.ok) {
      throw new AppError("E_SOURCE_REAL_FETCH_FAILED", `Remote source returned HTTP ${response.status}`, {
        exitCode: 1,
        hint: `Check endpoint availability: ${url}`
      });
    }

    return {
      url,
      status: response.status,
      text: await response.text()
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError("E_SOURCE_REAL_FETCH_FAILED", error.message, {
      exitCode: 1,
      hint: `Unable to fetch ${url}`
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchText(url, config) {
  const result = await fetchTextDetailed(url, config);
  return result.text;
}
