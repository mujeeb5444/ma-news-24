const SUPABASE_URL = "https://gmiwiorhkotptgjtyrmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_WURwgOFhWX5dwRvOAD3pEw_jGK7kSHA";
const SITE = "https://inspiring-platypus-ac362f.netlify.app";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}

function cleanDescription(value, maxLength = 180) {
  const text = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\\s+/g, " ")
    .trim();
  if (text.length <= maxLength) return text;
  const shortened = text.slice(0, maxLength).replace(/\\s+\\S*$/, "").trim();
  return (shortened || text.slice(0, maxLength).trim()) + "…";
}

function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString("en-IN")
    : "MA News 24";
}

export async function onRequestGet(context) {
  const asset = await context.next();

  if (!asset.ok) return asset;

  try {
    const apiUrl = new URL(`${SUPABASE_URL}/rest/v1/news`);
    apiUrl.searchParams.set(
      "select",
      "id,category,title,description,image_url,is_breaking,is_featured,created_at"
    );
    apiUrl.searchParams.set("status", "eq.published");
    apiUrl.searchParams.set("order", "created_at.desc");
    apiUrl.searchParams.set("limit", "20");

    const response = await fetch(apiUrl.toString(), {
      headers: { apikey: SUPABASE_KEY },
      signal: AbortSignal.timeout(12000)
    });

    if (!response.ok) return asset;

    const stories = await response.json();
    if (!Array.isArray(stories) || stories.length === 0) return asset;

    const lead = stories.find(story => story.is_featured) || stories[0];
    const focusStories = stories.filter(story => story.id !== lead.id).slice(0, 3);

    const leadHtml = `
      ${lead.is_featured
        ? '<span class="featured-tag">FEATURED NEWS</span>'
        : '<span class="cat">Top story</span>'}
      ${lead.image_url
        ? `<img class="featured-photo" src="${escapeHtml(lead.image_url)}" alt="${escapeHtml(lead.title)}">`
        : ""}
      <span class="cat">${escapeHtml(lead.category || "News")}</span>
      <h1><a class="story-link" href="/news?id=${encodeURIComponent(lead.id)}">${escapeHtml(lead.title || "Latest News")}</a></h1>
      <p>${escapeHtml(cleanDescription(lead.description))}</p>
      <p><a class="read-story" href="/news?id=${encodeURIComponent(lead.id)}">Read full story →</a></p>
      <small>MA News 24 · ${escapeHtml(formatDate(lead.created_at))}</small>
    `;

    const focusHtml = focusStories.length
      ? focusStories.map(story => `
          <div class="item">
            <span class="cat">${escapeHtml(story.category || "News")}</span>
            <h3><a class="story-link" href="/news?id=${encodeURIComponent(story.id)}">${escapeHtml(story.title || "Latest News")}</a></h3>
            <small>${escapeHtml(formatDate(story.created_at))}</small>
          </div>
        `).join("")
      : '<div class="item">More stories coming soon.</div>';

    const listHtml = stories.map(story => {
      const storyUrl = `/news?id=${encodeURIComponent(story.id)}`;
      return `
        <article class="card">
          <span class="cat">${escapeHtml(story.category || "News")}</span>
          <h3><a class="story-link" href="${storyUrl}">${escapeHtml(story.title || "Latest News")}</a></h3>
          ${story.image_url
            ? `<img src="${escapeHtml(story.image_url)}" alt="${escapeHtml(story.title || "News image")}" loading="lazy" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px">`
            : ""}
          <p>${escapeHtml(cleanDescription(story.description))}</p>
          <p><a class="read-story" href="${storyUrl}">Read full story →</a></p>
          <small>${escapeHtml(formatDate(story.created_at))}</small>
        </article>
      `;
    }).join("");

    const itemList = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "name": "Latest news on MA News 24",
      "itemListElement": stories.map((story, index) => ({
        "@type": "ListItem",
        "position": index + 1,
        "url": `${SITE}/news?id=${encodeURIComponent(story.id)}`,
        "name": story.title || "Latest News"
      }))
    };

    let html = await asset.text();

    html = html.replace(
      /<div\b(?=[^>]*\bid=["']lead["'])[^>]*>[\s\S]*?<\/div>/i,
      `<div class="lead" id="lead">${leadHtml}</div>`
    );
    html = html.replace(
      '<div id="focus"><div class="item">Loading latest stories…</div></div>',
      `<div id="focus">${focusHtml}</div>`
    );
    html = html.replace(
      '<div class="grid" id="list"><div class="card">Connecting to the news database…</div></div>',
      `<div class="grid" id="list">${listHtml}</div>`
    );

    const schemaScript =
      `<script type="application/ld+json" id="ma-news-home-itemlist">` +
      JSON.stringify(itemList).replace(/</g, "\\u003c") +
      `</script>`;

    html = html.replace(/<\/head>/i, `  ${schemaScript}\n</head>`);

    const headers = new Headers(asset.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    headers.set("content-type", "text/html; charset=utf-8");
    headers.set("cache-control", "no-store, max-age=0");

    return new Response(html, {
      status: asset.status,
      statusText: asset.statusText,
      headers
    });
  } catch (error) {
    console.error("MA News homepage SEO Error:", error);
    return asset;
  }
}
