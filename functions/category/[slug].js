const SITE = "https://ma-news-24.pages.dev";
const SUPABASE_URL = "https://gmiwiorhkotptgjtyrmp.supabase.co";
const SUPABASE_KEY = "sb_publishable_WURwgOFhWX5dwRvOAD3pEw_jGK7kSHA";
const CATEGORIES = {
  national: "National", international: "International", maharashtra: "Maharashtra",
  local: "Local", politics: "Politics", sports: "Sports", entertainment: "Entertainment",
  business: "Business", education: "Education", religion: "Religion", technology: "Technology", health: "Health"
};
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clean = v => String(v ?? "").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
export async function onRequestGet({ request, params }) {
  const slug = String(params.slug || "").toLowerCase();
  const category = CATEGORIES[slug];
  if (!category) return new Response("Category not found", {status:404,headers:{"Content-Type":"text/plain; charset=utf-8","X-Robots-Tag":"noindex"}});
  try {
    const url = new URL(SUPABASE_URL + "/rest/v1/news");
    url.search = new URLSearchParams({select:"id,title,description,image_url,category,created_at",status:"eq.published",category:"eq."+category,order:"created_at.desc",limit:"50"}).toString();
    const response = await fetch(url, {headers:{apikey:SUPABASE_KEY},signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw new Error("News query failed");
    const stories = await response.json();
    if (!Array.isArray(stories)) throw new Error("Invalid news response");
    const canonical = SITE + "/category/" + slug;
    const cards = stories.map(s => `<article class="card"><a href="/news?id=${encodeURIComponent(s.id)}">${s.image_url ? `<img src="${esc(s.image_url)}" alt="${esc(s.title)}" loading="lazy" decoding="async">` : ""}<span class="cat">${esc(category)}</span><h2>${esc(s.title)}</h2><p>${esc(clean(s.description).slice(0,190))}</p><time datetime="${esc(s.created_at)}">${new Date(s.created_at).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"})}</time></a></article>`).join("");
    const description = "Latest "+category+" news, updates and headlines from India on MA News 24.";
    const itemList = {"@context":"https://schema.org","@type":"CollectionPage","name":category+" News | MA News 24","description":description,"url":canonical,"mainEntity":{"@type":"ItemList","itemListElement":stories.map((s,i)=>({"@type":"ListItem","position":i+1,"url":SITE+"/news?id="+encodeURIComponent(s.id),"name":s.title}))}};
    const body = `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(category)} News | MA News 24</title><meta name="description" content="${esc(description)}"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="MA News 24"><meta property="og:title" content="${esc(category)} News | MA News 24"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}"><meta name="twitter:card" content="summary_large_image"><script async src="https://www.googletagmanager.com/gtag/js?id=G-P8ZX3DNWG1"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-P8ZX3DNWG1');</script><script type="application/ld+json">${JSON.stringify(itemList).replace(/</g,"\\u003c")}</script><style>*{box-sizing:border-box}body{margin:0;background:#f6f8fc;color:#101828;font:16px/1.6 Arial,sans-serif}.wrap{max-width:1100px;margin:auto;padding:22px 18px}header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:24px}.logo{font-size:27px;font-weight:800;color:#0b4bd6;text-decoration:none}h1{font-size:clamp(28px,5vw,42px);margin:14px 0 6px}.intro{color:#667085;margin-bottom:24px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:18px}.card{background:white;border:1px solid #dde3ee;border-radius:14px;padding:16px;overflow:hidden}.card img{width:100%;height:190px;object-fit:cover;border-radius:9px}.card a{color:inherit;text-decoration:none}.card h2{font-size:20px;line-height:1.3;margin:8px 0}.card p{color:#475467}.cat{color:#175cd3;font-size:12px;font-weight:700;text-transform:uppercase}.card time{font-size:13px;color:#667085}.back{color:#175cd3;text-decoration:none;font-weight:700}.empty{padding:25px;background:white;border-radius:12px;color:#667085}</style></head><body><main class="wrap"><header><a class="logo" href="/">MA News 24</a><a class="back" href="/">← Home</a></header><h1>${esc(category)} News</h1><p class="intro">${esc(description)}</p><section class="grid">${cards || '<p class="empty">No published stories in this category yet. Please check back soon.</p>'}</section></main></body></html>`;
    return new Response(body,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=120"}});
  } catch (e) {
    return new Response("Unable to load category news right now.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Retry-After":"300"}});
  }
}
