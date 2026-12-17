const resolveAbsoluteUrl = (rawUrl, siteUrl) => {
  const value = String(rawUrl || "").trim();
  if (!value || value.toUpperCase() === "X") return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (!siteUrl) return "";
  return `${siteUrl.replace(/\/$/, "")}${value.startsWith("/") ? value : `/${value}`}`;
};

module.exports = {
  resolveAbsoluteUrl,
};