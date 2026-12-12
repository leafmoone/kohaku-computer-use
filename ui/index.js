import { defineAsyncComponent } from "vue"
import { defineExtension } from "@kohakuterrarium/ui-sdk"
import HudOverlay from "./src/HudOverlay.js"
import { disposeCuStore, initCuStore } from "./src/store.js"

async function importUiModule(kt, relPath, relativeFallback) {
  let url = ""
  if (kt && typeof kt.assetUrl === "function") {
    try {
      url = kt.assetUrl(relPath)
    } catch (_noToken) {
      url = ""
    }
  }
  if (!url) {
    return relativeFallback()
  }
  try {
    return await import(/* @vite-ignore */ url)
  } catch (_first) {
    if (typeof kt.freshAssetUrl !== "function") {
      throw _first
    }
    const freshUrl = await kt.freshAssetUrl(relPath)
    return import(/* @vite-ignore */ freshUrl)
  }
}

export default defineExtension((kt) => {
  const store = initCuStore(kt)
  const LazyControlDeckTab = defineAsyncComponent(() =>
    importUiModule(kt, "src/ControlDeckTab.js", () => import("./src/ControlDeckTab.js")).then(
      (mod) => mod.default || mod,
    ),
  )
  const LazySettingsView = defineAsyncComponent(() =>
    importUiModule(kt, "src/SettingsView.js", () => import("./src/SettingsView.js")).then(
      (mod) => mod.default || mod,
    ),
  )
  kt.registerOverlay("hud", HudOverlay)
  kt.registerTab("deck", LazyControlDeckTab)
  kt.registerSettingsSection("preferences", LazySettingsView)
  kt.registerCommand("panic-lock", () => store.triggerPanic("shortcut_command"))
  kt.onDispose(() => {
    disposeCuStore(kt)
  })
})
