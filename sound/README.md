# Robot sounds (parked)

The sound engine (`ext-sound.js`), its audio files (`sounds/`), the synthesizer (`gen-sounds.js`), the test (`test-sound.js`) and reference clips live here, outside `tools/`. The build does not bundle or ship any of it. To bring it back: bundle `ext-sound.js` into guard.js, copy `sounds/` into the extension and add `sounds/*` to web_accessible_resources in `tools/build-diff-extension.js`.
