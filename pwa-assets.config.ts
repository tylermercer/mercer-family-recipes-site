import {
  defineConfig,
  minimal2023Preset as preset,
} from '@vite-pwa/assets-generator/config';

// The tile color in public/app-icon.svg (light theme --color-accent), which fills any padding.
const backgroundColor = '#F5A70A';

/**
 * Generates the favicon.ico, the web app manifest icons and the Apple touch icon from
 * public/app-icon.svg, next to it in public/. Run `pnpm generate-pwa-assets` after changing the SVG
 * and commit the results. The file names are referenced in public/manifest.webmanifest and
 * src/layouts/Base.astro. The browser-tab icon is public/favicon.svg, drawn separately.
 */
export default defineConfig({
  headLinkOptions: {
    preset: '2023',
  },
  preset: {
    ...preset,
    // The SVG fills its square, so the icons that browsers show as is keep it edge to edge.
    transparent: {
      ...preset.transparent,
      padding: 0,
    },
    // Android launchers show only the middle two thirds of a maskable icon (72 of its 108dp) before
    // masking it, so pad the check to about half of that visible area.
    maskable: {
      ...preset.maskable,
      padding: 0.42,
      resizeOptions: {
        ...preset.maskable.resizeOptions,
        background: backgroundColor,
      },
    },
    apple: {
      ...preset.apple,
      padding: 0,
      resizeOptions: {
        ...preset.apple.resizeOptions,
        background: backgroundColor,
      },
    },
  },
  images: ['public/app-icon.svg'],
});
