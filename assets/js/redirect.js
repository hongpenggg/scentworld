// Old pages (gemini.html, scentworldai/) now live inside the app. Keep any shared formula.
const target = new URL(document.currentScript.dataset.to, location.href);
target.search = location.search;
target.hash = 'compose';
location.replace(target);
