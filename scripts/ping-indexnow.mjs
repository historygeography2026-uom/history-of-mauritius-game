/**
 * Notify IndexNow (Bing, Microsoft Copilot, ChatGPT Search, Yandex, Seznam, Naver, Yep)
 * of all canonical URLs in https://www.grade6hg.com/sitemap.xml.
 *
 * Run after deployment: node scripts/ping-indexnow.mjs
 */
const SITE_HOST = "www.grade6hg.com"
const SITE_URL = `https://${SITE_HOST}`
const INDEXNOW_KEY = "7c3aed66a8b24f1e9d04c1b7e5f29a31"

async function run() {
  const keyUrl = `${SITE_URL}/${INDEXNOW_KEY}.txt`
  const keyRes = await fetch(keyUrl)
  if (!keyRes.ok) {
    throw new Error(`Key file not live yet at ${keyUrl} (HTTP ${keyRes.status})`)
  }
  const keyBody = (await keyRes.text()).trim()
  if (keyBody !== INDEXNOW_KEY) {
    throw new Error(`Key mismatch at ${keyUrl}`)
  }

  const smRes = await fetch(`${SITE_URL}/sitemap.xml`)
  if (!smRes.ok) throw new Error(`Failed to fetch sitemap.xml (HTTP ${smRes.status})`)
  const xml = await smRes.text()
  const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1].trim())
  if (!urls.length) throw new Error("No URLs found in sitemap.xml")

  const payload = {
    host: SITE_HOST,
    key: INDEXNOW_KEY,
    keyLocation: keyUrl,
    urlList: urls,
  }

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  })

  console.log(`IndexNow status: ${res.status} (${res.statusText}) for ${urls.length} URLs`)
  const body = await res.text().catch(() => "")
  if (body) console.log(body)
  if (!res.ok && res.status !== 202) process.exit(1)
}

run().catch((err) => {
  console.error("IndexNow ping failed:", err.message)
  process.exit(1)
})
