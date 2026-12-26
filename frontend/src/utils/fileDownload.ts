/**
 * Robust file download and document preview utilities for HireCraft AI.
 * Handles authenticated blob retrieval, RFC 5987 content-disposition filenames,
 * fallback URL generation with bearer query tokens, and cross-browser preview/download.
 */

import apiClient, { getAccessToken } from "../api/client";

/**
 * Extract filename from Content-Disposition header.
 * Supports RFC 5987 encoded (filename*=utf-8''...) and standard quoted filenames.
 */
export function extractFilenameFromHeader(header: string | null | undefined, fallback: string): string {
  if (!header) return fallback;

  // 1. Try RFC 5987 filename*
  const rfcMatch = header.match(/filename\*=utf-8''([^;]+)/i);
  if (rfcMatch && rfcMatch[1]) {
    try {
      return decodeURIComponent(rfcMatch[1].trim());
    } catch {
      return rfcMatch[1].trim();
    }
  }

  // 2. Try standard filename="value" or filename=value
  const standardMatch = header.match(/filename=["']?([^"';]+)["']?/i);
  if (standardMatch && standardMatch[1]) {
    return standardMatch[1].trim();
  }

  return fallback;
}

/**
 * Downloads a file via an authenticated blob request.
 * Automatically preserves the server-supplied filename or uses fallbackFilename.
 */
export async function downloadBlobFile(
  url: string,
  fallbackFilename: string = "downloaded_document.pdf"
): Promise<void> {
  try {
    const token = getAccessToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await apiClient.get(url, {
      responseType: "blob",
      headers,
    });

    // Check if the response is actually an error JSON masked as a blob
    if (response.data.type === "application/json") {
      const text = await response.data.text();
      try {
        const json = JSON.parse(text);
        throw new Error(json.detail || json.message || "Failed to download document");
      } catch (err: any) {
        throw new Error(err.message || "Failed to download document");
      }
    }

    const contentDisposition = String(response.headers["content-disposition"] || response.headers["Content-Disposition"] || "");
    const filename = extractFilenameFromHeader(contentDisposition, fallbackFilename);

    const contentType = String(response.headers["content-type"] || "application/octet-stream");
    const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: contentType }));
    const link = document.createElement("a");
    link.href = blobUrl;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
  } catch (err: any) {
    console.error("Error downloading file:", err);
    // Fallback: try direct authenticated URL download in case axios blob failed
    const fallbackUrl = getFileUrlWithToken(url, false);
    const link = document.createElement("a");
    link.href = fallbackUrl;
    link.setAttribute("download", fallbackFilename);
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}

/**
 * Opens a document in a new tab for previewing.
 * Fetches the document as a blob with inline=true and opens an object URL.
 */
export async function previewBlobFile(
  url: string,
  _fallbackFilename: string = "document.pdf"
): Promise<void> {
  try {
    const token = getAccessToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    // Append inline=true to query params
    const separator = url.includes("?") ? "&" : "?";
    const inlineUrl = `${url}${separator}inline=true`;

    const response = await apiClient.get(inlineUrl, {
      responseType: "blob",
      headers,
    });

    if (response.data.type === "application/json") {
      const text = await response.data.text();
      const json = JSON.parse(text);
      throw new Error(json.detail || json.message || "Failed to load document preview");
    }

    const mimeType = String(response.headers["content-type"] || "application/pdf");
    const blob = new Blob([response.data], { type: mimeType });
    const blobUrl = window.URL.createObjectURL(blob);
    window.open(blobUrl, "_blank", "noopener,noreferrer");
  } catch (err: any) {
    console.error("Error previewing file:", err);
    // Fallback to opening direct URL with token query parameter
    const fallbackUrl = getFileUrlWithToken(url, true);
    window.open(fallbackUrl, "_blank", "noopener,noreferrer");
  }
}

/**
 * Returns a direct URL appended with the current access token and optional inline parameter.
 * Used for audio/video players, iframe sources, or fallback download links.
 */
export function getFileUrlWithToken(url: string, inline: boolean = false): string {
  if (!url) return "";
  const token = getAccessToken();
  let normalizedUrl = url.startsWith("/api/v1") ? url : `/api/v1${url.startsWith("/") ? "" : "/"}${url}`;
  const separator = normalizedUrl.includes("?") ? "&" : "?";
  let fullUrl = normalizedUrl;
  if (token) {
    fullUrl += `${separator}token=${encodeURIComponent(token)}`;
  }
  if (inline) {
    const nextSep = fullUrl.includes("?") ? "&" : "?";
    fullUrl += `${nextSep}inline=true`;
  }
  return fullUrl;
}
