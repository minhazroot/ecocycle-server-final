export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}
export function assert(condition, status, message) {
  if (!condition) throw new HttpError(status, message);
}
export const escapeRegex = (str) =>
  String(str).replace(/[.*+?^$${}()|[\]\\]/g, "\\$&");
export function paging(query) {
  return {
    page: Math.max(1, Math.min(10000, parseInt(query.page) || 1)),
    limit: Math.max(1, Math.min(100, parseInt(query.limit) || 10)),
  };
}
