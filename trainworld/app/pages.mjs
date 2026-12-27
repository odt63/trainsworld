import { readFileSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";

const version = readFileSync("../data-version.txt", "utf8").trim();
if (!/^[\w.-]+$/.test(version)) throw new Error("Invalid data version");
const data = "https://data.anita.garden/trainworld/";
const head = `<head>
    <meta name="tw-data" content="${data}${version}/">
    <meta name="tw-terrain" content="${data}terrain-world/v2/">`;
const html = readFileSync("dist/index.html", "utf8")
  .replace("<head>", head)
  .replace(/^.*(?:og:image|twitter:image|favicon\.svg).*$/gm, "")
  .replace("https://anita.garden/trainsworld/", "https://train.akioi.dev/")
  .replace("<title>trainsworld</title>", "<title>Tokyo Rail</title>")
  .replaceAll('content="trainsworld"', 'content="Tokyo Rail"');
if (!html.includes(head)) throw new Error("Missing data configuration");
writeFileSync("dist/index.html", html);
for (const file of ["preview.png", "favicon.svg"]) rmSync("dist/" + file, { force: true });
const manifest = JSON.parse(readFileSync("dist/manifest.webmanifest", "utf8"));
manifest.name = manifest.short_name = "Tokyo Rail";
writeFileSync("dist/manifest.webmanifest", JSON.stringify(manifest));

copyFileSync("../../LICENSE", "dist/license.txt");
copyFileSync("../../NOTICE.md", "dist/credits.txt");
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const links = `<p><a href="https://github.com/odt63/trainsworld/tree/${commit}">对应源码</a> ·
<a href="license.txt">AGPL-3.0</a> · <a href="credits.txt">数据来源与许可 / ODbL</a></p>`;
const pages = {
  about: "Tokyo Rail 是基于 Anita Chen 的 TrainsWorld 制作的非官方个人版本。地图 © OpenStreetMap 贡献者、OpenMapTiles，由 OpenFreeMap 提供。",
  privacy: "游戏在浏览器本地保存进度与偏好。Cloudflare 提供网站托管，地图和城市数据来自 OpenFreeMap 与 data.anita.garden。请求会向相应服务发送 IP 地址和所需资源路径。清除本站数据会删除本地进度，请先导出存档。仅在使用个人密钥登录后，本站会将本机存档和名称同步到 Cloudflare D1。会话有效期 30 天。每个本地槽位保留最近 20 个云端版本，退出登录或删除本地槽位不会删除云端副本。",
  terms: "本个人版本按现状提供。代码适用 AGPL-3.0，地图、数据、字体和第三方资源适用各自许可。"
};
for (const [page, description] of Object.entries(pages)) {
  writeFileSync(`dist/${page}.html`, `<!doctype html><html lang="zh"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Tokyo Rail · ${page}</title>
<h1>Tokyo Rail</h1><p>${description}</p>${links}
<a href="privacy.html">隐私</a> · <a href="terms.html">使用条款</a></html>`);
}
