// Premium palettes for the WebGL scenes.
// The CSS variables in style.css use the same colours so 2D and 3D always match.

export const palettes = {
  // "Obsidian & Champagne"
  dark: {
    bg: '#0a0b0f',
    accent: '#d9b77e',       // champagne gold
    accentSoft: '#f3dfb8',   // pale champagne (highlights, flow pulses)
    plumbing: '#5cc8db',     // aqua
    electric: '#f5a65b',     // copper
    structure: '#bdb7ac',    // pearl
    wall: '#cdd5e0',
    slab: '#7f8594',
    base: '#15161c',
    glass: '#ffdca0',
    sky: '#e3e9f4',
    rim: '#d9b77e',
    additive: true,          // additive particles glow on dark backgrounds
    fogDensity: 0.02,
    shadow: 0.6,
  },
  // "Ivory & Bronze"
  light: {
    bg: '#f4efe7',
    accent: '#9a6a2c',       // bronze
    accentSoft: '#c8944a',
    plumbing: '#16859b',
    electric: '#d97a1f',
    structure: '#8d8678',
    wall: '#bdb4a3',
    slab: '#9c9382',
    base: '#e3dccf',
    glass: '#ffcf86',
    sky: '#ffffff',
    rim: '#c8944a',
    additive: false,
    fogDensity: 0.016,
    shadow: 0.3,
  },
};
