const SUPABASE_URL = "https://gmiwiorhkotptgjtyrmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_WURwgOFhWX5dwRvOAD3pEw_jGK7kSHA";

const escapeXml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
})[ch]);

export default async request => {
  const site = new URL(request.url).origin;
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const endpoint = new URL(SUPABASE_URL + "/rest/v1/news");
  endpoint.searchParams.set("select", "id,title,created_at");
  endpoint.searchParams.set("status", "eq.published");
  endpoint.searchParams.set("created_at", "gte." + since);
  endpoint.searchParams.set("order", "created_at.desc");
  endpoint.searchParams.set("limit", "1000");

  let rows = [];
  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error("Supabase HTTP " + response.status);
    rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("Invalid Supabase response");
  } catch (error) {
    console.error("News sitemap error:", error);
  }

  const entries = rows.filter(row => row && row.id && row.title && row.created_at &&
    !Number.isNaN(new Date(row.created_at).getTime())).map(row => {
      const loc = site + "/news.html?id=" + encodeURIComponent(row.id);
      return "  <url><loc>" + escapeXml(loc) + "</loc><news:news>" +
        "<news:publication><news:name>MA News 24</news:name><news:language>en</news:language></news:publication>" +
        "<news:publication_date>" + new Date(row.created_at).toISOString() + "</news:publication_date>" +
        "<news:title>" + escapeXml(row.title) + "</news:title></news:news></url>";
    }).join("\n");

  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ' +
    'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n' +
    entries + '\n</urlset>';
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
};
