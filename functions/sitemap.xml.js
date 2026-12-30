export async function onRequest(context) {
    const { request, env } = context;
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    const baseUrl = `https://${hostname}`;
    const API_BASE = "https://api.worker.mm-cp.uk";

    function formatDate(dateString) {
        try {
            if (!dateString) return new Date().toISOString().split("T")[0];
            const d = new Date(dateString);
            if (!isNaN(d.getTime())) return d.toISOString().split("T")[0];
        } catch (e) { }
        return new Date().toISOString().split("T")[0];
    }

    function resolveImageUrl(value) {
        if (!value) return "";
        const imageUrl = String(value).trim();
        if (!imageUrl) return "";
        if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) return imageUrl;
        if (imageUrl.startsWith("/")) return `${API_BASE}${imageUrl}`;
        return `${API_BASE}/api/files/${encodeURIComponent(imageUrl)}`;
    }

    function escapeXml(value) {
        return String(value || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\"/g, "&quot;")
            .replace(/'/g, "&apos;");
    }

    try {
        const releasesRes = await env.DB.prepare(
            `SELECT id, updated_at, created_at, cover_url
             FROM releases
             WHERE LOWER(status) IN ('direct', 'livrée', 'livree')
             ORDER BY created_at DESC`
        ).all();
        const releases = releasesRes.results || [];

        const artistsRes = await env.DB.prepare(
            `SELECT DISTINCT a.id, a.created_at, a.photo, a.banner_url, a.logo_url
             FROM artists a
             JOIN releases r ON (r.user_uid = a.user_uid OR LOWER(r.artist_name) = LOWER(a.name))
             WHERE LOWER(r.status) IN ('direct', 'livrée', 'livree')
             ORDER BY a.created_at DESC`
        ).all();
        const artists = artistsRes.results || [];

        let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
        xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

        xml += `  <url>\n`;
        xml += `    <loc>${baseUrl}/</loc>\n`;
        xml += `    <changefreq>daily</changefreq>\n`;
        xml += `    <priority>1.0</priority>\n`;
        xml += `  </url>\n`;

        for (const row of releases) {
            const lastmod = formatDate(row.updated_at || row.created_at);
            const cover = resolveImageUrl(row.cover_url);

            xml += `  <url>\n`;
            xml += `    <loc>${baseUrl}/sortie.html?id=${row.id}</loc>\n`;
            xml += `    <lastmod>${lastmod}</lastmod>\n`;
            xml += `    <changefreq>weekly</changefreq>\n`;
            xml += `    <priority>0.8</priority>\n`;
            if (cover) {
                xml += `    <image:image>\n`;
                xml += `      <image:loc>${escapeXml(cover)}</image:loc>\n`;
                xml += `    </image:image>\n`;
            }
            xml += `  </url>\n`;
        }

        for (const row of artists) {
            const lastmod = formatDate(row.created_at);
            const images = [row.photo, row.logo_url, row.banner_url]
                .map(resolveImageUrl)
                .filter(Boolean);

            xml += `  <url>\n`;
            xml += `    <loc>${baseUrl}/artiste.html?id=${row.id}</loc>\n`;
            xml += `    <lastmod>${lastmod}</lastmod>\n`;
            xml += `    <changefreq>weekly</changefreq>\n`;
            xml += `    <priority>0.7</priority>\n`;
            for (const image of images) {
                xml += `    <image:image>\n`;
                xml += `      <image:loc>${escapeXml(image)}</image:loc>\n`;
                xml += `    </image:image>\n`;
            }
            xml += `  </url>\n`;
        }

        xml += `</urlset>`;

        return new Response(xml, {
            status: 200,
            headers: {
                "Content-Type": "application/xml; charset=utf-8",
                "Cache-Control": "public, max-age=3600",
                "Access-Control-Allow-Origin": "*"
            }
        });
    } catch (err) {
        return new Response(`<error>${err.message}</error>`, {
            status: 500,
            headers: { "Content-Type": "application/xml; charset=utf-8" }
        });
    }
}
