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
    // The SVG fills its square and keeps the check inside the maskable safe zone, so no icon needs
    // padding.
    transparent: {
      ...preset.transparent,
      padding: 0,
    },
    maskable: {
      ...preset.maskable,
      padding: 0,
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
