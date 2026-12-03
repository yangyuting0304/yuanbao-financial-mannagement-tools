/* 从 元宝爱财-摸鱼致富.html 的 DEFAULT_CONFIG.watch 原生提取，生成导出清单。
   用法：node .gen_watch_export.js   （清单变动后重跑即可，不要在别处手抄副本） */
const fs = require("fs");
const path = require("path");
const ROOT = __dirname;
const raw = fs.readFileSync(path.join(ROOT, "元宝爱财-摸鱼致富.html"), "utf8");
const html = raw.replace(/\r\n/g, "\n");   // 统一换行，避免 CRLF 导致数组边界定位失败

const start = html.indexOf("  watch: [");
const end = html.indexOf("\n  ]\n};", start);
if (start < 0 || end < 0) throw new Error("watch 数组定位失败，请检查 HTML 结构");
const block = html.slice(start, end);

const rows = [];
let group = "用户分批新增";
for (const line of block.split(/\r?\n/)) {
  const g = line.match(/\/\* === (.+?) === \*\//);
  if (g) {
    const t = g[1];
    group = /A股\s*沪市/.test(t) ? "A股沪市"
          : /A股\s*深市/.test(t) ? "A股深市"
          : /港股/.test(t) ? "港股"
          : "用户分批新增";
    continue;
  }
  const m = line.match(/code:\s*"([^"]+)"\s*,\s*name:\s*"([^"]+)"/);
  if (m) rows.push({ code: m[1], name: m[2], group });
}

function market(code) {
  if (code.startsWith("s_r_hk")) return "港股";
  if (/^s_sh688/.test(code)) return "科创板";
  if (/^s_sh6/.test(code)) return "沪市";
  if (/^s_sz30/.test(code)) return "创业板";
  if (/^s_sz00/.test(code)) return "深市";
  return "其他";
}
function splitCode(code) {
  if (code.startsWith("s_r_hk")) return { pure: code.slice(6), suffix: "HK" };
  if (code.startsWith("s_sh")) return { pure: code.slice(4), suffix: "SH" };
  if (code.startsWith("s_sz")) return { pure: code.slice(4), suffix: "SZ" };
  return { pure: code, suffix: "" };
}
const esc = (v) => '"' + String(v).replace(/"/g, '""') + '"';

/* ---------- CSV（UTF-8 BOM，Excel 双击直接打开；代码带后缀所以前导零不会丢） ---------- */
const header = ["序号", "名称", "代码", "纯代码", "市场", "App内部代码", "分组"];
const csv = [header.map(esc).join(",")];
rows.forEach((r, i) => {
  const s = splitCode(r.code);
  csv.push([
    i + 1,
    r.name,
    s.suffix ? s.pure + "." + s.suffix : s.pure,
    "\t" + s.pure,           // 前导 tab 强制 Excel 按文本读，保住 000021 这类前导零
    market(r.code),
    r.code,
    r.group
  ].map(esc).join(","));
});
const csvPath = path.join(ROOT, "元宝爱财-自选股清单.csv");
/* 单文件被占用（Excel / 预览面板正打开）时不要整体崩掉。
   Windows 上常见「可改名但不可覆盖写」的共享锁，用改名让路再写来绕过。 */
function safeWrite(p, data) {
  try { fs.writeFileSync(p, data, "utf8"); return true; }
  catch (e) {
    if (e.code !== "EPERM" && e.code !== "EBUSY" && e.code !== "EACCES") {
      console.log("  [跳过] " + path.basename(p) + " 写入失败：" + e.message); return false;
    }
  }
  const bak = p + ".bak";
  try {
    try { fs.unlinkSync(bak); } catch (_) {}
    let moved = false;
    try { fs.renameSync(p, bak); moved = true; } catch (_) {}
    fs.writeFileSync(p, data, "utf8");
    if (moved) { try { fs.unlinkSync(bak); } catch (_) {} }
    console.log("  [已绕过占用] " + path.basename(p));
    return true;
  } catch (e2) {
    try { if (fs.existsSync(bak) && !fs.existsSync(p)) fs.renameSync(bak, p); } catch (_) {}
    console.log("  [跳过] " + path.basename(p) + " 写入失败：" + e2.code + "（关掉占用它的程序后重跑）");
    return false;
  }
}
safeWrite(csvPath, "\uFEFF" + csv.join("\r\n") + "\r\n");

/* ---------- Markdown（方便贴文档 / 直接阅读） ---------- */
const counts = {};
rows.forEach((r) => { counts[r.group] = (counts[r.group] || 0) + 1; });
const countLine = Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(" / ");
const md = [];
md.push("# 元宝爱财 · 内置自选股清单");
md.push("");
md.push("> 数据来源：`元宝爱财-摸鱼致富.html` 的 `DEFAULT_CONFIG.watch`（从代码原生提取，非人工抄录）");
md.push(`> 导出日期：${new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)} ｜ 共 **${rows.length}** 只 ｜ ${countLine}`);
md.push("");
md.push("## 完整清单");
md.push("");
md.push("| 序号 | 名称 | 代码 | 市场 | 分组 |");
md.push("|---:|---|---|---|---|");
rows.forEach((r, i) => {
  const s = splitCode(r.code);
  md.push(`| ${i + 1} | ${r.name} | \`${s.suffix ? s.pure + "." + s.suffix : s.pure}\` | ${market(r.code)} | ${r.group} |`);
});
md.push("");
md.push("## 纯代码清单（整段可复制，用于批量导入）");
md.push("");
md.push("```");
md.push(rows.map((r) => splitCode(r.code).pure).join(","));
md.push("```");
md.push("");
md.push("## 说明");
md.push("");
md.push("- **代码**列带市场后缀（`000021.SZ` / `688808.SH` / `00700.HK`），Wind / 同花顺 / 雪球通用；纯 6 位见上一段。");
md.push("- **纯代码**列在 CSV 里带前导制表符，是故意的：强制 Excel 按文本读取，避免 `000021` 被吞成 `21`。");
md.push("- **App内部代码**列是盯盘工具内部用的腾讯行情标识，导入其他软件时不需要。");
md.push("- 这是**内置默认清单**。你在手机上自己增删/拖拽过的顺序存在浏览器 `localStorage` 的 `CFG.watch` 里，不在本表；默认清单只作兜底。");
md.push("- 清单变动后重跑 `node .gen_watch_export.js` 即可重新生成，不要在别处维护副本。");
md.push("");
const mdPath = path.join(ROOT, "元宝爱财-自选股清单.md");
safeWrite(mdPath, md.join("\n"));

/* ---------- 自检 ---------- */
const dup = rows.length - new Set(rows.map((r) => r.code)).size;
console.log("总条数:", rows.length);
console.log("分组:", countLine);
console.log("重复代码:", dup, dup === 0 ? "OK" : "ERROR");
console.log(" markets:", JSON.stringify(rows.reduce((a, r) => { const m = market(r.code); a[m] = (a[m] || 0) + 1; return a; }, {})));
console.log("末 4 只:", rows.slice(-4).map((r) => r.name + " " + r.code).join(" | "));
console.log("输出:", csvPath, mdPath);
