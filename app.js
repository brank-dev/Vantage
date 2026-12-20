(() => {
  const installButtons = [...new Set([document.getElementById("installApp"), document.getElementById("mobileInstallApp")].filter(Boolean))];
  const native = Boolean(window.Capacitor?.isNativePlatform?.()) ||
    (location.protocol === "https:" && location.hostname === "localhost");
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  let installPrompt = null;

  if (installButtons.length && !native && !standalone) {
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      installPrompt = event;
      installButtons.forEach((button) => { button.hidden = false; });
      window.setupResponsiveMenus?.();
    });
    window.addEventListener("appinstalled", () => {
      installPrompt = null;
      installButtons.forEach((button) => { button.hidden = true; });
    });
    installButtons.forEach((button) => button.addEventListener("click", async () => {
      if (!installPrompt) return;
      const prompt = installPrompt;
      installPrompt = null;
      installButtons.forEach((item) => { item.hidden = true; });
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice.outcome === "accepted") return;
      } catch (error) {
        console.warn("App installation is unavailable.", error);
      }
    }));
  }

  if ("serviceWorker" in navigator && !native &&
      (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((error) => {
        console.warn("Offline app installation is unavailable.", error);
      });
    });
  }
})();
