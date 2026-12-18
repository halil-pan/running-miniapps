const { formatMessage } = require('../utils/pace');
const zhCN = require('./zh-CN');
const en = require('./en');

const catalogs = { 'zh-CN': zhCN, en };

function messagesFor(locale) {
  return catalogs[locale] || zhCN;
}

function createTranslator(locale) {
  const messages = messagesFor(locale);
  return (key, values) => formatMessage(messages[key] ?? zhCN[key], values);
}

function getLocale(api) {
  const language = api.getAppBaseInfo?.()?.language;
  return typeof language === 'string' && /^en(?:[-_]|$)/i.test(language.trim()) ? 'en' : 'zh-CN';
}

function distanceLabels(messages) {
  return [messages.distance5, messages.distance10, messages.halfMarathon, messages.fullMarathon, messages.custom];
}

function normalizeDistanceInput(value) {
  return value.replace(',', '.');
}

module.exports = { messagesFor, createTranslator, getLocale, distanceLabels, normalizeDistanceInput };
