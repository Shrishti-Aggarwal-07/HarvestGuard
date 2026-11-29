/* HarvestGuard shared light/dark theme controller.
   localStorage keeps the same preference across Dashboard and Mandi Map. */
(() => {
    const STORAGE_KEY = "harvestguard-theme";
    const buttons = document.querySelectorAll("[data-theme-toggle]");

    function applyTheme(theme) {
        const isDark = theme === "dark";
        document.body.dataset.theme = isDark ? "dark" : "light";
        buttons.forEach((button) => {
            button.setAttribute("aria-pressed", String(isDark));
            button.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
            button.title = isDark ? "Switch to light mode" : "Switch to dark mode";
        });
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isDark ? "#101b16" : "#17472e");
        window.dispatchEvent(new CustomEvent("harvestguard:themechange", { detail: { theme } }));
    }

    let savedTheme = "light";
    try {
        savedTheme = localStorage.getItem(STORAGE_KEY) || "light";
    } catch (error) {
        console.warn("HarvestGuard could not read the saved theme preference.", error);
    }
    applyTheme(savedTheme);

    buttons.forEach((button) => {
        button.addEventListener("click", () => {
            const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
            applyTheme(nextTheme);
            try {
                localStorage.setItem(STORAGE_KEY, nextTheme);
            } catch (error) {
                console.warn("HarvestGuard could not save the theme preference.", error);
            }
        });
    });
})();
