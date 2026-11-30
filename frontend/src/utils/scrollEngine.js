// Optional smooth-scroll bridge. Kept dependency-free so the router shell does
// not import Lenis (or GSAP) before the user actually needs smooth scrolling.
let engine = null;

export const setScrollEngine = (value) => {
  engine = value;
};

export const getScrollEngine = () => engine;