// All thresholds in one place so you can explain and tune them in the viva.
module.exports = {
  speedLimitKmh: 60,            // overspeed threshold
  deviationThresholdM: 400,     // distance from route line that counts as off-route
  deviationConsecutive: 3,      // consecutive off-route updates before alerting
  approachEtaMin: 5,            // "approaching" when ETA is at most this many minutes
  approachDistanceKm: 1,        // ...or when this close along the route
  defaultSpeedKmh: 25,          // used for ETA until the bus has real speed samples
  minSpeedForEtaKmh: 5,         // ignore near-zero speeds (traffic lights) in the average
  speedSampleSize: 5,           // recent speed samples averaged for ETA
  staleAfterMs: 30000,          // no update for this long = GPS STALE
  minUpdateIntervalMs: 1000,    // server ignores updates faster than this
  delayThresholdMin: 5,         // a bus is "delayed" when projected this many minutes late
  overspeedCooldownMs: 60000,
  deviationCooldownMs: 120000,
  maxJumpKm: 1,                 // larger jumps are not added to trip distance
};