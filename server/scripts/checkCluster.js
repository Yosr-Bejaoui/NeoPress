import assert from 'node:assert/strict';
import {
  clusterItems,
  cosineSimilarity,
  minimumPairwiseCosine,
  weakestPair
} from '../utils/clusterText.js';

const item = ({
  id,
  vector,
  title = `fixture-${id}`,
  sourceId = `source-${id}`,
  language = 'ar',
  region = 'tunisia',
  hoursAgo = 1,
  storyId = null
}) => ({
  _id: id,
  title,
  snippet: '',
  embedding: vector,
  sourceId,
  language,
  region,
  category: 'news',
  publishedAt: new Date(Date.now() - hoursAgo * 60 * 60 * 1000),
  storyId
});

const clusterFor = (clusters, id) =>
  clusters.find((cluster) =>
    cluster.members.some((member) => member._id === id)
  );
const assertTogether = (clusters, left, right) =>
  assert.equal(
    clusterFor(clusters, left),
    clusterFor(clusters, right),
    `${left} and ${right} should cluster`
  );
const assertSeparate = (clusters, left, right) =>
  assert.notEqual(
    clusterFor(clusters, left),
    clusterFor(clusters, right),
    `${left} and ${right} should stay separate`
  );

const averageLinkage = clusterItems(
  [
    item({ id: 'average-a', vector: [1, 0], hoursAgo: 3 }),
    item({ id: 'average-b', vector: [0.8, 0.6], hoursAgo: 2 }),
    item({ id: 'average-c', vector: [0.28, 0.96], hoursAgo: 1 })
  ],
  { threshold: 0.75, sameLanguageMinLink: 0.8 }
);
assertTogether(averageLinkage.clusters, 'average-a', 'average-b');
assertSeparate(averageLinkage.clusters, 'average-a', 'average-c');

const sizeCapped = clusterItems(
  Array.from({ length: 7 }, (_, index) =>
    item({
      id: `cap-${index}`,
      vector: [1, 0],
      hoursAgo: 8 - index
    })
  )
);
assert.equal(Math.max(...sizeCapped.clusters.map((cluster) => cluster.members.length)), 6);
assert.equal(sizeCapped.clusters.length, 2);

const makeSeedMembers = (prefix, weakestSimilarity, languageB = 'ar') => [
  ...Array.from({ length: 4 }, (_, index) =>
    item({
      id: `${prefix}-a-${index}`,
      vector: [1, 0],
      hoursAgo: 7 - index
    })
  ),
  item({
    id: `${prefix}-b`,
    vector: [
      weakestSimilarity,
      Math.sqrt(1 - weakestSimilarity ** 2)
    ],
    language: languageB,
    hoursAgo: 2
  })
];

const sameLanguageBelowFloorMembers = makeSeedMembers('min-079', 0.79);
const belowFloorResult = clusterItems(
  [item({ id: 'min-c-079', vector: [1, 0], hoursAgo: 1 })],
  {
    initialClusters: [{
      storyId: 'min-079-story',
      members: sameLanguageBelowFloorMembers
    }]
  }
);
const belowFloorScores = sameLanguageBelowFloorMembers.map((member) =>
  cosineSimilarity([1, 0], member.embedding)
);
assert.ok(belowFloorScores.reduce((sum, score) => sum + score, 0) / 5 >= 0.84);
assert.equal(Math.min(...belowFloorScores), 0.79);
assertSeparate(belowFloorResult.clusters, 'min-079-a-0', 'min-c-079');

const sameLanguageAtFloorMembers = makeSeedMembers('min-084', 0.84);
const atFloorResult = clusterItems(
  [item({ id: 'min-c-084', vector: [1, 0], hoursAgo: 1 })],
  {
    initialClusters: [{
      storyId: 'min-084-story',
      members: sameLanguageAtFloorMembers
    }]
  }
);
assert.equal(
  Math.min(...sameLanguageAtFloorMembers.map((member) =>
    cosineSimilarity([1, 0], member.embedding)
  )),
  0.84
);
assertTogether(atFloorResult.clusters, 'min-084-a-0', 'min-c-084');

const crossLanguageBelowFloorMembers = makeSeedMembers(
  'cross-081',
  0.85,
  'fr'
).map((member, index) => ({
  ...member,
  language: index === 4 ? 'fr' : 'ar'
}));
const crossBelowFloorResult = clusterItems([
  item({
    id: 'cross-min-c-085',
    vector: [1, 0],
    language: 'fr',
    hoursAgo: 1
  })
], {
  initialClusters: [{
    storyId: 'cross-081-story',
    members: crossLanguageBelowFloorMembers
  }]
});
assertSeparate(crossBelowFloorResult.clusters, 'cross-081-a-0', 'cross-min-c-085');

const crossLanguageAtFloorMembers = makeSeedMembers(
  'cross-082',
  0.86,
  'fr'
).map((member, index) => ({
  ...member,
  language: index === 4 ? 'fr' : 'ar'
}));
const crossAtFloorResult = clusterItems([
  item({
    id: 'cross-min-c-086',
    vector: [1, 0],
    language: 'fr',
    hoursAgo: 1
  })
], {
  initialClusters: [{
    storyId: 'cross-082-story',
    members: crossLanguageAtFloorMembers
  }]
});
assertTogether(crossAtFloorResult.clusters, 'cross-082-a-0', 'cross-min-c-086');

const duplicateOriginal = item({
  id: 'duplicate-original',
  vector: [1, 0],
  title: 'Fixture Echo!',
  sourceId: 'duplicate-source',
  hoursAgo: 3,
  storyId: 'existing-story'
});
const unrelatedSeed = item({
  id: 'duplicate-seed-other',
  vector: [-1, 0],
  title: 'fixture-other',
  sourceId: 'other-source',
  hoursAgo: 2,
  storyId: 'existing-story'
});
const duplicateAlias = item({
  id: 'duplicate-alias',
  vector: [0.95, Math.sqrt(1 - 0.95 ** 2)],
  title: 'fixture-echo',
  sourceId: 'duplicate-source',
  hoursAgo: 1
});
const duplicateException = clusterItems([duplicateAlias], {
  initialClusters: [{
    storyId: 'existing-story',
    members: [duplicateOriginal, unrelatedSeed]
  }]
});
assertTogether(duplicateException.clusters, 'duplicate-original', 'duplicate-alias');
assert.equal(duplicateException.clusters[0].members.length, 3);

const aliasVector = [0.95, Math.sqrt(1 - 0.95 ** 2), 0];
const candidateVector = [0.88, -Math.sqrt(1 - 0.88 ** 2), 0];
const duplicateNodeResult = clusterItems([
  item({
    id: 'node-a',
    vector: [1, 0, 0],
    title: 'Fixture Node',
    sourceId: 'node-source',
    hoursAgo: 6
  }),
  item({
    id: 'node-alias',
    vector: aliasVector,
    title: 'fixture-node!',
    sourceId: 'node-source',
    hoursAgo: 5
  }),
  item({ id: 'node-other', vector: [1, 0, 0], hoursAgo: 4 }),
  item({ id: 'node-candidate', vector: candidateVector, hoursAgo: 3 })
]);
const candidateScoresWithAlias = [
  cosineSimilarity(candidateVector, [1, 0, 0]),
  cosineSimilarity(candidateVector, aliasVector),
  cosineSimilarity(candidateVector, [1, 0, 0])
];
assert.ok(candidateScoresWithAlias.reduce((sum, score) => sum + score, 0) / 3 < 0.84);
assertTogether(duplicateNodeResult.clusters, 'node-a', 'node-candidate');
assert.equal(duplicateNodeResult.clusters[0].members.length, 4);

const weakDuplicateResult = clusterItems([
  item({
    id: 'weak-duplicate-a',
    vector: [1, 0],
    title: 'Fixture Weak!',
    sourceId: 'weak-source',
    hoursAgo: 2
  }),
  item({
    id: 'weak-duplicate-b',
    vector: [0.89, Math.sqrt(1 - 0.89 ** 2)],
    title: 'fixture-weak',
    sourceId: 'weak-source',
    hoursAgo: 1
  })
]);
assertSeparate(weakDuplicateResult.clusters, 'weak-duplicate-a', 'weak-duplicate-b');
assert.equal(weakDuplicateResult.reviewDuplicatePairs.length, 1);
assert.ok(weakDuplicateResult.reviewDuplicatePairs[0].similarity < 0.9);

const languageLimitedDuplicates = clusterItems([
  item({
    id: 'language-duplicate-ar',
    vector: [1, 0],
    title: 'Fixture Language',
    sourceId: 'language-source',
    language: 'ar',
    hoursAgo: 2
  }),
  item({
    id: 'language-duplicate-fr',
    vector: [0.84, Math.sqrt(1 - 0.84 ** 2)],
    title: 'Fixture Language',
    sourceId: 'language-source',
    language: 'fr',
    hoursAgo: 1
  })
]);
assertSeparate(
  languageLimitedDuplicates.clusters,
  'language-duplicate-ar',
  'language-duplicate-fr'
);

const regionLimitedDuplicates = clusterItems([
  item({
    id: 'region-duplicate-tunisia',
    vector: [1, 0],
    title: 'Fixture Region',
    sourceId: 'region-source',
    region: 'tunisia',
    hoursAgo: 2
  }),
  item({
    id: 'region-duplicate-world',
    vector: [0.95, Math.sqrt(1 - 0.95 ** 2)],
    title: 'Fixture Region',
    sourceId: 'region-source',
    region: 'world',
    hoursAgo: 1
  })
]);
assertSeparate(
  regionLimitedDuplicates.clusters,
  'region-duplicate-tunisia',
  'region-duplicate-world'
);

const timeLimitedDuplicates = clusterItems([
  item({
    id: 'time-duplicate-old',
    vector: [1, 0],
    title: 'Fixture Time',
    sourceId: 'time-source',
    hoursAgo: 50
  }),
  item({
    id: 'time-duplicate-new',
    vector: [0.95, Math.sqrt(1 - 0.95 ** 2)],
    title: 'Fixture Time',
    sourceId: 'time-source',
    hoursAgo: 1
  })
]);
assertSeparate(
  timeLimitedDuplicates.clusters,
  'time-duplicate-old',
  'time-duplicate-new'
);
assert.equal(timeLimitedDuplicates.reviewDuplicatePairs.length, 0);

const weakest = weakestPair([
  item({ id: 'weakest-a', vector: [1, 0] }),
  item({ id: 'weakest-b', vector: [0.9, Math.sqrt(1 - 0.9 ** 2)] }),
  item({ id: 'weakest-c', vector: [0.7, Math.sqrt(1 - 0.7 ** 2)] })
]);
assert.equal(weakest.left._id, 'weakest-a');
assert.equal(weakest.right._id, 'weakest-c');
assert.equal(weakest.similarity, 0.7);
assert.equal(minimumPairwiseCosine([
  item({ id: 'cohesion-a', vector: [1, 0] }),
  item({ id: 'cohesion-b', vector: [0.9, Math.sqrt(1 - 0.9 ** 2)] }),
  item({ id: 'cohesion-c', vector: [0.7, Math.sqrt(1 - 0.7 ** 2)] })
]), 0.7);

const committedItems = clusterItems([
  item({ id: 'commit-a', vector: [1, 0], hoursAgo: 2 }),
  item({ id: 'commit-b', vector: [0.95, Math.sqrt(1 - 0.95 ** 2)], hoursAgo: 1 })
]);
const committedMembers = committedItems.clusters[0].members.map((member) => ({
  ...member,
  storyId: 'story-fixture'
}));
const repeatedRun = clusterItems([], {
  initialClusters: [{
    storyId: 'story-fixture',
    members: committedMembers
  }]
});
assert.equal(repeatedRun.clusters.length, 1);
assert.equal(repeatedRun.clusters[0].members.length, 2);
assert.equal(repeatedRun.clusters[0].storyId, 'story-fixture');

const crossItems = [
  item({ id: 'cross-ar', vector: [1, 0], language: 'ar', hoursAgo: 2 }),
  item({
    id: 'cross-fr',
    vector: [0.86, Math.sqrt(1 - 0.86 ** 2)],
    language: 'fr',
    hoursAgo: 1
  })
];
const crossAccepted = clusterItems(crossItems, {
  threshold: 0.7,
  crossThreshold: 0.85
});
const crossRejected = clusterItems(crossItems, {
  threshold: 0.7,
  crossThreshold: 0.87
});
assertTogether(crossAccepted.clusters, 'cross-ar', 'cross-fr');
assertSeparate(crossRejected.clusters, 'cross-ar', 'cross-fr');
assert.equal(crossAccepted.clusters[0].crossLanguage, true);

const timeWindow = clusterItems(
  [
    item({ id: 'window-a', vector: [1, 0], hoursAgo: 50 }),
    item({ id: 'window-b', vector: [1, 0], hoursAgo: 1 })
  ],
  { windowHours: 48 }
);
assertSeparate(timeWindow.clusters, 'window-a', 'window-b');

const timeWindowChain = clusterItems(
  [
    item({ id: 'chain-a', vector: [1, 0], hoursAgo: 50 }),
    item({ id: 'chain-b', vector: [1, 0], hoursAgo: 25 }),
    item({ id: 'chain-c', vector: [1, 0], hoursAgo: 1 })
  ],
  { windowHours: 48 }
);
assertTogether(timeWindowChain.clusters, 'chain-a', 'chain-b');
assertSeparate(timeWindowChain.clusters, 'chain-a', 'chain-c');

const regionGuard = clusterItems([
  item({ id: 'region-a', vector: [1, 0], region: 'tunisia' }),
  item({ id: 'region-b', vector: [1, 0], region: 'world' })
]);
assertSeparate(regionGuard.clusters, 'region-a', 'region-b');

console.log('Embedding clustering checks passed: average/min-link, cap 6, duplicate exceptions, idempotence, language, region, and time gates.');
