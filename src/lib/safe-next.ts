/** Only same-site paths: "/x" but never "//host" or "/\\host". */
export const safeNext = (v: unknown) => (typeof v === "string" && /^\/(?![\/\\])/.test(v) ? v : "/dashboard");
