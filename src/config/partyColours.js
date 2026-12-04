// One colour per party, shared with the camera overlay (queue_vision/overlay.py PARTY_COLOURS_RGB: keep in sync;
// a test compares the two lists). The palette avoids yellow and cyan (position dots) and plain green (queue zone).
export const PARTY_COLOURS = [
  "#e6194b",
  "#4363d8",
  "#f58230",
  "#911eb4",
  "#f032e6",
  "#aa6e28",
  "#008080",
  "#800000",
  "#fabebe",
  "#000075",
];

// Party ids start at 1 and the palette repeats after ten parties.
export const partyColour = (partyId) => PARTY_COLOURS[(partyId - 1) % PARTY_COLOURS.length];
