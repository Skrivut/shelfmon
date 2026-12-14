/** Small choices kept on this device: the light or dark look, and whether the menu is collapsed. */

export function remembered(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function remember(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing: the choice lasts until the page is closed.
  }
}

// index.html sets the look before the page is drawn, so a dark page never flashes white. Keep the two the same.
export const isDark = () => document.documentElement.dataset.look === "dark";

export function setDark(dark) {
  document.documentElement.dataset.look = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#020617" : "#ffffff";
  remember("shelfmon-look", dark ? "dark" : "light");
}
