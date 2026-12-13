// Returns only the keys that are present (not undefined) in obj.
module.exports = (obj, keys) => {
  const out = {};
  for (const k of keys) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
};