/// <reference types="google.maps" />
/** Preserve the coverage sequence of the original Pegman viewer. */
export function streetViewCoverageSearches(): Array<[number, google.maps.StreetViewSourceString]> {
  return [[100, "google"], [500, "google"], [1000, "google"], [5000, "google"], [25000, "google"], [1000, "default"], [5000, "default"], [25000, "default"]];
}