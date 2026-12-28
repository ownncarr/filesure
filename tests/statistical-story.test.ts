import { test } from "node:test";
import assert from "node:assert/strict";
import { explainStatistics } from "../lib/statistical-story";
const context = {
  label: "Reading",
  unit: "°C",
  mode: "cleaned" as const,
  observations: 9,
};
test("explains an upper outlier with a verifiable sensitivity comparison, without changing values", () => {
  const values = [20, 21, 22, 23, 20, 21, 22, 23, 450],
    original = [...values];
  const story = explainStatistics(values, context);
  assert.equal(story.meanShift, "higher");
  assert.equal(story.comparisonMean, 21.5);
  assert.match(story.headline, /lifts the average/);
  assert.match(story.takeaways[1].body, /450 °C/);
  assert.match(story.takeaways[1].body, /not a change to your dataset/);
  assert.deepEqual(values, original);
});
test("a low outlier lowers the average even when the mean becomes negative", () => {
  const story = explainStatistics(
    [20, 21, 22, 23, 20, 21, 22, 23, -450],
    context,
  );
  assert.equal(story.meanShift, "lower");
  assert.equal(story.comparisonMean, 21.5);
  assert.match(story.headline, /lowers the average/);
});
test("offsetting high and low extremes are not claimed to raise or lower the average", () => {
  const story = explainStatistics(
    [20, 21, 22, 23, 20, 21, 22, 23, -1000, 1043],
    { ...context, observations: 10 },
  );
  assert.equal(story.meanShift, "unchanged");
  assert.equal(story.comparisonMean, 21.5);
  assert.match(story.takeaways[1].title, /offset/);
});
test("empty and single-value data never establish a pattern", () => {
  const empty = explainStatistics([], { ...context, observations: 0 });
  assert.equal(empty.takeaways.length, 0);
  assert.equal(empty.comparisonMean, null);
  const single = explainStatistics([5], { ...context, observations: 1 });
  assert.match(single.headline, /not a pattern/);
  assert.equal(single.meanShift, null);
  assert.match(single.takeaways[0].body, /Only 1/);
});
test("a constant zero sample does not imply verified accuracy", () => {
  const story = explainStatistics([0, 0, 0, 0, 0], {
    ...context,
    observations: 5,
  });
  assert.match(story.headline, /same/);
  assert.match(story.summary, /does not establish accuracy/);
  assert.equal(story.comparisonMean, null);
  assert.ok(!JSON.stringify(story).includes("NaN"));
});
test("small samples do not imply that outlier screening cleared the data", () => {
  const story = explainStatistics([1, 2, 900], { ...context, observations: 3 });
  assert.match(story.headline, /not a pattern/);
  assert.match(story.takeaways[1].body, /needs more observations/);
});
test("raw mode and missing values disclose limits of comparability", () => {
  const story = explainStatistics([1, 2, 3, 4], {
    ...context,
    mode: "raw",
    unit: "source units",
    observations: 6,
  });
  assert.match(story.sampleNote, /2 missing or non-numeric/);
  assert.match(
    story.sampleNote,
    /Source units and versions have not been reconciled/,
  );
  assert.match(story.summary, /source units/);
  assert.equal(story.meanShift, null);
});
test("currencies and mixed-sign values retain units without unsafe percentage interpretations", () => {
  const story = explainStatistics([-2, -1, 0, 1, 2], {
    ...context,
    unit: "INR",
    observations: 5,
  });
  assert.match(story.summary, /₹/);
  assert.equal(story.meanShift, null);
  assert.ok(!JSON.stringify(story).includes("Infinity"));
  assert.ok(!JSON.stringify(story).includes("NaN"));
});
