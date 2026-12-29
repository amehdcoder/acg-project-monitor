const { withGradleProperties } = require("expo/config-plugins");

// Android keeps the app's saved items (drafts, entries waiting to be sent, downloaded forms) in one small database
// that refuses new writes once it reaches 6 MB. A phone with several large forms would then be unable to save a
// new entry, so the limit is raised well above what the app keeps.
const KEY = "AsyncStorage_db_size_in_MB";
const SIZE_MB = 200;

module.exports = function withAsyncStorageSize(config) {
  return withGradleProperties(config, (config) => {
    const current = config.modResults.find((item) => item.type === "property" && item.key === KEY);
    if (current) current.value = String(Math.max(parseInt(current.value, 10) || 0, SIZE_MB));
    else config.modResults.push({ type: "property", key: KEY, value: String(SIZE_MB) });
    return config;
  });
};
