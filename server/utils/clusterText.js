function normalizeTitle(text, language) {
  let value = String(text ?? '').toLowerCase();
  if (language === 'ar') {
    value = value
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/\u0640/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي');
  } else {
    value = value.normalize('NFD').replace(/\p{M}/gu, '');
  }
  return value
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export { normalizeTitle };

export const MIN_SAME_LANGUAGE_COSINE = 0.84;
export const MIN_CROSS_LANGUAGE_COSINE = 0.86;

export const cosineSimilarity = (left, right) => {
  if (
    !Array.isArray(left) ||
    !Array.isArray(right) ||
    left.length === 0 ||
    left.length !== right.length
  ) {
    return 0;
  }

  let dotProduct = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  for (let index = 0; index < left.length; index += 1) {
    const leftValue = left[index];
    const rightValue = right[index];
    if (!Number.isFinite(leftValue) || !Number.isFinite(rightValue)) return 0;
    dotProduct += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) return 0;
  return dotProduct / Math.sqrt(leftMagnitude * rightMagnitude);
};

const itemDate = (item) => {
  if (!item?.publishedAt) return null;
  const date = item.publishedAt instanceof Date
    ? item.publishedAt
    : new Date(item.publishedAt);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
};

const itemOrder = (left, right) => {
  const leftDate = itemDate(left) ?? Number.MAX_SAFE_INTEGER;
  const rightDate = itemDate(right) ?? Number.MAX_SAFE_INTEGER;
  return leftDate - rightDate ||
    String(left._id ?? '').localeCompare(String(right._id ?? ''));
};

const isWithinWindow = (left, right, windowMs) => {
  const leftDate = itemDate(left);
  const rightDate = itemDate(right);
  return leftDate !== null && rightDate !== null &&
    Math.abs(leftDate - rightDate) <= windowMs;
};

const languagePair = (left, right) => {
  if (left === right) return { crossLanguage: false };
  if (
    (left === 'ar' && right === 'fr') ||
    (left === 'fr' && right === 'ar')
  ) {
    return { crossLanguage: true };
  }
  return null;
};

const isSameSourceTitle = (candidate, member) =>
  String(candidate.sourceId) === String(member.sourceId) &&
  normalizeTitle(candidate.title, candidate.language) ===
    normalizeTitle(member.title, member.language);

const duplicateNodeKey = (item) =>
  JSON.stringify([
    String(item.sourceId),
    item.language,
    item.region,
    normalizeTitle(item.title, item.language)
  ]);

const isEligibleDuplicate = (candidate, member, windowMs) =>
  isSameSourceTitle(candidate, member) &&
  candidate.language === member.language &&
  candidate.region === member.region &&
  isWithinWindow(candidate, member, windowMs);

const scoringMembers = (members) => {
  const scored = [];
  const nodesByKey = new Map();

  for (const member of members) {
    const key = duplicateNodeKey(member);
    const nodes = nodesByKey.get(key) || [];
    if (
      nodes.some(
        (node) => cosineSimilarity(member.embedding, node.embedding) >= 0.9
      )
    ) {
      continue;
    }
    nodes.push(member);
    nodesByKey.set(key, nodes);
    scored.push(member);
  }

  return scored;
};

const clusterIsCrossLanguage = (cluster) =>
  new Set(cluster.members.map((member) => member.language)).size > 1;

export const weakestPair = (members) => {
  const nodes = scoringMembers(members);
  let weakest = null;
  for (let leftIndex = 0; leftIndex < nodes.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < nodes.length; rightIndex += 1) {
      const left = nodes[leftIndex];
      const right = nodes[rightIndex];
      const similarity = cosineSimilarity(left.embedding, right.embedding);
      if (!weakest || similarity < weakest.similarity) {
        weakest = { left, right, similarity };
      }
    }
  }
  return weakest;
};

export const minimumPairwiseCosine = (members) => {
  if (members.length < 2) return null;
  let minimum = Infinity;
  for (let leftIndex = 0; leftIndex < members.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < members.length; rightIndex += 1) {
      minimum = Math.min(
        minimum,
        cosineSimilarity(members[leftIndex].embedding, members[rightIndex].embedding)
      );
    }
  }
  return minimum;
};

export const clusterItems = (
  items,
  {
    threshold = 0.84,
    crossThreshold = 0.85,
    sameLanguageMinLink = MIN_SAME_LANGUAGE_COSINE,
    crossLanguageMinLink = MIN_CROSS_LANGUAGE_COSINE,
    windowHours = 48,
    initialClusters = [],
    maxClusterSize = 6
  } = {}
) => {
  const clusters = initialClusters
    .map((cluster) => ({
      storyId: cluster.storyId ?? null,
      story: cluster.story ?? null,
      crossLanguage: cluster.crossLanguage ?? false,
      members: [...cluster.members].sort(itemOrder)
    }))
    .sort((left, right) =>
      itemOrder(left.members[0] || {}, right.members[0] || {}) ||
      String(left.storyId ?? '').localeCompare(String(right.storyId ?? ''))
    );

  const windowMs = windowHours * 60 * 60 * 1000;
  const reviewDuplicatePairs = [];
  const reviewedPairs = new Set();
  const allMembers = [
    ...clusters.flatMap((cluster) => cluster.members),
    ...items
  ];
  for (let leftIndex = 0; leftIndex < allMembers.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < allMembers.length;
      rightIndex += 1
    ) {
      const left = allMembers[leftIndex];
      const right = allMembers[rightIndex];
      if (!isEligibleDuplicate(left, right, windowMs)) continue;
      const similarity = cosineSimilarity(left.embedding, right.embedding);
      if (similarity >= 0.9) continue;

      const pairKey = [String(left._id), String(right._id)].sort().join('|');
      if (reviewedPairs.has(pairKey)) continue;
      reviewedPairs.add(pairKey);
      reviewDuplicatePairs.push({ left, right, similarity });
    }
  }

  for (const item of [...items].sort(itemOrder)) {
    let duplicateCluster = null;
    let duplicateSimilarity = -1;
    const weakDuplicateClusters = new Set();

    for (const cluster of clusters) {
      if (cluster.members.length >= maxClusterSize) continue;
      const fullyCompatible = cluster.members.every((member) =>
        item.region === member.region &&
        languagePair(item.language, member.language) !== null &&
        isWithinWindow(item, member, windowMs)
      );
      if (!fullyCompatible) continue;

      for (const member of cluster.members) {
        if (!isEligibleDuplicate(item, member, windowMs)) continue;
        const similarity = cosineSimilarity(item.embedding, member.embedding);
        if (similarity >= 0.9 && similarity > duplicateSimilarity) {
          duplicateCluster = cluster;
          duplicateSimilarity = similarity;
        } else if (similarity < 0.9) {
          weakDuplicateClusters.add(cluster);
        }
      }
    }

    if (duplicateCluster) {
      duplicateCluster.members.push(item);
      continue;
    }

    let bestCluster = null;
    let bestSimilarity = -1;
    for (const cluster of clusters) {
      if (
        cluster.members.length >= maxClusterSize ||
        weakDuplicateClusters.has(cluster)
      ) {
        continue;
      }
      const fullyCompatible = cluster.members.every((member) =>
        item.region === member.region &&
        languagePair(item.language, member.language) !== null &&
        isWithinWindow(item, member, windowMs)
      );
      if (!fullyCompatible) continue;

      const memberScores = scoringMembers(cluster.members).map((member) =>
        cosineSimilarity(item.embedding, member.embedding)
      );
      const average = memberScores.reduce((total, score) => total + score, 0) /
        memberScores.length;
      const minimum = Math.min(...memberScores);
      const crossesLanguages = cluster.members.some(
        (member) => item.language !== member.language
      );
      const requiredThreshold = crossesLanguages ? crossThreshold : threshold;
      const minimumFloor = crossesLanguages
        ? crossLanguageMinLink
        : sameLanguageMinLink;
      if (
        average >= requiredThreshold &&
        minimum >= minimumFloor &&
        average > bestSimilarity
      ) {
        bestCluster = cluster;
        bestSimilarity = average;
      }
    }

    if (bestCluster) {
      bestCluster.members.push(item);
      bestCluster.crossLanguage ||= bestCluster.members.some(
        (member) => member.language !== item.language
      );
    } else {
      clusters.push({
        storyId: null,
        story: null,
        crossLanguage: false,
        members: [item]
      });
    }
  }

  for (const cluster of clusters) {
    cluster.crossLanguage ||= clusterIsCrossLanguage(cluster);
  }
  return { clusters, windowMs, reviewDuplicatePairs };
};

export const similarityToCluster = (item, cluster, windowMs) => {
  const itemKey = duplicateNodeKey(item);
  const comparable = scoringMembers(cluster.members).filter(
    (member) =>
      duplicateNodeKey(member) !== itemKey &&
      item.region === member.region &&
      languagePair(item.language, member.language) !== null &&
      isWithinWindow(item, member, windowMs)
  );
  if (comparable.length === 0) return 0;
  return comparable.reduce(
    (total, member) => total + cosineSimilarity(item.embedding, member.embedding),
    0
  ) / comparable.length;
};
