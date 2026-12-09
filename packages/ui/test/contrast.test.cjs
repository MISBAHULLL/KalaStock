const test = require("node:test");
const assert = require("node:assert/strict");
const {
  designTokens,
  computeContrastRatio,
  meetsWcagAA,
} = require("../dist/index.js");

test("T46 WCAG 2.2: computes exact black/white (21:1) and rejects white-on-lime pastel", () => {
  assert.equal(computeContrastRatio("#000000", "#FFFFFF"), 21);
  assert.equal(computeContrastRatio("#FFFFFF", "#FFFFFF"), 1);
  // Regression guard: white text on pastel lime #DAF39F MUST fail WCAG AA!
  assert.equal(meetsWcagAA("#FFFFFF", designTokens.colors.primary), false);
});

test("T46 WCAG 2.2 AA: every KalaStock designTokens foreground/background pair passes >= 4.5:1", () => {
  const c = designTokens.colors;
  const requiredNormalTextPairs = [
    ["primaryForeground on primary", c.primaryForeground, c.primary],
    ["primaryStrong on card", c.primaryStrong, c.card],
    ["primaryStrong on primarySoft", c.primaryStrong, c.primarySoft],
    ["secondaryForeground on secondary", c.secondaryForeground, c.secondary],
    ["tertiaryForeground on tertiary", c.tertiaryForeground, c.tertiary],
    ["accentForeground on accent", c.accentForeground, c.accent],
    ["text on surface", c.text, c.surface],
    ["text on card", c.text, c.card],
    ["textSecondary on card", c.textSecondary, c.card],
    ["muted on card", c.muted, c.card],
    ["inverseForeground on inverse", c.inverseForeground, c.inverse],
    ["successText on successBg", c.successText, c.successBg],
    ["warningText on warningBg", c.warningText, c.warningBg],
    ["dangerText on dangerBg", c.dangerText, c.dangerBg],
    ["infoText on infoBg", c.infoText, c.infoBg],
    ["neutralText on neutralBg", c.neutralText, c.neutralBg],
  ];

  for (const [label, fg, bg] of requiredNormalTextPairs) {
    const ratio = computeContrastRatio(fg, bg);
    assert.equal(
      meetsWcagAA(fg, bg, false),
      true,
      `Expected ${label} (${fg} on ${bg}) to meet WCAG AA >= 4.5:1, got ${ratio}:1`,
    );
  }
});
