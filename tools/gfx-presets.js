// Graphics presets shared by the mod menu (popup), the page-side settings (ext-gfx.js) and tools/gfx-shot.js.
// Loaded as a plain script in the extension (guard.js and popup.html) and required as a module by the tools.
(function (root) {
  var P = {
    golden: {
      on: true, preset: 'golden', azimuth: 45, sunElevDeg: 4, shadowElevDeg: 15,
      sunColor: '#ffb066', sunIntensity: 3.0,
      skyTop: '#24518f', skyHorizon: '#ffbf84', skyGlow: 0.9,
      fogColor: '#e8c39a', fogNear: 55, fogFar: 170,
      hemiSky: '#dbe7ff', hemiGround: '#7a5c45', hemiInt: 0.7, ambient: 0.36,
      toneMapping: 7, exposure: 1.15, envIntensity: 0.45, sceneEnv: 0.8, probe: 0.8, envGain: 4.5, groundColor: '#a3937f', groundRough: 0.55,
      bloom: 0.35, bloomThreshold: 1.4, bloomRadius: 0.7, saturation: 1.06, contrast: 1.05, warmth: 0.14, vignette: 0.28, shadowTint: '#a8bfff', highlightTint: '#ffdcae', toneAmount: 0.45
    },
    daylight: {
      on: true, preset: 'daylight', azimuth: 45, sunElevDeg: 42, shadowElevDeg: 45,
      sunColor: '#fff3df', sunIntensity: 2.4,
      skyTop: '#5f97e8', skyHorizon: '#cfe2ff', skyGlow: 0.22,
      fogColor: '#cfe2ff', fogNear: 55, fogFar: 160,
      hemiSky: '#dbe9ff', hemiGround: '#555555', hemiInt: 0.6, ambient: 0.28,
      toneMapping: 7, exposure: 1.0, envIntensity: 0.35, sceneEnv: 0.5, probe: 0.45, envGain: 1.8, groundColor: '#9a948b', groundRough: 0.5,
      bloom: 0.15, bloomThreshold: 1.1, bloomRadius: 0.6, saturation: 1.05, contrast: 1.03, warmth: 0.03, vignette: 0.15, shadowTint: '#ffffff', highlightTint: '#ffffff', toneAmount: 0
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = P;
  else root.__nixGfxPresets = P;
})(typeof globalThis !== 'undefined' ? globalThis : this);
