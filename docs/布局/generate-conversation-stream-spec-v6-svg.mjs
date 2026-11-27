import fs from 'node:fs';
import path from 'node:path';
import {
  renderCard01Thinking,
  renderCard02Bash,
  renderCard03SemanticTools,
  renderCard04CodeChanges,
  renderCard05ReplyAndMarkdown,
  renderCard06MediaAndErrors,
  renderCard07SubagentsAndNotices,
  renderHeroShowcase,
} from './conversation-stream-v6-cards-core.mjs';
import {
  renderCard08Approvals,
  renderCard09Questions,
  renderCard10UserMediaAndDelivery,
  renderCard11QueueAndDock,
  renderCard12BannersAndStates,
  renderCard13BreadcrumbAndDirectory,
  renderCard14LineageHistoryAndSide,
} from './conversation-stream-v6-cards-extended.mjs';
import {
  buildDefs,
  DARK,
  LIGHT,
  OUT_DIR,
  renderBadgePill,
  tx,
} from './conversation-stream-v6-primitives.mjs';

function buildThemeBoard(theme) {
  const boardW = 1440;
  const padX = 20;
  const innerW = boardW - padX * 2;
  const colGap = 20;
  const cardW = (innerW - colGap) / 2;
  const themeLabel = theme.slug === 'light' ? 'LIGHT MODE' : 'DARK MODE';

  const secATitleY = 98;
  const heroY = 112;
  const heroH = 710;

  const secBTitleY = heroY + heroH + 34;
  const row1Y = secBTitleY + 14;
  const row1H = 544;

  const secCTitleY = row1Y + row1H + 34;
  const row2Y = secCTitleY + 14;
  const row2H = 608;

  const secDTitleY = row2Y + row2H + 34;
  const row3Y = secDTitleY + 14;
  const row3H = 568;

  const secETitleY = row3Y + row3H + 34;
  const row4Y = secETitleY + 14;
  const row4H = 584;

  const secFTitleY = row4Y + row4H + 34;
  const row5Y = secFTitleY + 14;
  const row5H = 564;

  const secGTitleY = row5Y + row5H + 34;
  const row6Y = secGTitleY + 14;
  const row6H = 576;

  const secHTitleY = row6Y + row6H + 34;
  const row7Y = secHTitleY + 14;
  const row7H = 624;

  const totalH = row7Y + row7H + 30;

  return {
    width: boardW,
    height: totalH,
    body: `
      <rect x="0" y="0" width="${boardW}" height="${totalH}" rx="16" fill="${theme.shell}"/>

      <g id="页头_${theme.slug}">
        ${tx(24, 36, 'BatonAI Conversation Stream & Assistant Rendering Spec v6', { fill: theme.text, size: 20, weight: 600 })}
        ${tx(24, 60, '1:1 Vector Spec · Mac 14" Scale (1440px · 14/13/12/11px Type · 16/14px Icons) · Native macOS Font Parity · Borderless Resting States', { fill: theme.textMuted, size: 13 })}
        ${renderBadgePill(boardW - 24, 31, themeLabel, theme.canvas, theme.text, theme)}
      </g>

      <g id="分区A_整窗实景与流式状态_${theme.slug}">
        ${tx(padX, secATitleY, 'A · Full-Column Stream Context (Borderless Resting States + T3 Breadcrumb + Steered Streaming Turn + Floating Resources + Scroll-to-Latest)', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderHeroShowcase(padX, heroY, innerW, heroH, theme)}
      </g>

      <g id="分区B_思考与命令执行_${theme.slug}">
        ${tx(padX, secBTitleY, 'B · Assistant Thinking (3 States) & Bash / Command Execution (Running · Exit 0 · Failed · Declined / Cancelled)', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderCard01Thinking(padX, row1Y, cardW, row1H, theme)}
        ${renderCard02Bash(padX + cardW + colGap, row1Y, cardW, row1H, theme)}
      </g>

      <g id="分区C_语义化工具与代码Diff_${theme.slug}">
        ${tx(padX, secCTitleY, 'C · Semantic Tools, MCP, Explore Batching, Background Tasks & Inline Diff Hunks + Incomplete/Unconfirmed States', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderCard03SemanticTools(padX, row2Y, cardW, row2H, theme)}
        ${renderCard04CodeChanges(padX + cardW + colGap, row2Y, cardW, row2H, theme)}
      </g>

      <g id="分区D_富文本回复与媒体错误_${theme.slug}">
        ${tx(padX, secDTitleY, 'D · Reply Markdown (Table · Blockquote · CodeBlock · 3-Action Selection) & Agent Image / Error Items / Turn Footers', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderCard05ReplyAndMarkdown(padX, row3Y, cardW, row3H, theme)}
        ${renderCard06MediaAndErrors(padX + cardW + colGap, row3Y, cardW, row3H, theme)}
      </g>

      <g id="分区E_子智能体与授权审批_${theme.slug}">
        ${tx(padX, secETitleY, 'E · Subagent Delegation (Borderless Resting + Hover + 5 States) + Compaction/Notices & Inline / Multi-Line / Stacked / Detached Approvals', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderCard07SubagentsAndNotices(padX, row4Y, cardW, row4H, theme)}
        ${renderCard08Approvals(padX + cardW + colGap, row4Y, cardW, row4H, theme)}
      </g>

      <g id="分区F_结构化追问与用户消息_${theme.slug}">
        ${tx(padX, secFTitleY, 'F · Structured Questions (Single · Multi-Select · Secret · Resolved) & User Media / @Refs / Steered / Optimistic Delivery', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderCard09Questions(padX, row5Y, cardW, row5H, theme)}
        ${renderCard10UserMediaAndDelivery(padX + cardW + colGap, row5Y, cardW, row5H, theme)}
      </g>

      <g id="分区G_消息队列与页面状态横幅_${theme.slug}">
        ${tx(padX, secGTitleY, 'G · Stream-Bottom Queued Messages (T3 Inline · In-Place Edit · Side · Reorder) + Background Dock & Page Banners / Skeleton / Empty / Not Found', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderCard11QueueAndDock(padX, row6Y, cardW, row6H, theme)}
        ${renderCard12BannersAndStates(padX + cardW + colGap, row6Y, cardW, row6H, theme)}
      </g>

      <g id="分区H_T3脉络导航与旁支对话_${theme.slug}">
        ${tx(padX, secHTitleY, 'H · T3 Header Breadcrumb / Menu / Turn Directory & Stream Origin Dividers (Resting vs Hover) / History Window / Subagent Bar / Side Stream', { fill: theme.textMuted, size: 13, weight: 600 })}
        ${renderCard13BreadcrumbAndDirectory(padX, row7Y, cardW, row7H, theme)}
        ${renderCard14LineageHistoryAndSide(padX + cardW + colGap, row7Y, cardW, row7H, theme)}
      </g>
    `,
  };
}

function buildSideBySideSpec() {
  const light = buildThemeBoard(LIGHT);
  const dark = buildThemeBoard(DARK);
  const gap = 64;
  const totalW = light.width + gap + dark.width;
  const totalH = Math.max(light.height, dark.height);

  return {
    totalW,
    totalH,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <title>BatonAI Conversation Stream &amp; Assistant Rendering Spec v6 (Mac 14" 1440px · Light &amp; Dark 1:1 Vector)</title>
  <defs>
    ${buildDefs()}
  </defs>
  <g id="对话流与Assistant专项_v6_Light_Dark">
    <g id="对话流专项_亮色" transform="translate(0 0)">
      ${light.body}
    </g>
    <g id="对话流专项_暗色" transform="translate(${light.width + gap} 0)">
      ${dark.body}
    </g>
  </g>
</svg>
`,
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const { totalW, totalH, svg } = buildSideBySideSpec();
const outPath = path.join(OUT_DIR, `batonai-conversation-stream-spec-v6-${totalW}x${totalH}.svg`);
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(
  `Written conversation stream spec v6 SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`,
);
