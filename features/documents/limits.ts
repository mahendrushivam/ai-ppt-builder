/** Document limits (plan §9, D42). Shared by the editor, the server's validation and the UI's messages. */
export const DOCUMENT_LIMITS = {
  title: 200,
  /** D42 (review 3): at most 25 pages per document in Phase 3. */
  pages: 25,
  jsonBytes: 2_000_000,
  images: 200,
  charts: 50,
  tableColumns: 20,
  tableRows: 500,
  textNode: 10_000,
  caption: 300,
  alt: 300,
  href: 2000,
  headerFooterText: 120,
  indent: 8,
  cellSpan: 20,
} as const;

export const ASSET_LIMITS = {
  bytes: 5 * 1024 * 1024,
  /** Per user, across all their images. */
  quotaBytes: 200 * 1024 * 1024,
  maxDimension: 20_000,
} as const;

/** Documents listed per page. */
export const DOCUMENTS_PAGE_SIZE = 12;
