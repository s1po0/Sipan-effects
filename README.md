# سیپان ئیفێکتس · Sipan Effects — ستۆدیۆی ڤیدیۆی کوردی + MCP

بەرنامەیەکی **تەواو نوێ** (لە جیاتی شەترەنجی نەورۆز): ستۆدیۆی دەستکاری ڤیدیۆی کوردی بە
ڕووکاری Sorani RTL و UI/UXـی تەواو جیاواز، کە **AI agent دەتوانێت بە تەواوی کۆنترۆڵی بکات
لە ڕێگەی MCP (Model Context Protocol)** ـەوە — پڕۆژە دروستکردن، زیادکردنی کلێپ، بڕین و
دابەشکردن، دەق و ژێرنووسی کوردی، فلتەر، کاریگەری، گۆڕەپێ (transition)، دەنگ و مۆسیقا،
پڕێسێت، پیشاندانی چوارچێوە و هەناردەکردن.

> بڕیاری پلاتفۆرم: وێب + PWA لە ئێستادا (خێرا، دەکرێتە بەرنامەی مۆبایل بە Capacitor لە
> هەمان کۆددا — سەیری بەشی Android بکە).

## کارپێکردن

```bash
npm install
npm run dev     # ستۆدیۆ: http://0.0.0.0:5173
npm run mcp     # MCP server (HTTP): http://0.0.0.0:8787/mcp — لە ترمیناڵێکی تر
```

- ستۆدیۆکە بە ڕێگای تیڕاز (proxy) بە ڕێگای ڕێڕەوی ناوخۆیی `/api/mcp` قسە لەگەڵ MCP دەکات،
  بۆیە لە لایڤ-پریڤیودا کارێکی بێ گرفتەوە دەکات.

دوو ترمیناڵ پێویستە (dev + mcp) تاکو پانێڵی «MCP کۆنترۆڵی AI» لە ستۆدیۆدا کار بکات.
بێ MCP ئۆفلاینیش ستۆدیۆکە بە تەواوی کاردەکات و پڕۆژەکە لە وێبگەڕەکەدا پاشەکەوت دەبێت.

## چی لە ستۆدیۆکەدا هەیە؟

- **هێنانی میدیا + دراگ و درۆپ**: فایلی ڤیدیۆ/وێنە لە مۆبایلەکەتەوە؛ بۆ نموونەیش چەندین
  دیمۆی کێشراوی زاگرۆس (بەیانی، غروب، شەوە ئەستێرەدار، ئاسمانی هەولێر) ئامادەن.
- **هێڵی کاتی (Timeline)**: ڕاستکردنەوە، ترێم، خێرایی (0.25×–3×)، دەنگ، ڕووناکی، قەبارە و
  شوێن، دابەشکردن لە کاتی پەخش، کۆپی، جووڵان و سڕینەوە.
- **دەق و ژێرنووسی کوردی**: دەقی سەر ڤیدیۆ بە ئانیمەیشنی (پۆپ/سلاید/تێپەڕبوون)، ژێرنووسی
  کوردی بە کات.
- **فلتەر و کاریگەری و ڕەنگ**: ١٢ فلتەر (سینەمایی، غروبی نەورۆز، ڤینتاژ…)، ٦ پڕێسێتی
  ئامادە، ٦ کاریگەری (ڤینیێت، دەنگۆک، درەوشانەوە، شریتی سینەما…)، ڕێکخستنی ڕەنگ.
- **مرۆڤی سێ-ڕەهەندی (کارەکتەر 3D)**: ٨ مرۆڤی لووپۆلی لە مۆدێڵی GLB ـی «Lowpoly People +
  Waldo» ـی Loïc Norgeot (CC-BY 4.0، بروانە `public/models/CREDITS.txt`) دەخەیتە سەر
  ڤیدیۆکە. فیزیای کەوتن و هەڵگەڕە (gravity/bounce/spin)، ڕۆیشتن یان وەستان، و گۆڕینی
  ڕەنگی پێست، قژ، چاو، کراس، پانتۆڵ و پێڵاو — لە پانێڵی «کارەکتەر 3D» لە هەناردەشدا دەردەچن.
- **ڕەنگ و دەنگ**: قەبارەی ئاسۆیی 16:9 / ڕیڵز 9:16 / چوارگۆشە 1:1، مۆسیقا و بەرزی دەنگی.
- **هەناردەکردن (Export)**: ڕێکخستنی ستۆدیۆکە خۆی ڤیدیۆی تەواو (بە دەق و فلتەر و ژێرنووسەوە)
  دەردەهێنێت بۆ دابەزاندن (webm/mp4 بەپێی وێبگەڕ).
- **JSON import/export** بۆ پڕۆژە — agent دەتوانێت پڕۆژەی ستۆدیۆ ببات و دەستکاری بکات.

## MCP — کۆنترۆڵی تەواوی agent لەسەر ڤیدیۆکە

سیروێری MCP (٤٥ ئامراز) هەمان مۆدێلی پڕۆژەی ستۆدیۆکە بەڕێوە دەبات:

| گروپ | ئامرازەکان |
|---|---|
| بینین | `get_project` · `get_summary` · `list_catalog` · `render_preview` (وێنەی SVGی چوارچێوە) |
| پڕۆژە | `create_project` · `reset_project` · `set_meta` · `import_project` · snapshots |
| کلێپ | `add_clip` · `update_clip` · `split_clip` · `duplicate_clip` · `move_clip` · `remove_clip` |
| دەق و ژێرنووس | `add_text`/`update_text`/`remove_text` · `add_caption`/`update_caption`/`remove_caption` |
| ڕووخسار و دەنگ | `set_filter` · `set_adjustments` · `set_effect` · `set_transition` · `set_audio` · `apply_preset` |
| مرۆڤی 3D | `list_people` · `add_character` · `update_character` · `remove_character` |
| جووڵە و نیشانە | `set_keyframe` · `remove_keyframe` · `list_keyframes` · `set_caption_style` · `set_track_visibility` · `add_marker`/`update_marker`/`remove_marker` |
| دەرچوون و پاراستن | `export_manifest` (ffmpeg) · `validate_project` · `undo` · `redo` |

Resources: ‏`sipan://project` · ‏`sipan://project/summary` · ‏`sipan://catalog` ·
‏`sipan://preview/{time}` — Prompts: ‏`make-kurdish-video` · ‏`improve-video` · ‏`animate-with-keyframes` ·
‏`add-kurdish-captions`.

## بیرۆکەکان لە OpenCut ـەوە هێنران

فیچرە گەورەکانی [OpenCut](https://github.com/opencut-app/opencut) (و کلاسیکی) بینیمان و
بە شێوازی خۆمان بۆ Sipan Effects جێبەجێمان کرد — کۆدی خۆیان نەگواستراوەتەوە، بیرۆکەکانن:

- **Keyframe animations**: لەسەر ڕووناکی/قەبارە/شوێن/سووڕانەوەی کلێپ، بە هێڵی کیفریم لە
  timelineـەکەدا و interpolationـی نەرمی (smoothstep) — لە preview، هەناردەکردن و
  `render_preview`ـی MCPـدا هەر یەک.
- **Masks**: هێلکەیی، ئەڵماس، سێگۆشە، دڵ، ئەستێرە بۆ کلێپەکان (و crop و rotation و flip و
  fit و background-blur).
- **Timelineی پیشەگەری**: ڕابکێشە و جووڵان (clip/text/caption)، snapping بە کەنار و کاتی
  پەخش، زۆوم و «گونجان»، waveformـی ڕاستەقینە لە دەنگی فایلەکان، markers/bookmarks.
- **Track visibility**: شاراندن/پیشاندانی ڤیدیۆ/دەق/ژێرنووس لە timeline و لە MCPـەوە.
- **Direct manipulation**: دەقەکان و کلێپەکە ڕاستەوخۆ لەسەر سەحنەکە ڕابکێشە و بجووڵێنە.
- **کتێبخانەی میدیا + قالبە دەق** ئامادەکان بە border و shadow.
- **ستایلی ژێرنووس**: پلاک، کارائۆکە (وشە بەپێی کات ڕووناک دەبێت)، گەورە، مینیماڵ.
- **Export settings**: قەبارەی دەرچوون (720p/1080p/سەرچاوە) و هەڵبژاردنی burn-inـی دەق/ژێرنووس.
- **کورتبڕەکانی کیبۆرد**: Space، J/K/L (خێرایی دواوە/پێشەوە)، فریم بە فریم، M بۆ مارکەر،
  Ctrl+Z/Y/S — بە مۆداڵی ڕێنماییشەوە.
- **پڕۆژەکانم**: پاشەکەوتکردنی چەند پڕۆژەیەک لە ئامێرەکەدا.

OpenCutـی نوێ خۆی MCP server و Editor APIـی لە پلاندایە — Sipan Effects ئەوە لە ئێستادا هەیە.

### بەستنەوە بە Claude / Cursor / ChatGPT / هەر MCP clientـێک

**stdio (Claude Desktop / Claude Code)** — پاشەکەوتی فایل تەواو (state لە
`mcp-server/state/project.json`):

```json
{
  "mcpServers": {
    "sipan-effects": {
      "command": "node",
      "args": ["…/Sipan-effects/mcp-server/index.mjs", "--stdio"]
    }
  }
}
```

**HTTP لەخۆیەوە** (`npm run mcp`):

```json
{
  "mcpServers": {
    "sipan-effects": { "type": "http", "url": "http://localhost:8787/mcp" }
  }
}
```

**ئۆنلاین لەسەر Vercel** (فولدەری `mcp-vercel/` وەک دەستکەوتێکی جیا deploy بکە):
‏`https://<your-mcp-domain>/api/mcp` — پاشەکەوتەکەی memoryـە لەسەر instance گەرم؛
بۆ پڕۆژەی بەردەوام local server بەکاربهێنە.

### ستۆدیۆ ⇄ MCP هاوکاتکردن

لە ستۆدیۆکەدا دوگمەی **«MCP کۆنترۆڵی AI»** بکەوە:
- «ئەیجێنت: ڤیدیۆی نەورۆز دروست بکە» — نموونەیەکی زیندوو: agent بە تەنها بە ئامرازەکانی MCP
  ڤیدیۆیەکی کوردی دروست دەکات و لە ستۆدیۆدا بار دەبێت.
- «لە MCP وەربگرە / بۆ MCP بنێرە» — دەستی هاوردە/هەناردەی پڕۆژە.
- «هاوکاتکردنی زیندوو» — هەر گۆڕانکارییەکی agent (بەپێی revision) خۆکار دەچێتە ناو
  ستۆدیۆکەوە.

## پێکهاتە

```
src/
  types.ts              مۆدێلی پڕۆژە (هاوبەش لەگەڵ MCP)
  model/catalog.ts      فلتەر/کاریگەری/پڕێسێت/دیمۆ + normalize
  scene/demoScene.ts    دیمۆی زاگرۆس (canvas زیندوو)
  store/useStudioStore.ts  دۆخی ستۆدیۆ (Zustand) + پاشەکەوت
  ui/                   TopBar · Preview · Timeline · Panels · McpPanel
  mcp/client.ts         MCP client ـی وێب (ڕێڕەوی /api)
mcp-server/
  core.mjs              دڵی MCP: ٤١ ئامراز (پاک، بێ I/O)
  index.mjs             transport: stdio + Streamable HTTP + پاشەکەوتی state
mcp-vercel/api/mcp.mjs  endpoint ی ئۆنلاین (JSON-RPC بێ dependency)
```

## Android (APK)

پڕۆژەکە بە [Capacitor](https://capacitorjs.com) وەک ئەپی Android پێچراوەتەوە:

- `capacitor.config.ts` — ‏appId: ‏`io.github.s1po0.sipaneffects`، ناو: «سیپان ئیفێکتس»
- `android/` — پڕۆژەی Android ـی دروستکراو (compileSdk/target 36، کەمترین Android 7 / API 24)
- `scripts/generate-android-icons.mjs` — دروستکردنی هەموو ئایکۆن و splashـەکان لە `public/icon.svg` بە sharp

### دروستکردنی APK لە GitHub Actions (ئاسانترین ڕێگە)

Workflowـی **Build Android APK** (`.github/workflows/build-apk.yml`) لەسەر GitHub
Java 17 و Android SDK 36 دادەنێت، ئاپەکە دروست دەکات و APKـەکە وەک artifact
بڵاودەکاتەوە:

1. لە GitHub بچۆ **Actions → Build Android APK → Run workflow**
2. پاش تەواوبوون، لە خوارەوەی ڕاپۆرتی runـەکەدا artifactـی
   **`sipan-effects-debug-apk`** دابەزێنە — ناویدا هەیە `app-debug.apk`
3. APKـەکە بگوازەرەوە بۆ مۆبایلەکەت و بیکە (sideload)

ئەمە **debug-signed**ـە بۆ تاقیکردنەوە (installable سەر مۆبایل). بۆ Play Store
پێویستت بە upload keystoreـی تایبەتە و `./gradlew bundleRelease` / `assembleRelease`
بە signing config ـەوە — لە ئێستادا بۆ کارپێکردنی ڕاستەقینە debug کافییە.

### دروستکردنی لەسەر کۆمپیوتەری خۆت

```bash
npm install
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug   # -> app/build/outputs/apk/debug/app-debug.apk
```

دوای هەر گۆڕانکاری لە `src/` ـدا: `npm run build && npx cap sync android` دووبارە بکە.

## Build / typecheck

```bash
npm run build     # tsc + vite build
npm run typecheck
npm run mcp:stdio # تاقیکردنەوەی stdio لەگەڵ Claude Desktop
```

## مۆڵەت

AGPL-3.0-or-later (هەمان مۆڵەتی پڕۆژە بنەڕەتییەکە).
