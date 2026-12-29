const SITE = "https://inspiring-platypus-ac362f.netlify.app";
const SUPABASE_URL = "https://gmiwiorhkotptgjtyrmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_WURwgOFhWX5dwRvOAD3pEw_jGK7kSHA";

const STATIC_URLS = [
  `${SITE}/`,
  `${SITE}/about.html`,
  `${SITE}/contact.html`,
  `${SITE}/editorial-policy.html`,
  `${SITE}/corrections-policy.html`,
  `${SITE}/author.html`,
  ...["national", "international", "maharashtra", "local", "politics", "sports",
    "entertainment", "business", "education", "religion", "technology", "health"]
    .map(slug => `${SITE}/category/${slug}`)
];

function sitemapResponse(xml) {
  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function buildXml(newsItems = []) {
  const entries = [
    ...STATIC_URLS.map(loc => ({ loc, lastmod: null })),
    ...newsItems
      .filter(item => item && item.id)
      .map(item => ({
        loc: `${SITE}/news?id=${encodeURIComponent(item.id)}`,
        lastmod: item.created_at && !Number.isNaN(new Date(item.created_at).getTime())
          ? new Date(item.created_at).toISOString()
          : null
      }))
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(item => `  <url>
    <loc>${item.loc}</loc>
    ${item.lastmod ? `<lastmod>${item.lastmod}</lastmod>` : ""}
  </url>`).join("\n")}
</urlset>`;
}

export async function onRequestGet() {
  try {
    const allNews = [];
    let offset = 0;
    const limit = 1000;

    while (true) {
      const endpoint = new URL(`${SUPABASE_URL}/rest/v1/news`);
      endpoint.searchParams.set("select", "id,created_at");
      endpoint.searchParams.set("status", "eq.published");
      endpoint.searchParams.set("order", "created_at.desc");
      endpoint.searchParams.set("limit", String(limit));
      endpoint.searchParams.set("offset", String(offset));

      const response = await fetch(endpoint.toString(), {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          Accept: "application/json"
        },
        signal: AbortSignal.timeout(12000)
      });

      if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status}`);
      const batch = await response.json();
      if (!Array.isArray(batch)) throw new Error("Supabase returned an invalid response");
      allNews.push(...batch);
      if (batch.length < limit) break;
      offset += limit;
    }

    return sitemapResponse(buildXml(allNews));
  } catch (error) {
    console.error("MA News 24 sitemap fallback:", error);
    return sitemapResponse(buildXml());
  }
}
