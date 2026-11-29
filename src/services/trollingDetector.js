const axios = require('axios');

// Lexicon patterns for multi-category cyberbullying & trolling classification
const LEXICON = {
  threats: [
    'kill yourself', 'kys', 'die', 'hurt you', 'beat you', 'doxx', 'swat',
    'find where you live', 'end your life', 'attack', 'destroy you', 'threat'
  ],
  harassment: [
    'idiot', 'stupid', 'loser', 'pathetic', 'worthless', 'trash', 'dumb',
    'moron', 'clown', 'shut up', 'nobody likes you', 'ugly', 'disgusting',
    'fraud', 'fake', 'scammer', 'troll', 'crybaby', 'weak', 'failure'
  ],
  hateSpeech: [
    'subhuman', 'parasite', 'vermin', 'go back to where you came from',
    'hate you all', 'racist', 'sexist', 'bigot'
  ],
  spamBait: [
    'ratio', 'l + ratio', "didn't ask", 'who asked', 'cope harder', 'skill issue',
    'click here free', 'buy followers', 'check my bio'
  ],
};

function analyzeTextHeuristics(text) {
  const raw = String(text || '').trim();
  if (!raw) {
    return {
      text: raw,
      isTrolling: false,
      label: 'SAFE',
      riskScore: 0,
      confidence: 1.0,
      categories: [],
      matchedSignals: [],
      recommendedAction: 'ALLOW',
    };
  }

  const lower = raw.toLowerCase();
  const matchedSignals = [];
  const categories = new Set();
  let score = 0;

  for (const term of LEXICON.threats) {
    if (lower.includes(term)) {
      score += 55;
      categories.add('THREAT_OR_SELF_HARM');
      matchedSignals.push(term);
    }
  }

  for (const term of LEXICON.hateSpeech) {
    if (lower.includes(term)) {
      score += 50;
      categories.add('HATE_SPEECH');
      matchedSignals.push(term);
    }
  }

  for (const term of LEXICON.harassment) {
    const regex = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(lower)) {
      score += 28;
      categories.add('PERSONAL_HARASSMENT');
      matchedSignals.push(term);
    }
  }

  for (const term of LEXICON.spamBait) {
    if (lower.includes(term)) {
      score += 18;
      categories.add('TROLL_BAIT_OR_SPAM');
      matchedSignals.push(term);
    }
  }

  // Detect aggressive ALL-CAPS shouting and excessive punctuation
  const letters = raw.replace(/[^a-zA-Z]/g, '');
  if (letters.length >= 10) {
    const upperRatio = raw.replace(/[^A-Z]/g, '').length / letters.length;
    if (upperRatio > 0.75) {
      score += 12;
      categories.add('AGGRESSIVE_TONE');
      matchedSignals.push('HIGH_CAPS_RATIO');
    }
  }

  if (/(!{3,}|\?{3,})/.test(raw)) {
    score += 8;
    matchedSignals.push('EXCESSIVE_PUNCTUATION');
  }

  const normalizedScore = Math.min(100, score);

  let label = 'SAFE';
  let recommendedAction = 'ALLOW';
  if (normalizedScore >= 70) {
    label = 'SEVERE_HARASSMENT';
    recommendedAction = 'BLOCK_AND_REPORT';
  } else if (normalizedScore >= 40) {
    label = 'TROLLING';
    recommendedAction = 'HIDE_OR_FLAG';
  } else if (normalizedScore >= 20) {
    label = 'SUSPICIOUS';
    recommendedAction = 'REVIEW_QUEUE';
  }

  return {
    text: raw,
    isTrolling: normalizedScore >= 40,
    label,
    riskScore: normalizedScore,
    confidence: Number((0.78 + Math.min(0.21, normalizedScore / 500)).toFixed(2)),
    categories: Array.from(categories),
    matchedSignals,
    recommendedAction,
  };
}

async function analyzeContent(text, metadata = {}) {
  // If an external Python ML model endpoint is configured in .env, forward text there first
  if (process.env.ML_MODEL_API_URL) {
    try {
      const { data } = await axios.post(
        process.env.ML_MODEL_API_URL,
        { text, metadata },
        { timeout: 5000 }
      );
      return { ...data, engine: 'external-ml-model', metadata };
    } catch (err) {
      console.warn(`[ML Bridge] Falling back to built-in NLP engine: ${err.message}`);
    }
  }

  const result = analyzeTextHeuristics(text);
  return { ...result, engine: 'built-in-nlp-classifier', metadata };
}

module.exports = { analyzeContent };
