const SITE = "https://inspiring-platypus-ac362f.netlify.app";
const SUPABASE_URL = "https://gmiwiorhkotptgjtyrmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_WURwgOFhWX5dwRvOAD3pEw_jGK7kSHA";

function xmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[ch]);
}

function newsSitemapResponse(stories = []) {
  const entries = stories
    .filter(item => item && item.id && item.title && item.created_at)
    .filter(item => !Number.isNaN(new Date(item.created_at).getTime()))
    .map(item => {
      const loc = `${SITE}/news?id=${encodeURIComponent(item.id)}`;
      const publicationDate = new Date(item.created_at).toISOString();
      return `  <url>
    <loc>${xmlEscape(loc)}</loc>
    <news:news>
      <news:publication>
        <news:name>MA News 24</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${publicationDate}</news:publication_date>
      <news:title>${xmlEscape(item.title)}</news:title>
    </news:news>
  </url>`;
    }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${entries}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function onRequestGet() {
  try {
    const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const endpoint = new URL(`${SUPABASE_URL}/rest/v1/news`);
    endpoint.searchParams.set("select", "id,title,created_at");
    endpoint.searchParams.set("status", "eq.published");
    endpoint.searchParams.set("created_at", `gte.${since}`);
    endpoint.searchParams.set("order", "created_at.desc");
    endpoint.searchParams.set("limit", "1000");

    const response = await fetch(endpoint.toString(), {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(12000)
    });

    if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status}`);
    const stories = await response.json();
    if (!Array.isArray(stories)) throw new Error("Supabase returned an invalid response");
    return newsSitemapResponse(stories);
  } catch (error) {
    console.error("MA News 24 News Sitemap fallback:", error);
    return newsSitemapResponse([]);
  }
}
