# FRS Mods logo

| File | Use |
|---|---|
| `frs-mods-logo.svg` | The M on a transparent background. The letter uses `currentColor`, so it takes the text colour of whatever it sits in. The notch is always red `#F91418`. |
| `frs-mods-icon.svg` | Square app icon (1024 x 1024): white M on `#0c0c0d`. Vector version of `discord-icon-1024.png`. |
| `discord-icon-1024.png` | 1024 x 1024 PNG for Discord and other app listings. |

Colours: letter `#f5f5f4` (or `currentColor`), notch `#F91418`, icon background `#0c0c0d`, accent yellow `#facc15`.

## Use it

HTML (inline, colour from CSS):

```html
<span style="color:#fff;width:48px;display:inline-block">
  <!-- paste the contents of frs-mods-logo.svg here -->
</span>
```

HTML (as an image; the letter is black unless you use the icon file):

```html
<img src="frs-mods-icon.svg" width="64" height="64" alt="FRS Mods">
```

React:

```jsx
export const FrsModsLogo = ({ size = 48, className }) => (
  <svg viewBox="0 0 400 318" width={size} className={className} role="img" aria-label="FRS Mods">
    <path fill="currentColor" d="M81 0L122 0C129 0 133 3 136 9L200 120L264 9C267 3 271 0 278 0L391 0C397 0 400 3 400 9L400 309C400 315 397 318 391 318L320 318C314 318 311 315 311 309L311 156L238 260C234 266 230 268 223 268L177 268C170 268 166 266 162 260L89 156L89 309C89 315 86 318 80 318L9 318C3 318 0 315 0 309L0 83C0 36 35 0 81 0Z" />
    <path fill="#F91418" d="M170 20L230 20C237 20 240 26 236 32L207 80C203 86 197 86 193 80L164 32C160 26 163 20 170 20Z" />
  </svg>
);
```

Plain JavaScript (works anywhere, returns an SVG string):

```js
const frsModsLogo = (size = 48, color = 'currentColor') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 318" width="${size}" role="img" aria-label="FRS Mods"><path fill="${color}" d="M81 0L122 0C129 0 133 3 136 9L200 120L264 9C267 3 271 0 278 0L391 0C397 0 400 3 400 9L400 309C400 315 397 318 391 318L320 318C314 318 311 315 311 309L311 156L238 260C234 266 230 268 223 268L177 268C170 268 166 266 162 260L89 156L89 309C89 315 86 318 80 318L9 318C3 318 0 315 0 309L0 83C0 36 35 0 81 0Z"/><path fill="#F91418" d="M170 20L230 20C237 20 240 26 236 32L207 80C203 86 197 86 193 80L164 32C160 26 163 20 170 20Z"/></svg>`;
```

Keep clear space around the logo of at least a quarter of its height, and don't stretch it.
