import { readFile, writeFile, mkdir } from "node:fs/promises";

const SITE = "https://senvor.dev";
const FIVERR = "https://www.fiverr.com/senvor/build-a-responsive-website-for-your-business-or-portfolio";
const projects = JSON.parse(await readFile("projects.json", "utf8"));
const template = await readFile("project.template.html", "utf8");

// Escape text so a stray < or " can't break the HTML.
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Which animated pixel hero a project without a photo gets.
// A construction sign for projects that aren't done yet: no picture until there is something real to show.
const SOON = `<svg class="soon-art" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="bpS" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#cfe3ff" stroke-opacity=".08"/></pattern><pattern id="bpL" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M80 0H0V80" fill="none" stroke="#cfe3ff" stroke-opacity=".16"/></pattern><pattern id="bpH" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="#ffc42e"/><rect x="5" width="5" height="10" fill="#e0a400"/></pattern></defs><rect width="320" height="180" fill="#0f2340"/><rect width="320" height="180" fill="url(#bpS)"/><rect width="320" height="180" fill="url(#bpL)"/><rect x="108" y="26" width="104" height="64" rx="10" fill="#cfe3ff" fill-opacity=".04" stroke="#9cc3ff" stroke-opacity=".75" stroke-width="1.5" stroke-dasharray="6 5"/><path d="M100 26v64M96 26h8M96 90h8M108 98h104M108 94v8M212 94v8" stroke="#9cc3ff" stroke-opacity=".45" stroke-width="1"/><path d="M142 72a18 18 0 0 1 36 0z" fill="#ffc42e"/><path d="M160 54v18" stroke="#0f2340" stroke-width="2.5" stroke-opacity=".35"/><rect x="136" y="71" width="48" height="6" rx="3" fill="#e0a400"/><text x="160" y="128" text-anchor="middle" font-family="'Bricolage Grotesque',Inter,system-ui,sans-serif" font-weight="700" font-size="22" fill="#eaf2ff">Coming soon</text><rect x="118" y="142" width="84" height="8" rx="4" fill="#cfe3ff" fill-opacity=".14"/><rect x="118" y="142" width="38" height="8" rx="4" fill="url(#bpH)"/></svg>`;
// Card picture: the project's own hero image (a render for hardware, a clean screenshot for software), or the sign.
const cardMedia = (q) => q.image
  ? `<img src="${esc(q.image)}" alt="${esc(q.title)}"${q.category === "Hardware" ? "" : ' class="shot"'} loading="lazy" decoding="async">`
  : `<span class="tile soon">${SOON}<b>Coming soon</b></span>`;
const has = (v) => v && v.trim() && v.trim() !== "TODO";

await Promise.all(projects.map((p, i) => {
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const actions = [
    p.live && `<a class="primary" href="${esc(p.live)}" target="_blank" rel="noopener">Open live site ↗</a>`,
    `<a ${p.live ? "" : 'class="primary" '}href="https://github.com/Senvor/${esc(p.repo)}" target="_blank" rel="noopener">View repository ↗</a>`,
  ].filter(Boolean).join("");
  const secs = [["What I built", p.built], ["Where I got stuck", p.stuck], ["What I learned", p.learned]].filter(([, v]) => has(v));
  const n = secs.length;
  const values = {
    title: esc(p.title),
    tagline: esc(p.tagline),
    category: esc(p.category ?? "Project"),
    // Done projects carry no status tag.
    statusPill: p.status ? `<span class="pill">${esc(p.status)}</span>` : "",
    repo: esc(p.repo),
    url: `${SITE}/projects/${p.slug}/`,
    ogImage: SITE + (p.og ?? p.image ?? "/assets/og.jpg"),
    actions,
    // Not done yet: a construction sign. Done: a clean picture of the project.
    hero: p.status || !p.image
      ? `<div class="pj-hero soon" role="img" aria-label="Coming soon: ${esc(p.title)} is still being built">${SOON}<b>Coming soon</b><small>${p.status === "up next" ? "Just an idea so far" : "Still being built"}</small></div>`
      : `<figure class="pj-hero"><img src="${esc(p.image)}" alt="${esc(p.title)}" data-zoom></figure>`,
    statusText: esc(p.status ? p.status[0].toUpperCase() + p.status.slice(1) : "Shipped"),
    toolCount: p.stack.length ? String(p.stack.length) : "—",
    demo: p.live
      ? `<section class="pj-demo"><h2><i>${String(n + 1).padStart(2, "0")}</i>Try it live</h2>` +
        `<div class="pj-frame" data-src="${esc(p.live)}"><button type="button">▶ Load the live demo</button><small>Runs ${esc(p.live.replace("https://", ""))} right here${p.slug === "sound-galaxy" ? ". Click inside it to turn on your mic" : ""}.</small></div></section>`
      : "",
    more: (() => {
      const same = projects.filter((q) => q.slug !== p.slug && q.category === p.category);
      const pool = [...same, ...projects.filter((q) => q.slug !== p.slug && q.category !== p.category)].slice(0, 3);
      return `<section class="pj-more"><h2>More ${same.length ? esc(p.category.toLowerCase()) + " " : ""}projects</h2><div class="pj-cards">` +
        pool.map((q) => `<a href="/projects/${q.slug}/">` +
          cardMedia(q) +
          `<b>${esc(q.title)}</b><small>${esc(q.tagline)}</small></a>`).join("") + `</div></section>`;
    })(),
    sections: secs.map(([h, v], k) => `<section><h2><i>${String(k + 1).padStart(2, "0")}</i>${h}</h2><p>${esc(v)}</p></section>`).join("\n      "),
    gallery: p.gallery?.length
      ? `<section><h2>Gallery</h2><div class="pj-gallery" style="--n:${Math.min(p.gallery.length, 4)}">` +
        p.gallery.map(([src, cap]) => `<figure><img src="${esc(src)}" alt="${esc(cap)}" loading="lazy" data-zoom><figcaption>${esc(cap)}</figcaption></figure>`).join("") +
        `</div></section>`
      : "",
    stackBlock: p.stack.length
      ? `<dl><dt>Built with</dt><dd><ul class="chips">${p.stack.map((s) => `<li class="solid">${esc(s)}</li>`).join("")}</ul></dd></dl>`
      : "",
    hire: p.category === "Web"
      ? `<div class="pj-hire"><p>Want a fast, responsive site like this for your business?</p><a href="${FIVERR}" target="_blank" rel="noopener">Hire me on Fiverr ↗</a></div>`
      : "",
    prevNext:
      `<a rel="prev" href="/projects/${prev.slug}/"><small>← Previous</small><b>${esc(prev.title)}</b></a>` +
      `<a class="next" rel="next" href="/projects/${next.slug}/"><small>Next →</small><b>${esc(next.title)}</b></a>`,
  };

  let html = template;
  for (const [key, val] of Object.entries(values)) {
    // Function replacer on purpose: a plain string would treat "$&" or "$1" in the text as special patterns.
    html = html.replaceAll(`{{${key}}}`, () => val);
  }
  // Empty placeholders leave whitespace-only lines; tidy them so the output has no trailing spaces.
  html = html.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
  return mkdir(`projects/${p.slug}`, { recursive: true })
    .then(() => writeFile(`projects/${p.slug}/index.html`, html));
}));

// Sitemap for search engines.
const lastmod = new Date().toISOString().slice(0, 10);
const urls = [`${SITE}/`, ...projects.map((p) => `${SITE}/projects/${p.slug}/`)];
await writeFile("sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${u}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n") + `\n</urlset>\n`);
console.log(`Built ${projects.length} project pages + sitemap.xml`);
