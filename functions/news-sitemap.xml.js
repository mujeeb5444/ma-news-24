const SITE = "https://ma-news-24.pages.dev";
const SUPABASE_URL = "https://gmiwiorhkotptgjtyrmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_WURwgOFhWX5dwRvOAD3pEw_jGK7kSHA";

function xmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;"
  })[ch]);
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
        Authorization: `Bearer ${SUPABASE_KEY}`
      }
    });

    if (!response.ok) throw new Error("Supabase news sitemap request failed");

    const stories = await response.json();
    const urls = (Array.isArray(stories) ? stories : [])
      .filter(item => item.id && item.title && item.created_at)
      .filter(item => !Number.isNaN(new Date(item.created_at).getTime()));

    const entries = urls.map(item => {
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
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=300"
      }
    });
  } catch (error) {
    console.error("MA News 24 News Sitemap Error:", error);
    return new Response("News sitemap generation failed", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
